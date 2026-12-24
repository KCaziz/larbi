import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// P13-05, lot G (2026-11-24): partners, forum, HR without payroll,
// crowdfunding preparation — the rules that matter most.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (iso) => `${iso}T00:00:00.000Z`;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06', wilaya: 'Alger' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

describe('lot G', () => {
  test('partners: an offer from the administration, a request only with consent, followed with its history', async () => {
    const admin = await t.admin();
    const offer = await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { partnerName: 'Banque Exemple', partnerType: 'bank', authorization: 'AGR-TEST-001', verifiedAt: new Date().toISOString(), title: 'Crédit d’équipement', description: 'Pour les PME.', wilayas: ['Alger'], publics: ['PUB-06'] } });
    assert.equal(offer.status, 201, JSON.stringify(offer.body));
    const { call } = await setUp();
    const offers = (await call('GET', '/partenaires')).body.offres;
    assert.equal(offers.length, 1);
    assert.equal((await call('POST', '/partenaires/demandes', { offerId: offer.body.offre.id, motive: 'Machine', consent: false })).status, 400);
    const request = await call('POST', '/partenaires/demandes', { offerId: offer.body.offre.id, motive: 'Machine', sharedItems: ['profile', 'dashboard'], consent: true });
    assert.equal(request.status, 201);
    await t.request('PATCH', `/admin/partenaires/demandes/${request.body.demande.id}`, { user: admin, json: { status: 'in_review', note: 'Dossier reçu' } });
    const mine = (await call('GET', '/partenaires/demandes')).body.demandes[0];
    assert.equal(mine.status, 'in_review');
    assert.equal(mine.history.length, 2);
  });

  test('SRV-0161: a regulated partner is published, requested and reached only with a checked agrément', async () => {
    const admin = await t.admin();
    const body = { partnerName: 'Assurance Test', partnerType: 'insurance', title: 'Multirisque', description: 'Pour les ateliers.' };
    const missing = await t.request('POST', '/admin/partenaires/offres', { user: admin, json: body });
    assert.equal(missing.status, 422);
    assert.equal(missing.body.error.details.reason, 'partnerNotAuthorized');
    const stale = await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { ...body, authorization: 'AGR-9', verifiedAt: new Date(Date.now() - 400 * 86_400_000).toISOString() } });
    assert.equal(stale.status, 422, 'a check older than a year is not enough');
    // A draft (inactive) may be prepared without it; a non-regulated partner never needs it.
    assert.equal((await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { ...body, active: false } })).status, 201);
    assert.equal((await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { ...body, partnerType: 'training', partnerName: 'Formateur' } })).status, 201);
    const ok = await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { ...body, authorization: 'AGR-9', verifiedAt: new Date().toISOString() } });
    assert.equal(ok.status, 201);
    const { call } = await setUp();
    assert.deepEqual((await call('GET', '/partenaires')).body.offres.map((o) => o.partnerName).sort(), ['Assurance Test', 'Formateur']);
    // The check grows old: the offer leaves the list and a request is refused with the reason.
    await t.prisma.finPartnerOffer.update({ where: { id: ok.body.offre.id }, data: { verifiedAt: new Date(Date.now() - 400 * 86_400_000) } });
    assert.deepEqual((await call('GET', '/partenaires')).body.offres.map((o) => o.partnerName), ['Formateur']);
    const refused = await call('POST', '/partenaires/demandes', { offerId: ok.body.offre.id, motive: 'Assurer', consent: true });
    assert.equal(refused.status, 409);
    const listed = (await t.request('GET', '/admin/partenaires/offres', { user: admin })).body.offres.find((o) => o.id === ok.body.offre.id);
    assert.equal(listed.agrement, 'expired');
    // Re-checked by the administration, it is reachable again.
    assert.equal((await t.request('PATCH', `/admin/partenaires/offres/${ok.body.offre.id}`, { user: admin, json: { verifiedAt: new Date().toISOString() } })).status, 200);
    assert.equal((await call('POST', '/partenaires/demandes', { offerId: ok.body.offre.id, motive: 'Assurer', consent: true })).status, 201);
  });

  test('forum: a message with a phone number waits for a moderator; a report is decided by a person', async () => {
    const { owner } = await setUp();
    const held = await t.request('POST', '/fin/forum', { user: owner, json: { category: 'tresorerie', title: 'Aide', body: 'Appelez-moi au 0551 23 45 67 pour en parler', consent: true } });
    assert.equal(held.body.discussion.status, 'held');
    const other = await t.adult();
    assert.equal((await t.request('GET', '/fin/forum', { user: other })).body.discussions.length, 0, 'not shown to others');
    const ok = await t.request('POST', '/fin/forum', { user: owner, json: { category: 'tresorerie', title: 'Délais clients', body: 'Comment réduisez-vous vos délais clients ?', consent: true } });
    assert.equal(ok.body.discussion.status, 'published');
    await t.request('POST', '/fin/forum/signalements', { user: other, json: { threadId: ok.body.discussion.id, reason: 'spam' } });
    const admin = await t.admin();
    const queue = (await t.request('GET', '/admin/forum/moderation', { user: admin })).body;
    assert.equal(queue.signalements.length, 1);
    assert.equal(queue.discussionsRetenues.length, 1);
    await t.request('POST', `/admin/forum/signalements/${queue.signalements[0].id}/decision`, { user: admin, json: { decision: 'removed', note: 'Hors sujet' } });
    assert.equal((await t.request('GET', '/fin/forum', { user: other })).body.discussions.length, 0);
  });

  test('HR: an absence is decided by another person; the leave balance counts approved days only', async () => {
    const { call } = await setUp();
    const employee = (await call('POST', '/personnel', { fullName: 'Nadia B.', position: 'Comptable', contract: 'cdi', startedAt: day('2020-01-01'), leaveRightsPerYear: 30 })).body.salarie;
    const absence = (await call('POST', `/personnel/${employee.id}/absences`, { kind: 'conge', startsAt: new Date().toISOString(), endsAt: new Date().toISOString(), days: 2 })).body.absence;
    const self = await call('POST', `/personnel/${employee.id}/absences/${absence.id}/approuver`);
    assert.equal(self.body.error.details.reason, 'secondPersonRequired');
    const view = (await call('GET', '/personnel')).body;
    assert.equal(view.salaries[0].conges.taken, 0, 'not approved: not taken');
    assert.equal(view.indicateurs.effectif.resultat, 1);
  });

  test('crowdfunding: a campaign opens only once its checks and its platform are done', async () => {
    const { call } = await setUp();
    const campaign = (await call('POST', '/campagnes', { name: 'Nouvelle ligne', instrument: 'capital', target: 1_000_000_00, currency: 'DZD', preMoney: 4_000_000_00 })).body.campagne;
    assert.equal((await call('PUT', `/campagnes/${campaign.id}`, { status: 'open' })).body.error.details.reason, 'campaignNotReady');
    const commitment = (await call('POST', `/campagnes/${campaign.id}/engagements`, { amount: 300_000_00, declaredAt: day('2026-11-20'), source: 'Plateforme' })).body.engagement;
    await call('POST', `/campagnes/${campaign.id}/engagements/${commitment.id}/confirmer`);
    const view = (await call('GET', '/campagnes')).body.campagnes[0].calcul;
    assert.equal(view.reste.resultat, 700_000_00);
    assert.equal(view.finance.resultat, 0.3);
    assert.equal(view.dilution, 0.2);
    assert.equal(view.plateformeVerifiee, false);
  });
});

