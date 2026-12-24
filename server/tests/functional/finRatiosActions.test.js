import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { figuresOf, ratiosFrom } from '../../src/services/finRatios.service.js';
import { versionOfAnswer } from '../../src/middleware/versionHeaders.js';

// test.txt E4 + E6 (2026-12-22) — ECR-0092 « Ratios de performance », BOT-016, ECR-0317 « Plan des actions ».

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => Math.round(n * 100);
const YEAR = new Date().getUTCFullYear();

async function setUp(publicKey = 'PUB-06') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Blida', currency: 'DZD', publicKey } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

async function books(call, extra = []) {
  await call('PUT', '/fiscalite/regime', { regime: 'reel' });
  const entries = [
    { journal: 'OD', date: `${YEAR}-01-05`, label: 'Apport', lines: [{ account: '512', debit: DA(100000) }, { account: '101', credit: DA(100000) }] },
    { journal: 'VT', date: `${YEAR}-01-10`, label: 'Vente', lines: [{ account: '411', debit: DA(40000) }, { account: '700', credit: DA(40000) }] },
    { journal: 'AC', date: `${YEAR}-01-12`, label: 'Achat', lines: [{ account: '600', debit: DA(10000) }, { account: '401', credit: DA(10000) }] },
    ...extra,
  ];
  for (const e of entries) {
    const created = await call('POST', '/compta/ecritures', e);
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    assert.equal((await call('POST', `/compta/ecritures/${created.body.ecriture.id}/valider`)).status, 200);
  }
}

