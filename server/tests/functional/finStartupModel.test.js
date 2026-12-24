import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { modelFigures } from '../../src/services/finStartupModel.service.js';

// Lot S (2026-12-07): Startups — modèle et capital.
//   ECR-0057 proposition de valeur, ECR-0058 / ECR-0209 modèle économique et prix, ECR-0069 registre des associés.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-04') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Jeune pousse', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const ok = async (method, path, json, user = owner) => {
    const res = await call(method, path, json, user);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const member = async (role) => {
    const user = await t.adult();
    const invited = await ok('POST', '/membres', { email: user.email, role });
    await t.request('POST', `/fin/entreprise/invitations/${invited.membre.id}/accepter`, { user });
    return user;
  };
  return { owner, businessId, call, ok, member };
}

describe('ECR-0057 — value proposition', () => {
  test('versioned; what no validated hypothesis proves stays an hypothesis; a deleted proof is told', async () => {
    const { call, ok } = await setUp();
    const marche = (await ok('POST', '/validation/hypotheses', { kind: 'marche', statement: 'Les commerçants de quartier paieraient' })).hypothese;
    const probleme = (await ok('POST', '/validation/hypotheses', { kind: 'probleme', statement: 'Ils ignorent leur marge du mois' })).hypothese;
    const body = { segment: 'Commerçants de quartier', probleme: 'Marge inconnue', benefice: 'Marge en 2 minutes', preuves: [marche.id, probleme.id] };

    const v1 = (await ok('POST', '/proposition-valeur', body)).proposition;
    assert.equal(v1.version, 1);
    assert.equal(v1.statut, 'hypothese', 'nothing validated yet');
    assert.deepEqual(v1.nonDemontres, ['segment', 'probleme', 'benefice']);

    await ok('PUT', `/validation/hypotheses/${probleme.id}`, { status: 'validee', result: '12 sur 15 le confirment' });
    const read = (await ok('GET', '/proposition-valeur')).actuelle;
    assert.equal(read.statut, 'partielle');
    assert.deepEqual(read.nonDemontres, ['segment', 'benefice']);

    // Saved from version 1 while it is still the current one: version 2. From an outdated one: refused.
    const v2 = (await ok('POST', '/proposition-valeur', { ...body, segment: 'Épiceries', versionAttendue: 1 })).proposition;
    assert.equal(v2.version, 2);
    const stale = await call('POST', '/proposition-valeur', { ...body, versionAttendue: 1 });
    assert.equal(stale.status, 409);

    await ok('DELETE', `/validation/hypotheses/${marche.id}`);
    const after = await ok('GET', '/proposition-valeur');
    assert.equal(after.versions.length, 2);
    assert.equal(after.actuelle.preuvesSupprimees, 1);

    const unknown = await call('POST', '/proposition-valeur', { ...body, preuves: ['nope'] });
    assert.equal(unknown.status, 422);
    assert.equal(unknown.body.error.details.reason, 'proofUnknown');
  });

  test('a proof from another organisation is refused; other publics have no proposition', async () => {
    const a = await setUp();
    const b = await setUp();
    const foreign = (await b.ok('POST', '/validation/hypotheses', { kind: 'marche', statement: 'Hypothèse de quelqu’un d’autre' })).hypothese;
    const res = await a.call('POST', '/proposition-valeur', { segment: 'Segment', probleme: 'Problème', benefice: 'Bénéfice', preuves: [foreign.id] });
    assert.equal(res.status, 422);
    const pme = await setUp('PUB-06');
    assert.equal((await pme.call('GET', '/proposition-valeur')).status, 403);
  });
});

