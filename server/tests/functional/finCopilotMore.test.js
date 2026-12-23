import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { detectIntent } from '../../src/services/finBusinessTools.service.js';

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
  ['Suis-je proche d’un seuil ?', 'threshold'],
  ['Comment créer mon entreprise ?', 'goCreate'],
  ['Quel est mon seuil de rentabilité ?', 'breakEven'],
  ['Combien de mois d’autonomie ?', 'runway'],
  ['Pourquoi mon BFR augmente ?', 'bfr'],
  ['Puis-je financer mes factures ?', 'factoringCheck'],
  ['Ma mission est-elle rentable ?', 'missionMargin'],
  ['Quels dossiers financeurs ai-je partagés ?', 'sharedFiles'],
  ['Quel est mon coût d’acquisition ?', 'cacQuestion'],
  ['Quel effet aurait cette levée ?', 'roundEffect'],
  ['Quand faut-il commander ?', 'goPurchasing'],
  ['Comparer les financements', 'goFinancing'],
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
    return { call, ask };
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
});
