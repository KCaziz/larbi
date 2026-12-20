import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0051 (2026-12-07): « Passage à une structure supérieure » (Auto-entrepreneurs, Micro-importation).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

// The rules this screen reads, answered as the administrator would (or removed: not confirmed).
async function regulatory(values) {
  const row = await t.prisma.platformSetting.findUnique({ where: { key: 'regulatoryParams' } });
  const decisions = JSON.parse(row.value);
  for (const [key, value] of Object.entries(values)) {
    if (value === null) delete decisions[key];
    else decisions[key] = { value, effectiveFrom: '2000-01-01', confirmedAt: '2000-01-01T00:00:00.000Z', confirmedBy: null };
  }
  await t.prisma.platformSetting.update({ where: { key: 'regulatoryParams' }, data: { value: JSON.stringify(decisions) } });
}

async function setUp(publicKey = 'PUB-02') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Amine', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const call = as(owner);
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const member = async (role) => {
    const user = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: user.id, email: user.email, role, status: 'active', acceptedAt: new Date() } });
    return { user, call: as(user) };
  };
  return { owner, businessId, call, ok, member };
}

const DA = (n) => n * 100;

describe('ECR-0051 — move to a larger structure', () => {
  test('exploration, then the profile: near the ceiling, the IFU estimated, the real regime from the référentiel, notified once', async () => {
    await regulatory({ 'PARM-002': '0.005', 'PARM-003': '5000000' });
    const { ok, call, owner } = await setUp();

    let v = await ok('GET', '/transition');
    assert.equal(v.exploration, true, 'nothing declared: guided exploration');
    assert.deepEqual(v.manquants, ['profile', 'annualRevenue'], 'no invoice: the turnover is unknown, not 0');
    assert.equal(v.prerempli.statutActuel, 'auto_entrepreneur');
    assert.equal(v.seuil.statut, 'inconnu');

    v = await ok('PUT', '/transition', { annualRevenue: DA(4_300_000), headcount: 0, currentStatus: 'auto_entrepreneur', project: 'Ouvrir un second atelier' });
    assert.equal(v.exploration, false);
    // 4.3 M of 5 M: 86 %, near.
    assert.deepEqual([v.seuil.statut, v.seuil.marge, v.seuil.part], ['proche', DA(700_000), 0.86]);
    assert.equal(v.seuil.palier, 80, 'the warning steps: 70, 80, 90, 100 % and beyond (the client, 2026-12-20)');
    const ae = v.parcours.find((p) => p.actuel);
    assert.deepEqual(ae.chargesFiscales, { statut: 'estime', montant: DA(21_500), taux: 0.005, minimum: DA(10_000) });
    const sarl = v.parcours.find((p) => p.statut === 'sarl');
    // R45-E: the real regime as the référentiel gives it (F04, IBS), no figure; the label Startup for a company.
    assert.deepEqual([sarl.chargesFiscales, sarl.personne, sarl.responsabilite], [{ statut: 'referentiel', code: 'F04' }, 'morale', 'apports']);
    assert.ok(!sarl.reglesEnAttente.includes('regimeReel'));
    assert.deepEqual(sarl.referentiel, { fiscal: 'F04', social: ['CASNOS', 'CNAS'], labelStartup: { annees: 4, renouvellement: 2, requis: false } });
    assert.equal(v.parcours.find((p) => p.statut === 'spas').referentiel.labelStartup.requis, true, 'SPAS: for the labelled startups');
    assert.deepEqual(ae.referentiel, { fiscal: 'F01AE', social: ['CASNOS_AE'], labelStartup: null });
    assert.equal(v.parcours.find((p) => p.statut === 'personne_physique_reel').chargesFiscales.code, 'F03');
    assert.ok(v.cibles.includes('personne_physique_reel') && !v.cibles.includes('personne_physique_ifu'));

    await ok('GET', '/transition');
    const notes = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'transition_threshold' } });
    assert.equal(notes.length, 1, 'NOT-00051 once a year');

    // Changed elsewhere: 409.
    assert.equal((await call('PUT', '/transition', { annualRevenue: DA(1), currentStatus: 'auto_entrepreneur', version: 99 })).body.error.details.reason, 'versionConflict');
    assert.equal((await call('PUT', '/transition', { annualRevenue: DA(1), currentStatus: 'auto_entrepreneur' })).status, 409, 'a profile is corrected from its version');

    // A simulation writes nothing.
    const sim = await ok('POST', '/transition/simulation', { annualRevenue: DA(6_000_000) });
    assert.equal(sim.seuil.statut, 'depasse');
    assert.equal(sim.parcours.find((p) => p.actuel).chargesFiscales.statut, 'hors_plafond');
    assert.equal((await ok('GET', '/transition')).profil.chiffreAffaires, DA(4_300_000));
  });

  test('the sheet: steps and documents listed, ticked, costed, one of one’s own; journaled', async () => {
    const { ok, call, businessId } = await setUp();
    assert.equal((await call('POST', '/transition/demarches', { target: 'sarl' })).body.error.details.reason, 'profileRequired');
    let v = await ok('PUT', '/transition', { annualRevenue: null, currentStatus: 'auto_entrepreneur' });
    assert.ok(v.manquants.includes('annualRevenue') && v.manquants.includes('headcount'));
    assert.equal((await call('POST', '/transition/demarches', { target: 'auto_entrepreneur' })).body.error.details.reason, 'targetNotAllowed');

    v = await ok('POST', '/transition/demarches', { target: 'sarl' });
    assert.equal(v.feuille.cible, 'sarl');
    assert.equal(v.feuille.demarches[0].libelle, 'aeRegister', 'from the auto-entrepreneur status, its register first');
    assert.ok(v.feuille.documents.length > 0);
    const [first, second] = v.feuille.demarches;
    await ok('PUT', `/transition/elements/${first.id}`, { status: 'done', cost: DA(3_000) });
    v = await ok('PUT', `/transition/elements/${second.id}`, { status: 'na' });
    v = await ok('POST', '/transition/elements', { kind: 'document', label: 'Attestation de la banque', cost: DA(500) });
    assert.equal(v.feuille.documents.at(-1).personnalise, true);
    assert.deepEqual([v.feuille.avancement.faits, v.feuille.couts.total], [1, DA(3_500)]);
    assert.equal(v.parcours.find((p) => p.statut === 'sarl').coutsAdministratifs.total, DA(3_500));

    // Listing it again keeps what was done.
    v = await ok('POST', '/transition/demarches', { target: 'sarl' });
    assert.equal(v.feuille.demarches[0].statut, 'done');
    const log = await t.prisma.finOrganizationJournal.findMany({ where: { businessId, action: { startsWith: 'transition.' } }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(log.map((l) => l.action), ['transition.profile', 'transition.listed', 'transition.item.updated', 'transition.item.updated', 'transition.item.added', 'transition.listed']);
  });

  test('rules not confirmed: the référentiel values (the client confirmed them, 2026-12-20); only Auto-entrepreneurs and Micro-importation; roles', async () => {
    await regulatory({ 'PARM-002': null, 'PARM-003': null });
    const { ok, member } = await setUp('PUB-08');
    const v = await ok('PUT', '/transition', { annualRevenue: DA(2_000_000), headcount: 2, currentStatus: 'personne_physique_ifu' });
    // The general IFU: its own ceiling of 8 M DA; no single rate (5 or 12 % by activity), so no estimate here.
    assert.deepEqual(v.seuil, { statut: 'ok', plafond: DA(8_000_000), chiffreAffaires: DA(2_000_000), part: 0.25, palier: null, marge: DA(6_000_000), seuilProche: 0.8 });
    assert.deepEqual(v.parcours.find((p) => p.actuel).chargesFiscales, { statut: 'referentiel', code: 'F01' });
    assert.equal(v.parcours.find((p) => p.actuel).activite.employeur, true);

    const reader = await member('reader');
    assert.equal((await reader.call('GET', '/transition')).status, 200);
    assert.equal((await reader.call('PUT', '/transition', { annualRevenue: null, currentStatus: 'eurl', version: 1 })).status, 403);
    const keeper = await member('storekeeper');
    assert.equal((await keeper.call('GET', '/transition')).status, 403);

    for (const publicKey of ['PUB-04', 'PUB-09']) {
      const other = await setUp(publicKey);
      assert.equal((await other.call('GET', '/transition')).body.error.details.reason, 'moduleNotForPublic', publicKey);
    }
  });
});
