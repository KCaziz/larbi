import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { detectIntent } from '../../src/services/finBusinessTools.service.js';
import { unitCostTrend } from '../../src/services/finCopilotMore.service.js';

// test.txt E1 (2026-12-22) — the copilot of the professional spaces: the questions of the client's 17_COPILOTE that the
// application can answer. Recognised by words (no generation), answered by the figures of the dashboards, an
// invoices list, or the part of the space that does the job. Anything else answers the menu, never an invented sentence.

// The client's own wording (BOT-001 …) and the question each one must reach.
const CLIENT_WORDING = [
  ['Combien me doit le client X ?', 'clientBalance'],
  ['Ma facture a-t-elle été réglée ?', 'invoiceStatus'],
  ['Préparer ma prochaine échéance', 'deadlines'],
  ['Calculer ma provision', 'provision'],
  ['Quand mon cash devient-il négatif ?', 'cashNegative'],
  ['Quelle facture relancer ?', 'whoOwes'],
  ['Pourquoi ma marge baisse ?', 'margin'],
  ['Pourquoi mon cash baisse ?', 'bfr'], // TST-00079
  ['Pourquoi ma trésorerie baisse ?', 'bfr'],
  ['Suis-je proche d’un seuil ?', 'threshold'],
  ['Comment créer mon entreprise ?', 'goCreate'],
  ['Quel est mon seuil de rentabilité ?', 'breakEven'],
  ['Combien de mois d’autonomie ?', 'runway'],
  ['Pourquoi mon BFR augmente ?', 'bfr'],
  ['Puis-je financer mes factures ?', 'factoringCheck'],
  ['Ma mission est-elle rentable ?', 'missionMargin'],
  ['Facturation', 'goInvoice'],
  ['Projet', 'goProject'],
  ['Puis-je acheter un équipement ?', 'goEquipment'],
  ['Puis-je acheter une machine ?', 'goEquipment'],
  ['Je ne trouve pas cette fonction', 'lost'],
  ['Quels dossiers financeurs ai-je partagés ?', 'sharedFiles'],
  ['Quel est mon coût d’acquisition ?', 'cacQuestion'],
  ['Quel effet aurait cette levée ?', 'roundEffect'],
  ['Quand faut-il commander ?', 'goPurchasing'],
  ['Comparer les financements', 'goCompareFunding'],
  ['Préparer mon passeport', 'goPassport'],
  ['Quel est mon solde ?', 'cashNow'],
  ['Je veux facturer', 'goInvoice'],
  ['Qui doit me payer ?', 'whoOwes'],
  ['Créer un projet', 'goProject'],
  ['Quel jalon est en retard ?', 'projectMilestones'],
  ['Combien reste-t-il à dépenser ?', 'projectBudget'],
  ['Qui est disponible ?', 'goLeave'],
  ['Suis-je proche du plafond ?', 'threshold'],
  ['Quel est mon MRR ?', 'mrr'],
  ['Combien de mois reste-t-il ?', 'runway'],
  ['Prévision 13 semaines', 'forecast'],
  ['Quels documents sont nécessaires ?', 'goDocuments'],
  ['Créer mon rapport mensuel', 'goReport'],
  ['Clôturer le mois', 'goClosing'],
  ['Importer mon fichier', 'goImport'],
  ['Je suis perdu', 'lost'],
  ['Quelle est ma prochaine action ?', 'nextAction'],
  ['Mon client export a-t-il payé ?', 'goTrade'],
  ['Combien dois-je provisionner ?', 'provision'],
  ['Quelle est ma marge ?', 'margin'],
  ['Mon entreprise manque-t-elle de cash ?', 'cashNegative'],
  ['Combien de mois puis-je tenir ?', 'runway'],
  ['Quels documents pour financer ?', 'goDocuments'],
  ['Quels justificatifs manquent pour mon opération ?', 'goTrade'],
  ['Quel est mon stock disponible ?', 'stock'],
  ['Quels frais sont à ma charge selon l’Incoterm ?', 'goTrade'],
  ['Quel impact si le change évolue de 5 % ?', 'exchange'],
  ['Quel budget reste à mon projet Algérie ?', 'projectBudget'],
  ['Quels paiements ne sont pas justifiés ?', 'projectProofs'],
  ['Quel est l’avancement de mes jalons ?', 'projectMilestones'],
  ['Quel est l’impact du change sur mon projet ?', 'exchange'],
];