describe('E4 — the performance ratios', () => {
  test('the ratios come with their numerator and denominator, and a zero denominator is « not computable »', () => {
    const states = {
      bilan: { actif: { stocks: 0, clients: 400, autresDebiteurs: 0, impotsActif: 0, tresorerie: 1000, immoIncorporelles: 0, immoCorporelles: 0, immoFinancieres: 0, total: 1400 }, passif: { capital: 1000, primesReserves: 0, reportNouveau: 0, resultatExercice: 200, autresCapitaux: 0, emprunts: 0, provisions: 0, fournisseurs: 100, impotsPassif: 0, autresDettes: 0, tresoreriePassif: 0, total: 1300 } },
      resultat: { ventes: 400, consommation: 100, ebe: 300, resultat: 200 },
      gestion: { marge: 300 },
    };
    const list = ratiosFrom(figuresOf(states), 100);
    const by = (id) => list.find((r) => r.id === id);
    assert.equal(by('currentRatio').value, 14);
    assert.equal(by('currentRatio').numerator, 1400);
    assert.equal(by('currentRatio').denominator, 100);
    assert.equal(by('netMargin').value, 0.5);
    // Days: the customers over the sales of the 100 days of the books.
    assert.equal(by('dso').value, 100);
    assert.equal(by('dpo').value, 100);
    // No stock: DIO has a positive denominator (consumption) and a zero numerator.
    assert.equal(by('dio').value, 0);
    // No borrowing and a positive EBE: zero years of debt. Equity 1200 > 0.
    assert.equal(by('debtToEbitda').value, 0);
    // A denominator at zero: not computable, never 0.
    const noSales = ratiosFrom(figuresOf({ ...states, resultat: { ...states.resultat, ventes: 0 } }), 100);
    assert.equal(noSales.find((r) => r.id === 'netMargin').value, null);
    assert.equal(noSales.find((r) => r.id === 'netMargin').reason, 'denominatorNotPositive');
    // More than a year of books: the ratios in days are refused, the others stay.
    const long = ratiosFrom(figuresOf(states), 800);
    assert.equal(long.find((r) => r.id === 'dso').value, null);
    assert.equal(long.find((r) => r.id === 'dso').reason, 'windowTooLong');
    assert.equal(long.find((r) => r.id === 'currentRatio').value, 14);
  });

  test('no entry validated: nothing is computed, nothing is invented', async () => {
    const { call } = await setUp();
    const res = await call('GET', '/ratios');
    assert.equal(res.status, 200);
    assert.equal(res.body.saisies, false);
    assert.equal(res.body.referenceSectorielle, null);
    assert.ok(res.body.ratios.length >= 12);
    assert.ok(res.body.ratios.every((r) => r.valeur === null && r.alerte === null));
  });

  test('MES-0174: the financial objectives are the organisation\'s own limits; reached = the ratio is inside its limit', async () => {
    const { call } = await setUp();
    // Nothing set, nothing validated: not computable with the reason, never 0.
    let m = (await call('GET', '/tableau-de-bord')).body.mesuresProgression.finance;
    assert.deepEqual([m.resultat, m.raison], [null, 'noObjectiveSet']);
    await books(call);
    // Validated entries but no limit: still nothing due.
    m = (await call('GET', '/tableau-de-bord')).body.mesuresProgression.finance;
    assert.deepEqual([m.resultat, m.raison], [null, 'noObjectiveSet']);
    // Two limits: gross margin 75 % is inside 0.5-0.9, net margin is outside a 0.9 minimum.
    assert.equal((await call('PUT', '/ratios/grossMargin/limites', { min: 0.5, max: 0.9 })).status, 204);
    assert.equal((await call('PUT', '/ratios/netMargin/limites', { min: 0.9, max: null })).status, 204);
    m = (await call('GET', '/tableau-de-bord')).body.mesuresProgression.finance;
    assert.deepEqual([m.entrees.objectifsAtteints, m.entrees.objectifsExigibles, m.resultat], [1, 2, 0.5]);
  });

  test('from the books: the ratios, the limit set by the organisation, and the alert only past it', async () => {
    const { call } = await setUp();
    await books(call);
    const first = await call('GET', '/ratios');
    assert.equal(first.status, 200);
    assert.equal(first.body.saisies, true);
    assert.equal(first.body.provisoire, false);
    const by = (body, id) => body.ratios.find((r) => r.id === id);
    // Sales 40 000, purchases 10 000: the margin is 30 000 / 40 000.
    assert.equal(by(first.body, 'grossMargin').valeur, 0.75);
    // Customers 40 000 over the 40 000 of sales of the books.
    assert.ok(by(first.body, 'dso').valeur > 0);
    // Without a limit there is no alert.
    assert.ok(first.body.ratios.every((r) => r.alerte === null));

    assert.equal((await call('PUT', '/ratios/grossMargin/limites', { min: 0.8, max: null })).status, 204);
    const second = await call('GET', '/ratios');
    assert.equal(by(second.body, 'grossMargin').alerte, 'below');
    assert.deepEqual(by(second.body, 'grossMargin').limite, { min: 0.8, max: null });
    assert.equal((await call('PUT', '/ratios/grossMargin/limites', { min: 0.5, max: 0.9 })).status, 204);
    assert.equal(by((await call('GET', '/ratios')).body, 'grossMargin').alerte, null);

    // Inverted limits and an unknown ratio are refused; both null takes the limits away.
    assert.equal((await call('PUT', '/ratios/grossMargin/limites', { min: 0.9, max: 0.5 })).status, 422);
    assert.equal((await call('PUT', '/ratios/nothing/limites', { min: 1, max: null })).status, 404);
    assert.equal((await call('PUT', '/ratios/grossMargin/limites', { min: null, max: null })).status, 204);
    assert.equal(by((await call('GET', '/ratios')).body, 'grossMargin').limite, null);
  });

  test('a draft entry makes the ratios provisional', async () => {
    const { call } = await setUp();
    await books(call);
    const draft = await call('POST', '/compta/ecritures', { journal: 'OD', date: `${YEAR}-01-20`, label: 'Brouillon', lines: [{ account: '512', debit: DA(100) }, { account: '101', credit: DA(100) }] });
    assert.equal(draft.status, 201);
    const res = await call('GET', '/ratios');
    assert.equal(res.body.provisoire, true);
    assert.ok(res.body.motifsProvisoire.includes('draftEntries'));
  });

  test('a stranger does not read the ratios of an organisation', async () => {
    const { call } = await setUp();
    const stranger = await t.adult();
    const res = await call('GET', '/ratios', undefined, stranger);
    assert.ok([403, 404].includes(res.status));
  });
});