describe('ECR-0058 / ECR-0209 — business model and price', () => {
  // 100 subscriptions at 2 000 DA, 500 DA of variable cost each; 120 000 DA of fixed costs a month.
  const scenario = {
    nom: 'Abonnement mensuel',
    revenus: [{ label: 'Abonnement', unit: 'abonnement', price: 200_000, unitCost: 50_000, volume: 100 }],
    couts: [
      { label: 'Loyer', amount: 8_000_000 },
      { label: 'Serveurs', amount: 4_000_000 },
    ],
    partenaires: [{ name: 'Hébergeur', critical: true }],
    canaux: ['site'],
    horizonMois: 12,
    croissanceMensuelle: 0,
    budgetLancement: 50_000_000,
  };

  test('the forecast, the contribution margin and the break-even point (MES-0242 to MES-0245)', () => {
    const r = modelFigures({ revenues: scenario.revenus, costs: scenario.couts, partners: scenario.partenaires, channels: scenario.canaux, horizonMonths: 12, monthlyGrowth: 0, launchBudget: 50_000_000 });
    assert.equal(r.bloque, false);
    assert.equal(r.offres[0].margeUnitaire, 150_000);
    assert.equal(r.offres[0].seuilUnites, 80, '12 000 000 / 150 000');
    assert.equal(r.seuils.tauxMarge, 0.75);
    assert.equal(r.seuils.seuilCaMensuel, 16_000_000, '12 000 000 / 0.75');
    // Each month: 20 000 000 of sales − 5 000 000 variable − 12 000 000 fixed = 3 000 000.
    assert.equal(r.mois[0].resultat, 3_000_000);
    assert.equal(r.totaux.resultat, 36_000_000);
    assert.equal(r.totaux.tresorerieFin, 36_000_000 - 50_000_000);
    assert.equal(r.seuils.moisPointMort, null, 'the launch budget is not paid back within a year');
    assert.deepEqual(r.dependances.map((d) => d.type).sort(), ['canal', 'partenaire']);
  });

  test('a price below the variable cost makes the threshold unreachable; no unit blocks the forecast', () => {
    const below = modelFigures({ revenues: [{ label: 'X', unit: 'pièce', price: 100, unitCost: 200, volume: 10 }], costs: [{ label: 'Loyer', amount: 1000 }] });
    assert.equal(below.offres[0].seuilAtteignable, false);
    assert.equal(below.offres[0].seuilUnites, null);
    assert.equal(below.seuils.atteignable, false);
    assert.equal(below.seuils.seuilCaMensuel, null);
    const blocked = modelFigures({ revenues: [{ label: 'X', unit: '', price: 100, volume: 10 }], costs: [] });
    assert.equal(blocked.bloque, true);
    assert.equal(blocked.raison, 'uniteRevenuAbsente');
  });

  test('scenarios saved, compared, price tested without writing, exported; concurrent edit refused', async () => {
    const { call, ok, businessId } = await setUp();
    const s = (await ok('POST', '/modele-economique', scenario)).scenario;
    assert.equal(s.resultats.seuils.seuilCaMensuel, 16_000_000);
    await ok('POST', '/modele-economique', { ...scenario, nom: 'Prix bas', revenus: [{ ...scenario.revenus[0], price: 120_000 }] });
    const list = (await ok('GET', '/modele-economique')).scenarios;
    assert.equal(list.length, 2);

    const tested = await ok('POST', `/modele-economique/${s.id}/tester-prix`, { ligne: 0, prix: 250_000 });
    assert.equal(tested.avant.totaux.resultat, 36_000_000);
    assert.equal(tested.apres.totaux.resultat, 36_000_000 + 12 * 100 * 50_000);
    const unchanged = (await ok('GET', '/modele-economique')).scenarios.find((x) => x.id === s.id);
    assert.equal(unchanged.revenus[0].price, 200_000, '« Tester prix » writes nothing');
    assert.equal((await call('POST', `/modele-economique/${s.id}/tester-prix`, { ligne: 5, prix: 1 })).body.error.details.reason, 'offerUnknown');

    const updated = (await ok('PUT', `/modele-economique/${s.id}`, { horizonMois: 24, version: 1 })).scenario;
    assert.equal(updated.version, 2);
    assert.equal(updated.resultats.mois.length, 24);
    assert.equal((await call('PUT', `/modele-economique/${s.id}`, { horizonMois: 6, version: 1 })).status, 409);

    const csv = await call('GET', `/modele-economique/${s.id}/export`);
    assert.equal(csv.status, 200);
    assert.match(csv.headers['content-type'] ?? csv.headers.get?.('content-type') ?? '', /text\/csv/);

    const lines = await t.prisma.finOrganizationJournal.findMany({ where: { businessId, action: { startsWith: 'startup.model' } } });
    assert.equal(lines.length, 3);
  });

  test('a scenario of another organisation is out of reach; a reader cannot write', async () => {
    const a = await setUp();
    const b = await setUp();
    const s = (await a.ok('POST', '/modele-economique', scenario)).scenario;
    assert.equal((await b.call('PUT', `/modele-economique/${s.id}`, { horizonMois: 3 })).status, 404);
    assert.equal((await b.call('POST', `/modele-economique/${s.id}/tester-prix`, { ligne: 0, prix: 1 })).status, 404);
    assert.equal((await b.call('GET', `/modele-economique/${s.id}/export`)).status, 404);
    const reader = await a.member('reader');
    assert.equal((await a.call('GET', '/modele-economique', undefined, reader)).status, 200);
    assert.equal((await a.call('POST', '/modele-economique', scenario, reader)).status, 403);
  });
});