describe('the questions are recognised by their words, in the client’s own wording', () => {
  test('every wording reaches its question; a question out of the list reaches none', () => {
    const wrong = CLIENT_WORDING.filter(([question, expected]) => detectIntent(question) !== expected).map(([question]) => `${question} → ${detectIntent(question)}`);
    assert.deepEqual(wrong, []);
    for (const out of ['Quel temps fera-t-il ?', 'Raconte-moi une blague', 'zzz']) assert.equal(detectIntent(out), null, out);
  });
  test('the question is recognised in English and in Arabic too', () => {
    assert.equal(detectIntent('What is my margin?'), 'margin');
    assert.equal(detectIntent('Which invoice should I chase?'), 'whoOwes');
    assert.equal(detectIntent('ما هو هامشي؟'), 'margin');
    assert.equal(detectIntent('كم شهر أستطيع الصمود'), 'runway');
  });
});

// BOT-019, BOT-098 (R60-56): the unit cost of the last two finished orders of each product and its change.
describe('the unit cost of a product', () => {
  const order = (numero, productId, cost, closLe, statut = 'done') => ({ numero, productId, produit: `P-${productId}`, statut, coutMatiereUnitaire: cost, closLe, quantiteRebut: 0 });
  test('the change between the last two finished orders, the largest rise first; an order without a valued cost is skipped', () => {
    const rows = unitCostTrend({
      ordres: [order('OF-1', 'a', 1000, '2026-11-01'), order('OF-3', 'a', 1300, '2026-12-01'), order('OF-2', 'a', null, '2026-11-15'), order('OF-4', 'b', 500, '2026-12-02'), order('OF-5', 'b', 900, null, 'in_progress')],
      nomenclatures: [{ productId: 'a', coutStandard: { total: 1100 }, comparaison: { ecartCout: 150 } }],
    });
    assert.deepEqual(rows.map((r) => [r.order, r.unitCost, r.previousOrder, r.change]), [['OF-3', 1300, 'OF-1', 300], ['OF-4', 500, null, null]]);
    assert.deepEqual([rows[0].standard, rows[0].bomChange, rows[1].standard], [1100, 150, null], 'no bill of materials: no standard cost, never 0');
    assert.deepEqual(unitCostTrend({ ordres: [], nomenclatures: [] }), []);
  });
});