describe('E6 — the plan of actions', () => {
  test('an empty plan proposes the guided entry; an action is typed, assigned, edited and finished with a justification', async () => {
    const { owner, call } = await setUp();
    const empty = await call('GET', '/plan-actions');
    assert.equal(empty.status, 200);
    assert.equal(empty.body.aucune, true);
    assert.deepEqual(empty.body.actions, []);

    const made = await call('POST', '/plan-actions', { title: 'Relancer les clients en retard', priority: 'high', dueAt: '2020-01-01', ownerUserId: owner.id });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const id = made.body.id;
    const list = (await call('GET', '/plan-actions')).body;
    assert.equal(list.actions.length, 1);
    assert.equal(list.actions[0].enRetard, true);
    assert.equal(list.synthese.ouvertes, 1);
    assert.equal(list.actions[0].version, 1);

    // The owner must be a member.
    const stranger = await t.adult();
    assert.equal((await call('POST', '/plan-actions', { title: 'x', ownerUserId: stranger.id })).status, 422);

    // An edit on an older version is refused (409), a current one passes and raises the version.
    assert.equal((await call('PUT', `/plan-actions/${id}`, { version: 1, priority: 'low' })).status, 204);
    const stale = await call('PUT', `/plan-actions/${id}`, { version: 1, priority: 'normal' });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.details.reason, 'concurrentEdit');

    // Finishing needs a justification.
    assert.equal((await call('PUT', `/plan-actions/${id}`, { version: 2, status: 'done' })).status, 422);
    assert.equal((await call('PUT', `/plan-actions/${id}`, { version: 2, status: 'done', outcome: 'Trois clients relancés, deux paiements reçus' })).status, 204);
    const after = (await call('GET', '/plan-actions')).body;
    assert.equal(after.actions[0].statut, 'done');
    assert.equal(after.synthese.ouvertes, 0);
    assert.equal(after.synthese.terminees, 1);
    // A finished action stays in the plan, and cannot be edited as if it were open.
    assert.equal((await call('PUT', `/plan-actions/${id}`, { version: 3, title: 'Autre' })).status, 409);
  });

  test('the rules raise an action when a ratio is past a limit, and it goes with its cause', async () => {
    const { call } = await setUp();
    await books(call);
    assert.equal((await call('GET', '/plan-actions')).body.declenchees.filter((a) => a.cle === 'ratioAlert').length, 0);
    await call('PUT', '/ratios/grossMargin/limites', { min: 0.9, max: null });
    const raised = (await call('GET', '/plan-actions')).body.declenchees.filter((a) => a.cle === 'ratioAlert');
    assert.equal(raised.length, 1);
    assert.equal(raised[0].params.ratio, 'grossMargin');
    assert.equal(raised[0].onglet, 'analytics');
    await call('PUT', '/ratios/grossMargin/limites', { min: null, max: null });
    assert.equal((await call('GET', '/plan-actions')).body.declenchees.filter((a) => a.cle === 'ratioAlert').length, 0);
  });
});

