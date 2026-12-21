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
  ['Puis-je financer mes factures ?', 'goFinancing'],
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
});