describe('point 4 — parcours d’étapes du financement participatif', () => {
  test('sept étapes du cahier, chacune avec statut, pièce et date ; une étape faite a sa date ; l’étape courante suit', async () => {
    const { call } = await setUp();
    const campaign = (await call('POST', '/campagnes', { name: 'Ligne 2', instrument: 'don', target: 500_000_00, currency: 'DZD' })).body.campagne;
    const read = async () => (await call('GET', '/campagnes')).body.campagnes.find((c) => c.id === campaign.id).calcul.parcours;
    let path = await read();
    assert.deepEqual(path.etapes.map((s) => s.key), ['preparation', 'simulation', 'cipStatus', 'diligences', 'information', 'followUp', 'reports']);
    assert.deepEqual([path.faites, path.total, path.etapeCourante], [0, 7, 'preparation']);
    const step = (key, body) => call('PUT', `/campagnes/${campaign.id}/parcours/${key}`, body);
    assert.equal((await step('preparation', { statut: 'done' })).body.error.details.reason, 'dateRequired');
    assert.equal((await step('inconnue', { statut: 'todo' })).body.error.details.reason, 'stepNotFound');
    assert.equal((await step('preparation', { statut: 'done', date: '2026-12-01', pieceId: '00000000-0000-4000-8000-000000000000' })).body.error.details.reason, 'vaultDocNotFound');
    const doc = (await call('POST', '/coffre', { type: 'juridique', titre: 'Statuts' })).body.document;
    const saved = await step('preparation', { statut: 'done', date: '2026-12-01', pieceId: doc.id });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
    await step('simulation', { statut: 'in_progress' });
    path = await read();
    assert.deepEqual([path.faites, path.etapeCourante], [1, 'simulation']);
    assert.equal(path.etapes[0].pieceId, doc.id);
    assert.equal(path.etapes[1].statut, 'in_progress');
  });
});