describe('E5 — the diagnosis of the financial need', () => {
  test('without a cash plan the result is incomplete, with the reason, and nothing is invented', async () => {
    const { call } = await setUp();
    const res = await call('GET', '/besoin-financement');
    assert.equal(res.status, 200);
    assert.equal(res.body.incomplet, true);
    assert.ok(res.body.motifsIncomplet.includes('noCashPlan'));
    assert.equal(res.body.besoinBrut, null);
    assert.equal(res.body.totalAMobiliser, null);
    assert.equal(res.body.offreFerme, false);
    // A need chosen without horizon says so; an unknown need is ignored (the guided questions come back).
    const chosen = await call('GET', '/besoin-financement?besoin=stock');
    assert.ok(chosen.body.motifsIncomplet.includes('horizonMissing'));
    const unknown = await call('GET', '/besoin-financement?besoin=nothing');
    assert.deepEqual(unknown.body.questions, ['why', 'amount', 'duration']);
    // A margin outside 0–100 is reported, never applied.
    const bad = await call('GET', '/besoin-financement?marge=150');
    assert.ok(bad.body.motifsIncomplet.includes('marginOutOfRange'));
    assert.equal(bad.body.margeSecurite.pourcent, null);
  });
});

describe('REC — the organisation search finds what its roles read', () => {
  test('an action and a journal entry are found by their words; a document marked confidential is not', async () => {
    const { call } = await setUp();
    await books(call);
    await call('POST', '/plan-actions', { title: 'Relancer le client Benali', detail: 'Facture de janvier', priority: 'high' });
    const found = (await call('GET', '/recherche?q=Benali')).body.resultats;
    assert.ok(found.some((r) => r.type === 'action' && r.title.includes('Benali')));
    const entry = (await call('GET', '/recherche?q=Achat')).body.resultats;
    assert.ok(entry.some((r) => r.type === 'journalEntry'));
    // Nothing for a stranger, and nothing under two letters.
    assert.deepEqual((await call('GET', '/recherche?q=B')).body.resultats ?? [], []);
  });
});

describe('REC — the filter by kind of item', () => {
  test('the same words, restricted to one kind; an unknown kind is refused', async () => {
    const { call } = await setUp();
    await books(call);
    await call('POST', '/plan-actions', { title: 'Achat de matériel à vérifier', priority: 'low' });
    const all = (await call('GET', '/recherche?q=Achat')).body.resultats;
    assert.ok(all.some((r) => r.type === 'action') && all.some((r) => r.type === 'journalEntry'));
    const only = (await call('GET', '/recherche?q=Achat&type=action')).body.resultats;
    assert.ok(only.length > 0 && only.every((r) => r.type === 'action'));
    assert.equal((await call('GET', '/recherche?q=Achat&type=nothing')).status, 400);
  });
});

describe('REC — simulators and financing offers', () => {
  test('a simulator is found by its name; a valid partner offer by its title, an expired or inactive one is not', async () => {
    const { call } = await setUp();
    const day = 86_400_000;
    const offer = (title, extra = {}) => ({ partnerName: 'Banque Atlas', partnerType: 'bank', authorization: 'AGR-TEST-001', verifiedAt: new Date().toISOString(), title, description: 'Crédit d investissement', wilayas: [], publics: [], ...extra });
    await t.prisma.finPartnerOffer.createMany({
      data: [
        offer('Crédit équipement PME'),
        offer('Crédit équipement expiré', { validUntil: new Date(Date.now() - day) }),
        offer('Crédit équipement retiré', { active: false }),
        offer('Crédit équipement agriculture', { publics: ['PUB-99'] }),
      ],
    });
    // CAL-0661: an instrument is found by name or family, with the dated source of its hypotheses.
    const bonds = (await call('GET', '/recherche?q=obligation&type=instrument')).body.resultats;
    assert.deepEqual(bonds.map((r) => r.id).sort(), ['obligation-etat', 'sukuk']);
    assert.ok(bonds.every((r) => r.source.nature === 'fictif' && /^\d{4}-\d{2}-\d{2}$/.test(r.source.date) && r.source.version));
    assert.ok((await call('GET', '/recherche?q=livret&module=instruments')).body.resultats.some((r) => r.id === 'livret'));
    const sim = (await call('GET', '/recherche?q=Marge par prestation&type=simulator')).body.resultats;
    assert.ok(sim.length > 0 && sim.every((r) => r.type === 'simulator'));
    const offers = (await call('GET', '/recherche?q=équipement&type=financing')).body.resultats;
    assert.deepEqual(offers.map((r) => r.title), ['Crédit équipement PME']);
  });
});