describe('ECR-0069 — shareholders register', () => {
  test('the cap table is counted from the issues; never more than the authorised shares; journaled', async () => {
    const { call, ok, businessId } = await setUp();
    const amina = (await ok('POST', '/associes', { nom: 'Amina', categorie: 'fondateur' })).associes[0];
    assert.equal((await call('POST', '/associes/emissions', { associeId: amina.id, parts: 10, date: '2026-01-10' })).body.error.details.reason, 'capitalMissing');

    await ok('PUT', '/associes/capital', { partsAutorisees: 1000 });
    const karim = (await ok('POST', '/associes', { nom: 'Karim', categorie: 'fondateur' })).associes.find((a) => a.nom === 'Karim');
    await ok('POST', '/associes/emissions', { associeId: amina.id, parts: 600, date: '2026-01-10', prixParPart: 100_000 });
    const view = await ok('POST', '/associes/emissions', { associeId: karim.id, parts: 400, date: '2026-01-10' });
    assert.equal(view.partsEmises, 1000);
    assert.equal(view.associes.find((a) => a.nom === 'Amina').pourcentage, 0.6);
    assert.deepEqual(view.parCategorie, [{ categorie: 'fondateur', parts: 1000, pourcentage: 1 }]);

    const over = await call('POST', '/associes/emissions', { associeId: karim.id, parts: 1, date: '2026-02-01' });
    assert.equal(over.status, 422);
    assert.equal(over.body.error.details.reason, 'sharesOverAuthorized');
    assert.equal((await call('PUT', '/associes/capital', { partsAutorisees: 900 })).body.error.details.reason, 'sharesOverAuthorized');

    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { businessId, action: { startsWith: 'captable.' } } })).map((l) => l.action);
    assert.equal(actions.filter((a) => a === 'captable.shares.issued').length, 2);
    assert.ok(actions.includes('captable.capital.set'));
  });

  test('two issues at once cannot both pass the authorised total', async () => {
    const { call, ok } = await setUp();
    await ok('PUT', '/associes/capital', { partsAutorisees: 100 });
    const holder = (await ok('POST', '/associes', { nom: 'Amina', categorie: 'fondateur' })).associes[0];
    const results = await Promise.all(Array.from({ length: 4 }, () => call('POST', '/associes/emissions', { associeId: holder.id, parts: 40, date: '2026-01-10' })));
    assert.equal(results.filter((r) => r.status === 201).length, 2);
    assert.equal((await ok('GET', '/associes')).partsEmises, 80);
  });

  test('simulate an issue: dilution and post-money, nothing written; cancel an issue with its reason', async () => {
    const { ok, call, businessId } = await setUp();
    await ok('PUT', '/associes/capital', { partsAutorisees: 2000 });
    const amina = (await ok('POST', '/associes', { nom: 'Amina', categorie: 'fondateur' })).associes[0];
    const issued = await ok('POST', '/associes/emissions', { associeId: amina.id, parts: 1000, date: '2026-01-10' });
    const sim = await ok('POST', '/associes/simuler', { parts: 250, nouveauNom: 'Fonds', prixParPart: 400_000 });
    assert.equal(sim.dilution, 0.2);
    assert.equal(sim.valorisationPostMoney, 1250 * 400_000);
    assert.equal(sim.levee, 250 * 400_000);
    assert.equal(sim.lignes.find((l) => l.nom === 'Amina').pourcentageApres, 0.8);
    assert.equal((await ok('GET', '/associes')).partsEmises, 1000, 'the simulation writes nothing');

    assert.equal((await call('POST', `/associes/emissions/${issued.emissions[0].id}/annuler`, {})).status, 400);
    const cancelled = await ok('POST', `/associes/emissions/${issued.emissions[0].id}/annuler`, { motif: 'Saisie en double' });
    assert.equal(cancelled.partsEmises, 0);
    const line = await t.prisma.finOrganizationJournal.findFirst({ where: { businessId, action: 'captable.shares.cancelled' } });
    assert.equal(line.details.reason, 'Saisie en double');
  });

  // R42 (2026-12-10): ECR-0069 is the Start-uppeur's and the Startup's alone (02_ECRANS « Publics »).
  test('who reads and who keeps the register; only the start-ups have it', async () => {
    const { call, ok, member } = await setUp();
    await ok('PUT', '/associes/capital', { partsAutorisees: 10 });
    const collaborator = await member('collaborator');
    assert.equal((await call('GET', '/associes', undefined, collaborator)).status, 403);
    const accountant = await member('accountant_internal');
    assert.equal((await call('GET', '/associes', undefined, accountant)).status, 200);
    assert.equal((await call('PUT', '/associes/capital', { partsAutorisees: 20 }, accountant)).status, 403);

    const diaspora = await setUp('PUB-10');
    assert.equal((await diaspora.call('GET', '/associes')).body.error.details.reason, 'moduleNotForPublic');
    const pme = await setUp('PUB-06');
    assert.equal((await pme.call('GET', '/associes')).body.error.details.reason, 'moduleNotForPublic', 'the funding module does not bring the register');
    const other = await setUp();
    assert.equal((await other.call('GET', '/associes')).body.partsEmises, 0, 'each organisation its own register');
  });

  test('the CSV export never starts a formula', async () => {
    const { ok, call } = await setUp();
    await ok('PUT', '/associes/capital', { partsAutorisees: 10 });
    const h = (await ok('POST', '/associes', { nom: '=HYPERLINK("x")', categorie: 'autre' })).associes[0];
    await ok('POST', '/associes/emissions', { associeId: h.id, parts: 10, date: '2026-01-10' });
    const csv = await call('GET', '/associes/export');
    const text = typeof csv.body === 'string' ? csv.body : csv.text ?? '';
    assert.match(text, /'=HYPERLINK/);
  });
});