describe('the answers', () => {
  let t;
  before(async () => {
    t = await boot();
    await t.reset();
  });
  after(() => t.close());

  async function organisation(publicKey) {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Samia', currency: 'DZD', publicKey } });
    let n = 0;
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': created.body.entreprise.id, 'Idempotency-Key': `cp-${n++}` }, json });
    const ask = async (question) => (await call('POST', '/copilote', { question })).body;
    return { call, ask, owner, id: created.body.entreprise.id };
  }
  const DA = (n) => n * 100;
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

  test('a question about a figure answers the dashboard figure; with nothing entered it is « not computed », never 0', async () => {
    const { ask } = await organisation('PUB-02');
    const a = await ask('Suis-je proche d’un seuil ?');
    assert.equal(a.intent, 'threshold');
    assert.equal(a.indicators.length, 1, 'the auto-entrepreneur follows its ceiling');
    assert.equal(a.indicators[0].answer.resultat, null);
  });

  test('the overdue invoices to chase, the largest first; the same figures as the dashboard', async () => {
    const { call, ask } = await organisation('PUB-02');
    const sale = (amount, dueAt, label) => ({ kind: 'sale', label, issuedAt: day(-60), dueAt, amountExcl: DA(amount), taxAmount: 0, currency: 'DZD' });
    for (const body of [sale(50_000, day(-30), 'Petite mission'), sale(300_000, day(-10), 'Grande mission'), sale(80_000, day(20), 'Pas encore due')]) {
      const made = await call('POST', '/documents', body);
      assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 200));
    }
    const a = await ask('Quelle facture relancer ?');
    assert.equal(a.intent, 'whoOwes');
    assert.deepEqual(a.rows.map((r) => r.outstanding), [DA(300_000), DA(50_000)], 'only the overdue ones, the largest first');
    const empty = await (await organisation('PUB-02')).ask('Qui doit me payer ?');
    assert.deepEqual(empty.rows, [], 'nothing to chase: an empty list, not an invented one');
  });

  test('a question about « where » points to the part of the space; « I am lost » gives the parts; the unknown gives the menu', async () => {
    const { ask } = await organisation('PUB-01');
    assert.deepEqual((await ask('Je veux facturer')).go, { tab: 'sales' });
    assert.deepEqual((await ask('Clôturer le mois')).go, { tab: 'accounting' });
    assert.ok((await ask('Je suis perdu')).goMany.length >= 5);
    const unknown = await ask('Quel temps fera-t-il ?');
    assert.equal(unknown.intent, null);
    assert.ok(unknown.menu.length >= 8);
  });

  // BOT-050 (23/12): the margin of each service; « non calculé » without a direct cost, never 0.
  test('« Ma mission est-elle rentable ? » answers the margin of each service of the period', async () => {
    const { call, ask } = await organisation('PUB-01');
    const client = (await call('POST', '/tiers', { kind: 'client', name: 'Client SARL' })).body.tiers.id;
    const made = await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client, label: 'Vente', issuedAt: day(-3), dueAt: day(30), currency: 'DZD', lines: [{ label: 'Audit', quantity: 2, unitPrice: DA(10_000) }, { label: 'Conseil', quantity: 1, unitPrice: DA(5_000) }] });
    assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 200));
    assert.equal((await call('PUT', '/rentabilite/prestations', { label: 'Audit', directCost: DA(4_000), minutesPerUnit: 60 })).status < 400, true);
    const a = await ask('Ma mission est-elle rentable ?');
    assert.equal(a.intent, 'missionMargin');
    assert.deepEqual(a.go, { tab: 'reports' });
    const audit = a.missions.rows.find((r) => r.label === 'Audit');
    assert.equal(audit.revenue, DA(20_000));
    assert.equal(audit.margin, DA(12_000), '20 000 − 2 × 4 000');
    assert.equal(audit.marginPerHour, DA(6_000), '12 000 over 2 hours');
    assert.equal(a.missions.rows.find((r) => r.label === 'Conseil').margin, null, 'no direct cost: not computed, never 0');
    // Another public has no profitability screen: the part of the space only.
    const pme = await (await organisation('PUB-06')).ask('Ma mission est-elle rentable ?');
    assert.equal(pme.missions, undefined);
  });

  // BOT-026 … BOT-042, BOT-010, BOT-096 (24/12): a theme opens its part and carries the figures that measure it; « non calculé »
  // when the data is missing, never 0; a theme without such a figure only opens its part.
  test('a theme answers its part and the figures of the dashboards that measure it', async () => {
    const { call, ask } = await organisation('PUB-06');
    const made = await call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: day(-5), dueAt: day(25), amountExcl: DA(400_000), taxAmount: 0, currency: 'DZD', number: 'F-1' });
    assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 200));
    const invoicing = await ask('Facturation');
    assert.equal(invoicing.intent, 'goInvoice');
    assert.deepEqual(invoicing.go, { tab: 'sales' });
    const invoiced = invoicing.indicators.find((i) => i.source === 'caFacture');
    assert.ok(invoiced, 'the invoiced turnover comes with the answer');
    assert.equal(invoiced.answer.resultat, DA(400_000));
    const equipment = await ask('Puis-je acheter une machine ?');
    assert.equal(equipment.intent, 'goEquipment');
    assert.deepEqual(equipment.go, { tab: 'tools' });
    assert.ok(Array.isArray(equipment.indicators) && equipment.indicators.length > 0);
    // A theme whose figures the public does not follow: the part only, never an empty list of figures.
    const leave = await ask('Congés');
    assert.deepEqual(leave.go, { tab: 'hr' });
    assert.equal(leave.indicators, undefined);
    const lost = await ask('Je ne trouve pas cette fonction');
    assert.ok(lost.goMany.length >= 5, 'the parts of the space, one click each');
  });

  // BOT-063 … BOT-086: the menu of a module, by its name — the parts of the space, or the page; never a figure.
  test('a module asked by its name answers its menu; a module this application does not have answers the menu of questions', async () => {
    const { ask } = await organisation('PUB-06');
    const erp = await ask('ERP');
    assert.equal(erp.module, 'ERP');
    assert.deepEqual(erp.goMany.map((g) => g.tab), ['stock', 'purchasing', 'production']);
    assert.equal((await ask('Facturation professionnelle')).module, 'FAC');
    assert.equal((await ask('Gestion RH')).module, 'RH');
    assert.equal((await ask('Espace comptable')).goTo, '/cabinet');
    assert.equal((await ask('Formations et progression')).goTo, '/formation');
    // BOT-076: the cohorts open on the learner's page.
    assert.equal((await ask('Mes cohortes')).goTo, '/app/mes-cohortes');
    // « Bourse Lab » is not in this application: no made-up menu.
    assert.equal((await ask('Bourse Lab')).intent, null);
  });

  // BOT-052: « Où en est mon MVP ? » — only what the start-up wrote.
  test('the progress of the MVP: accepted proofs, or « nothing written », never a made-up percentage', async () => {
    const { ask, call } = await organisation('PUB-04');
    const empty = await ask('Où en est mon MVP ?');
    assert.equal(empty.intent, 'mvp');
    assert.deepEqual(empty.mvp, { hypotheses: 0, validated: 0, milestones: 0, reached: 0 });
    assert.deepEqual(empty.go, { tab: 'validation' });
    const made = await call('POST', '/validation/hypotheses', { kind: 'probleme', statement: 'Les artisans perdent du temps sur leurs devis' });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 300));
    await call('PUT', `/validation/hypotheses/${made.body.hypothese?.id ?? made.body.id}`, { status: 'validee', result: 'Quinze artisans sur vingt le confirment' });
    const after = await ask('Où en est mon MVP ?');
    assert.equal(after.mvp.hypotheses, 1);
    assert.equal(after.mvp.validated, 1);
  });

  // BOT-087, 100, 101, 106: the trade questions answer the open operations — missing pieces and landed cost per unit.
  test('a trade question lists the open operations, their missing pieces and their unit cost (« not computed » without a rate)', async () => {
    const { call, ask } = await organisation('PUB-09');
    const none = await ask('Quels justificatifs manquent pour mon opération ?');
    assert.equal(none.intent, 'goTrade');
    assert.deepEqual(none.trade.operations, [], 'no operation: an empty list, not an invented one');
    const op = (await call('POST', '/operations', { kind: 'micro_import', label: 'Tissu Istanbul', country: 'TR', currency: 'TRY', quantityOrdered: 100 })).body.operation;
    await call('PUT', `/operations/${op.id}/pieces`, { kind: 'commercial_invoice', status: 'accepted', reference: 'F-1' });
    const a = await ask('Quels justificatifs manquent pour mon opération ?');
    const row = a.trade.operations.find((o) => o.id === op.id);
    assert.deepEqual([row.required, row.accepted, row.missing], [4, 1, 3]);
    assert.equal(row.unitCost.resultat, null, 'no cost entered: not computed, never 0');
    assert.ok('resultat' in row.landed, 'the landed cost is the engine answer');
    assert.deepEqual(a.go, { tab: 'trade' });
    // A closed operation is not « in progress ».
    await call('PUT', `/operations/${op.id}`, { status: 'closed' });
    assert.equal((await ask('Quel est mon coût rendu par unité ?')).trade.operations.length, 0);
  });

  // BOT-016: « Quels ratios se dégradent ? » — the ratios past the limits the organisation set; nothing entered says so.
  test('the degrading ratios: with nothing entered, « no entries », never a made-up list', async () => {
    const { ask } = await organisation('PUB-06');
    const a = await ask('Quels ratios se dégradent ?');
    assert.equal(a.intent, 'ratiosDegrading');
    assert.equal(a.ratiosAlert.saisies, false);
    assert.deepEqual(a.ratiosAlert.enAlerte, []);
  });

  // BOT-020: « Quand faut-il commander ? » — the orders of the replenishment plan; nothing guessed without the inputs.
  test('when to order: the plan’s proposed orders by date, none while sales or an offer is missing', async () => {
    const { call, ask } = await organisation('PUB-06');
    const item = (await call('POST', '/stock/articles', { name: 'Farine', unit: 'kg' })).body.article;
    await call('POST', '/stock/mouvements', { itemId: item.id, kind: 'in', quantity: 100, movedAt: new Date().toISOString(), totalCost: 1_000_000 });
    const before = await ask('Quand faut-il commander ?');
    assert.equal(before.intent, 'goPurchasing');
    assert.deepEqual(before.orders, [], 'no average sales nor offer: no order, never a guessed quantity');
    const supplier = (await call('POST', '/tiers', { kind: 'supplier', name: 'Moulin' })).body.tiers;
    await call('PUT', `/stock/articles/${item.id}/fiche`, { ventesMoyennesJour: 10, stockSecurite: 5 });
    await call('POST', '/reapprovisionnement/offres', { articleId: item.id, fournisseurId: supplier.id, prix: 10_000, delaiJours: 9 });
    const plan = (await call('GET', '/reapprovisionnement')).body;
    const a = await ask('Quand faut-il commander ?');
    assert.deepEqual(a.orders.map((o) => [o.name, o.quantity]), plan.calendrier.map((c) => [c.nom, c.quantite]), 'the same orders as the plan');
    assert.ok(a.orders.length >= 1);
  });

  // BOT-018: « Quelle machine ralentit l’atelier ? » — the steering’s bottleneck, or none without hours.
  test('the bottleneck: none without hours, then the most loaded line of the month', async () => {
    const { call, ask } = await organisation('PUB-07');
    assert.equal((await ask('Quelle machine ralentit l’atelier ?')).bottleneck, null);
    const made = await call('POST', '/production/sites', { kind: 'site', name: 'Usine' });
    assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 300));
    const usine = made.body.site;
    const atelier = (await call('POST', '/production/sites', { kind: 'workshop', name: 'Atelier', parentId: usine.id })).body.site;
    const line = (await call('POST', '/production/sites', { kind: 'line', name: 'Ligne 1', parentId: atelier.id, capacityPerHour: 500, calendar: '1x8' })).body.site;
    const month = new Date().toISOString().slice(0, 7);
    assert.equal((await call('PUT', '/production/capacite', { siteId: line.id, month, availableHours: 160 })).status, 200);
    const steer = (await call('GET', `/production/pilotage?mois=${month}`)).body;
    const expected = steer.capacite.find((r) => r.goulot);
    const a = await ask('Quelle machine ralentit l’atelier ?');
    assert.equal(a.intent, 'goProduction');
    assert.deepEqual(a.bottleneck && [a.bottleneck.name, a.bottleneck.load], expected ? [expected.nom, expected.tauxCharge] : null, 'the same figures as the steering');
  });

  // BOT-017 and BOT-025: the invoices meeting the declared criteria; the financer files shared.
  test('invoice financing and shared files: the same check as the screen, empty lists when nothing is there', async () => {
    const { call, ask } = await organisation('PUB-06');
    const f = await ask('Puis-je financer mes factures ?');
    assert.equal(f.intent, 'factoringCheck');
    const screen = (await call('GET', '/passeport/financement-factures')).body;
    if (screen?.eligibles) assert.equal(f.factoring.eligible, screen.eligibles.length, 'the same count as the screen');
    assert.equal(f.factoring.eligible, 0);
    assert.equal(f.factoring.amount.resultat, null, 'no eligible invoice: not computed, never 0');
    const s = await ask('Quels dossiers financeurs ai-je partagés ?');
    assert.equal(s.intent, 'sharedFiles');
    assert.deepEqual(s.shares, []);
    assert.deepEqual(s.go, { tab: 'funding' });
  });

  // BOT-089 and BOT-090: the CAC of the latest period, and the share the new capital would take in the rounds entered.
  test('the acquisition cost and the effect of a round: computed from what was entered, « not computed » otherwise', async () => {
    const { call, ask } = await organisation('PUB-04');
    const none = await ask('Quel est mon coût d’acquisition ?');
    assert.equal(none.intent, 'cacQuestion');
    assert.deepEqual([none.cac.period, none.cac.total], [null, null]);
    const put = (body) => call('PUT', '/startup-lab/acquisition', body);
    assert.ok((await put({ period: '2026-10', channel: 'Réseaux', marketingBudget: 100_000, newPayers: 4, clientsStart: 10, clientsLost: 1 })).status < 400);
    assert.ok((await put({ period: '2026-11', channel: 'Réseaux', marketingBudget: 60_000, newPayers: 2, clientsStart: 12, clientsLost: 0 })).status < 400);
    assert.ok((await put({ period: '2026-11', channel: 'Salons', marketingBudget: 40_000, newPayers: 3, clientsStart: 12, clientsLost: 0 })).status < 400);
    const a = await ask('Quel est mon coût d’acquisition ?');
    assert.equal(a.cac.period, '2026-11', 'the latest period');
    assert.equal(a.cac.total, 20_000, '(60 000 + 40 000) / 5 new payers, not the mean of the channels');
    assert.equal(a.cac.rows.length, 2);
    assert.deepEqual((await ask('Quel effet aurait cette levée ?')).rounds, []);
    const made = await call('POST', '/levees', { libelle: 'Amorçage', valorisationAvant: 8_000_000, apport: 2_000_000 });
    assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 300));
    const r = await ask('Quel effet aurait cette levée ?');
    assert.equal(r.intent, 'roundEffect');
    assert.equal(r.rounds.length, 1);
    assert.equal(r.rounds[0].investorsShare, 0.2, '2 000 000 / (8 000 000 + 2 000 000)');
  });

  // BOT-088 and BOT-107: the export receivable — nothing invented without an export invoice.
  test('the export receivable: none without an export invoice', async () => {
    const { call, ask } = await organisation('PUB-09');
    await call('POST', '/operations', { kind: 'export', label: 'Dattes', country: 'FR', currency: 'EUR' });
    const a = await ask('Quelle est ma créance export ?');
    assert.equal(a.intent, 'goTrade');
    assert.deepEqual(a.trade.exportReceivables, []);
  });

  // BOT-103, 104, 105 (R60-56): the cash of a micro-import trip, the costs the Incoterm leaves to me, a 5 % change of the rates.
  test('a trip, an Incoterm and a 5 % change of the rates: computed from what was entered, said missing otherwise', async () => {
    const { call, ask } = await organisation('PUB-09');
    const rated = { rate: 150, rateDate: day(-2), rateSource: 'Banque d’Algérie' };
    assert.deepEqual((await ask('Quel impact si le change évolue de 5 % ?')).fx, [], 'no operation: no effect to show');
    const trip = (await call('POST', '/operations', { kind: 'micro_import', label: 'Tissu Istanbul', country: 'TR', currency: 'EUR', quantityOrdered: 100 })).body.operation;
    const fob = (await call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence', quantityOrdered: 400 })).body.operation;
    let a = await ask('Quel besoin de trésorerie pour mon voyage ?');
    let row = a.trade.operations.find((o) => o.id === trip.id);
    assert.deepEqual([row.cashNeed.lines, row.cashNeed.total], [0, null], 'no cost entered: no need is made up');
    assert.equal(row.incoterm, null, 'no Incoterm entered: none is assumed');
    await call('POST', `/operations/${trip.id}/couts`, { kind: 'goods', amount: 100_000, currency: 'EUR', ...rated });
    await call('POST', `/operations/${trip.id}/couts`, { kind: 'transport', amount: DA(30_000), currency: 'DZD' });
    a = await ask('Quel besoin de trésorerie pour mon voyage ?');
    row = a.trade.operations.find((o) => o.id === trip.id);
    // 1 000 € × 150 = 150 000 DA of goods, plus 30 000 DA of transport.
    assert.deepEqual([row.cashNeed.goods, row.cashNeed.others, row.cashNeed.total], [DA(150_000), DA(30_000), DA(180_000)]);
    // BOT-087: no unit cost before the goods are received (the net units are not known), never the quantity ordered.
    assert.equal(row.unitCost.resultat, null);
    // FOB, bought: the main carriage, the insurance and the import clearance are mine; the export clearance is the seller's.
    const share = a.trade.operations.find((o) => o.id === fob.id).incoterm;
    assert.deepEqual([share.code, share.side, share.mine], ['FOB', 'buyer', ['mainCarriage', 'importClearance']]);
    assert.equal(share.place, 'Port de Valence');
    assert.equal('cashNeed' in a.trade.operations.find((o) => o.id === fob.id), false, 'a trip is a micro-import');
    // +5 % on the euro: 150 000 → 157 500 DA of goods; the dinar transport does not move.
    const fx = (await ask('Quel impact si le change évolue de 5 % ?')).fx;
    const t1 = fx.find((r) => r.id === trip.id);
    assert.deepEqual([t1.before, t1.after, t1.effect.resultat], [DA(180_000), DA(187_500), DA(7_500)]);
    assert.equal(fx.find((r) => r.id === fob.id).effect.resultat, null, 'no cost: not computed, never 0');
    // BOT-087: received, 98 good units out of 100 — the landed cost per net unit, the same figure as the operation's card.
    const item = (await call('POST', '/stock/articles', { name: 'Tissu', unit: 'mètre' })).body.article;
    const bought = (await call('POST', '/operations', { kind: 'import', label: 'Tissu Bursa', country: 'TR', currency: 'EUR', itemId: item.id, quantityOrdered: 100 })).body.operation;
    await call('POST', `/operations/${bought.id}/couts`, { kind: 'goods', amount: 100_000, currency: 'EUR', ...rated });
    await call('POST', `/operations/${bought.id}/couts`, { kind: 'transport', amount: DA(46_000), currency: 'DZD' });
    const received = await call('POST', `/operations/${bought.id}/reception`, { receivedAt: day(-1), quantityReceived: 100, quantityDamaged: 2 });
    assert.ok(received.status < 400, JSON.stringify(received.body).slice(0, 200));
    const unit = (await ask('Quel est mon coût rendu par unité ?')).trade.operations.find((o) => o.id === bought.id);
    // (150 000 + 46 000) DA ÷ 98 = 2 000 DA.
    assert.deepEqual([unit.landed.resultat, unit.unitCost.resultat], [DA(196_000), DA(2_000)]);
  });

  // BOT-012 (R60-57): the creation path — done, left, the next step and the part of the space that does it.
  test('« Comment créer mon entreprise ? »: the steps done and the next one, from the creation path', async () => {
    const { call, ask } = await organisation('PUB-03');
    let a = await ask('Comment créer mon entreprise ?');
    assert.equal(a.intent, 'goCreate');
    assert.equal(a.creation.done, 0);
    assert.equal(a.creation.next.key, 'idee');
    assert.deepEqual(a.go, { tab: 'company' });
    assert.equal((await call('PUT', '/creation/etapes/idee', { done: true })).status, 200);
    a = await ask('Comment créer mon entreprise ?');
    assert.deepEqual([a.creation.done, a.creation.next.key, a.go.tab], [1, 'marche', 'validation'], 'the next step opens its own part');
    assert.equal(a.creation.left.includes('idee'), false);
    assert.equal(a.creation.left.includes('label'), false, 'an optional step is never required');
  });

  // BOT-023 (R60-57): the next action — the rules raised, then the open actions, the late ones first.
  test('« Quelle est ma prochaine action ? »: the open actions of the plan, the late one first; nothing made up', async () => {
    const { call, ask } = await organisation('PUB-06');
    let a = await ask('Quelle est ma prochaine action ?');
    assert.equal(a.intent, 'nextAction');
    assert.deepEqual(a.next.actions, []);
    assert.equal(a.next.none, a.next.raised.length === 0);
    await call('POST', '/plan-actions', { title: 'Relancer la banque', dueAt: day(10), priority: 'normal' });
    await call('POST', '/plan-actions', { title: 'Déposer la déclaration', dueAt: day(-3), priority: 'normal' });
    a = await ask('Quelle est ma prochaine action ?');
    assert.deepEqual(a.next.actions.map((x) => [x.title, x.late]), [['Déposer la déclaration', true], ['Relancer la banque', false]]);
    assert.equal(a.next.none, false);
    assert.deepEqual(a.go, { tab: 'steer' });
  });

  // BOT-022, BOT-099 (R60-56): the passport checks of the last twelve months, computed now and saved nowhere.
  test('« Préparer mon passeport »: the checks still missing, nothing prepared on the way', async () => {
    const { call, ask } = await organisation('PUB-06');
    const a = await ask('Préparer mon passeport');
    assert.equal(a.intent, 'goPassport');
    assert.deepEqual(a.go, { tab: 'funding' });
    assert.ok(a.passport.checks.length > 0);
    assert.ok(a.passport.missing.includes('history') && a.passport.missing.includes('books'), 'an empty organisation meets neither');
    assert.equal(a.passport.last, null);
    assert.equal(a.passport.provisional, true);
    assert.equal((await ask('Quels documents pour financer ?')).passport.missing.length, a.passport.missing.length);
    assert.deepEqual((await call('GET', '/passeports')).body.passeports, [], 'asking prepares no passport');
  });

  // CAL-0493, BOT-033, BOT-040, BOT-041 (2026-12-24): each part opens only for the right it needs.
  test('the HR manager is opened the payroll and the leave without reading the finances; the storekeeper is not, and is told which right', async () => {
    const { call, id } = await organisation('PUB-06');
    const invite = async (role) => {
      const user = await t.adult();
      const invited = await call('POST', '/membres', { email: user.email, role });
      await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user });
      return user;
    };
    const hr = await invite('hr_manager');
    const keeper = await invite('storekeeper');
    const ask = (user, question) => t.request('POST', '/fin/entreprise/copilote', { user, headers: { 'X-Organisation': id, 'Idempotency-Key': `r-${Math.random()}` }, json: { question } });
    const pay = await ask(hr, 'Où est la paie ?');
    assert.equal(pay.status, 200, JSON.stringify(pay.body).slice(0, 200));
    assert.deepEqual(pay.body.go, { tab: 'payroll' });
    assert.equal((await ask(hr, 'Qui est en congé ?')).status, 200);
    const figures = await ask(hr, 'Quelle est ma trésorerie ?');
    assert.equal(figures.status, 403, 'the HR manager does not read the finances');
    const denied = await ask(keeper, 'Où est la paie ?');
    assert.equal(denied.status, 403);
    assert.equal(denied.body.error.details.need, 'payroll.read');
    assert.equal((await ask(keeper, 'Combien de stock ?')).status, 403, 'a storekeeper reads quantities elsewhere, not the figures');
  });

  // BOT-049 (R60-56): who is available today — an approved absence covering today takes the person away, a request does not.
  test('« Qui est disponible ? »: the staff under contract, minus an approved absence of today', async () => {
    const { call, ask, id } = await organisation('PUB-06');
    const hr = await t.adult();
    const invited = await call('POST', '/membres', { email: hr.email, role: 'hr_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: hr });
    const add = async (fullName, extra = {}) => (await call('POST', '/personnel', { fullName, position: 'Technicien', contract: 'cdi', startedAt: day(-400), leaveRightsPerYear: 30, ...extra })).body.salarie;
    const nadia = await add('Nadia B.');
    const karim = await add('Karim A.');
    await add('Ancien salarié', { endedAt: day(-30) });
    const away = (await call('POST', `/personnel/${nadia.id}/absences`, { kind: 'conge', startsAt: new Date(Date.now() - 86_400_000).toISOString(), endsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), days: 4 })).body.absence;
    await call('POST', `/personnel/${karim.id}/absences`, { kind: 'conge', startsAt: new Date().toISOString(), endsAt: new Date().toISOString(), days: 1 });
    let staff = (await ask('Qui est disponible ?')).staff;
    assert.deepEqual(staff.available.map((e) => e.name), ['Karim A.', 'Nadia B.'], 'requests only: everybody is there; the one who left is not');
    const approved = await t.request('POST', `/fin/entreprise/personnel/${nadia.id}/absences/${away.id}/approuver`, { user: hr, headers: { 'X-Organisation': id } });
    assert.ok(approved.status < 400, JSON.stringify(approved.body).slice(0, 200));
    staff = (await ask('Qui est disponible ?')).staff;
    assert.deepEqual(staff.available.map((e) => e.name), ['Karim A.']);
    assert.deepEqual(staff.away.map((e) => [e.name, e.kind]), [['Nadia B.', 'conge']]);
  });

  // BOT-088 and BOT-107 (R60-56): a real export invoice, partly paid — invoiced, paid, still open and age, the same figures as the invoice.
  test('the export receivable: an export invoice partly paid gives what is still owed and its age', async () => {
    const { call, ask } = await organisation('PUB-09');
    const op = (await call('POST', '/operations', { kind: 'export', label: 'Dattes', country: 'FR', currency: 'EUR' })).body.operation;
    const made = await call('POST', '/documents', { kind: 'sale', number: 'EXP-1', label: 'Dattes Deglet Nour', issuedAt: day(-40), dueAt: day(-10), amountExcl: DA(200_000), taxAmount: 0, currency: 'DZD', operationId: op.id });
    assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 200));
    const invoice = made.body.document;
    const paid = await call('POST', `/documents/${invoice.id}/reglements`, { value: DA(50_000), currency: 'DZD', receivedAt: day(-5) });
    assert.ok(paid.status < 400, JSON.stringify(paid.body).slice(0, 200));
    // A sale outside any export operation is not an export receivable.
    await call('POST', '/documents', { kind: 'sale', number: 'LOC-1', label: 'Vente locale', issuedAt: day(-40), dueAt: day(-10), amountExcl: DA(90_000), taxAmount: 0, currency: 'DZD' });
    const a = await ask('Mon client export a-t-il payé ?');
    assert.equal(a.intent, 'goTrade');
    assert.equal(a.trade.exportReceivables.length, 1, 'only the invoice of the export operation');
    const row = a.trade.exportReceivables[0];
    assert.deepEqual([row.number, row.invoiced, row.paid, row.open], ['EXP-1', DA(200_000), DA(50_000), DA(150_000)]);
    assert.ok(row.ageDays >= 9 && row.ageDays <= 11, `overdue for about 10 days, got ${row.ageDays}`);
    // Fully paid: nothing is owed any more.
    await call('POST', `/documents/${invoice.id}/reglements`, { value: DA(150_000), currency: 'DZD', receivedAt: day(-1) });
    assert.deepEqual((await ask('Quelle est ma créance export ?')).trade.exportReceivables, []);
  });
});