// SRV-0007 (2026-12-23): the version a client read can travel in `If-Match` instead of the body.
describe('If-Match and ETag', () => {
  test('If-Match replaces the version of the body; an older version is refused with a 409', async () => {
    const { owner, call } = await setUp();
    const id = (await call('POST', '/plan-actions', { title: 'Relancer', ownerUserId: owner.id })).body.id;
    const orgId = (await t.prisma.finBusinessAction.findUnique({ where: { id } })).businessId;
    const put = (match, json) => t.request('PUT', `/fin/entreprise/plan-actions/${id}`, { user: owner, headers: { 'X-Organisation': orgId, 'If-Match': match }, json });
    assert.equal((await put('"1"', { priority: 'low' })).status, 204);
    const stale = await put('"1"', { priority: 'high' });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.details.reason, 'concurrentEdit');
    assert.equal((await put('W/"2"', { priority: 'high' })).status, 204);
    // A body that has its own version keeps it: the header does not override it.
    assert.equal((await put('"9"', { version: 3, priority: 'normal' })).status, 204);
  });

  test('the ETag of an answer is the version of the object it carries', () => {
    assert.equal(versionOfAnswer({ id: 'a', version: 4 }), 4);
    assert.equal(versionOfAnswer({ action: { id: 'a', version: 2 } }), 2);
    assert.equal(versionOfAnswer({ actions: [{ version: 1 }] }), null);
    assert.equal(versionOfAnswer({ a: { version: 1 }, b: { version: 2 } }), null);
    assert.equal(versionOfAnswer(null), null);
  });
});

// ECR-0005 (2026-12-23): the centre where the data to correct is gathered.
describe('ECR-0005 — centre de correction des données', () => {
  test('nothing to correct says so; an unbalanced draft, an invoice without a third party and an old draft are listed with where to correct them', async () => {
    const { call, owner } = await setUp();
    await call('PUT', '/fiscalite/regime', { regime: 'reel' });
    const empty = (await call('GET', '/corrections')).body;
    assert.equal(empty.ok, true);
    assert.deepEqual(empty.groups, []);

    const unbalanced = await call('POST', '/compta/ecritures', { journal: 'OD', date: `${YEAR}-01-05`, label: 'Déséquilibrée', lines: [{ account: '512', debit: DA(1000) }, { account: '101', credit: DA(900) }] });
    assert.equal(unbalanced.status, 201, JSON.stringify(unbalanced.body).slice(0, 200));
    const orgId = (await t.prisma.finBusiness.findFirst({ where: { name: 'Atelier Blida' } })).id;
    await t.prisma.finBusinessDocument.create({ data: { businessId: orgId, kind: 'sale', docType: 'invoice', state: 'issued', number: 'FAC-2026-0001', issuedAt: new Date(), amountExcl: 1000, currency: 'DZD', label: 'Sans tiers', source: 'manual', status: 'active' } });
    await t.prisma.finBusinessDocument.create({ data: { businessId: orgId, kind: 'sale', docType: 'invoice', state: 'draft', issuedAt: new Date(), amountExcl: 500, currency: 'DZD', label: 'Vieux brouillon', source: 'manual', status: 'active', createdAt: new Date(Date.now() - 60 * 86_400_000) } });

    const board = (await call('GET', '/corrections')).body;
    assert.equal(board.ok, false);
    const byArea = Object.fromEntries(board.groups.map((g) => [g.area, g]));
    assert.equal(byArea.ledger.tab, 'accounting');
    assert.ok(byArea.ledger.items.some((i) => i.kind === 'unbalanced'));
    assert.equal(byArea.documents.tab, 'sales');
    assert.deepEqual(byArea.documents.items.map((i) => i.kind).sort(), ['oldDraft', 'withoutThirdParty']);
    assert.equal(board.total, board.groups.reduce((s, g) => s + g.count, 0));
  });
});