describe('TST-00120 — the manager validates a new forecast', () => {
  const scenario = { nom: 'Abonnement mensuel', revenus: [{ label: 'Abonnement', unit: 'abonnement', price: 200_000, unitCost: 50_000, volume: 100 }], couts: [{ label: 'Loyer', amount: 8_000_000 }], partenaires: [], canaux: ['site'], horizonMois: 12, croissanceMensuelle: 0, budgetLancement: 50_000_000 };
  test('validated at a version; any change makes it stale; the same version is not validated twice; an empty forecast is refused', async () => {
    const { call, ok, businessId } = await setUp();
    const s = (await ok('POST', '/modele-economique', scenario)).scenario;
    assert.equal(s.validation.valide, false);
    const done = (await ok('POST', `/modele-economique/${s.id}/valider`, {})).scenario;
    assert.deepEqual([done.validation.valide, done.validation.versionValidee, done.validation.aRevalider], [true, 1, false]);
    assert.ok(done.validation.le && done.validation.par);
    assert.equal((await call('POST', `/modele-economique/${s.id}/valider`, {})).body.error.details.reason, 'alreadyValidated');

    const changed = (await ok('PUT', `/modele-economique/${s.id}`, { horizonMois: 24, version: 1 })).scenario;
    assert.deepEqual([changed.validation.valide, changed.validation.aRevalider, changed.validation.versionValidee], [false, true, 1], 'a change makes the validation stale');
    const again = (await ok('POST', `/modele-economique/${s.id}/valider`, {})).scenario;
    assert.deepEqual([again.validation.valide, again.validation.versionValidee], [true, 2]);

    const empty = (await ok('POST', '/modele-economique', { ...scenario, nom: 'Vide', revenus: [] })).scenario;
    assert.equal((await call('POST', `/modele-economique/${empty.id}/valider`, {})).body.error.details.reason, 'scenarioEmpty');
    const lines = await t.prisma.finOrganizationJournal.findMany({ where: { businessId, action: 'startup.model.validated' } });
    assert.equal(lines.length, 2, 'each validation is journalled');
  });
});
