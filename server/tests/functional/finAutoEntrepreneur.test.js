import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 2026-12-19 — « pour les auto-entrepreneurs la comptabilisation se fait mal »: an organisation without accounts
// (C01) keeps a register of receipts and expenses; its sales carry no VAT under the IFU; its G12 is declared from that
// register, not from ledger accounts it does not have. Every figure below is worked by hand.

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

const y = new Date().getUTCFullYear() - 1;
const DA = (n) => n * 100;
const fig = (r) => ({ ca: r.chiffreAffaires.facture, encaisse: r.totaux.recettes, depenses: r.totaux.depenses, solde: r.totaux.solde });

async function organisation(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Samia AE', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': created.body.entreprise.id, 'Idempotency-Key': `ae-${n++}` }, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { call, ok };
}
const sale = (issuedAt, amount, taxAmount = 0, extra = {}) => ({ kind: 'sale', label: 'Prestation', issuedAt, amountExcl: DA(amount), taxAmount: DA(taxAmount), currency: 'DZD', ...extra });
const purchase = (issuedAt, excl, tax, number) => ({ kind: 'purchase', number, label: 'Matériel', issuedAt, amountExcl: DA(excl), taxAmount: DA(tax), currency: 'DZD' });
const pay = (value, receivedAt, method = 'virement') => ({ value: DA(value), receivedAt, currency: 'DZD', method });

describe('auto-entrepreneur — register, no VAT, G12 from the register', () => {
  test('the tax file of an auto-entrepreneur: its own regime, no label Startup (the client, 2026-12-20)', async () => {
    const { ok } = await organisation('PUB-02');
    const f = await ok('GET', `/fiscalite?year=${y}`);
    assert.equal(f.codeReferentiel, 'F01AE');
    assert.equal(f.autoEntrepreneur, true);
    assert.equal(f.labelApplicable, false);
    const startup = await organisation('PUB-04');
    assert.equal((await startup.ok('GET', `/fiscalite?year=${y}`)).labelApplicable, true);
  });

  test('a sale under the IFU carries no VAT; a purchase keeps the VAT it was charged', async () => {
    const { call } = await organisation('PUB-02');
    const refused = await call('POST', '/documents', sale(`${y}-03-01`, 400000, 76000));
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'noVatUnderIfu');
    const bought = await call('POST', '/documents', purchase(`${y}-03-02`, 84000, 16000, 'F-1'));
    assert.equal(bought.status, 201, JSON.stringify(bought.body));
  });

  test('the register and the G12 on the case worked by hand', async () => {
    const { ok } = await organisation('PUB-02');
    // Invoiced the year before, collected this year: a receipt of the year, not its turnover.
    const s0 = (await ok('POST', '/documents', sale(`${y - 1}-12-20`, 200000))).document;
    await ok('POST', `/documents/${s0.id}/reglements`, pay(200000, `${y}-01-15`, 'especes'));
    const a = (await ok('POST', '/documents', sale(`${y}-03-01`, 400000))).document;
    await ok('POST', `/documents/${a.id}/reglements`, pay(250000, `${y}-03-20`));
    const b = (await ok('POST', '/documents', sale(`${y}-06-01`, 600000))).document;
    await ok('POST', `/documents/${b.id}/avoirs`, { issuedAt: `${y}-06-05`, amountExcl: DA(50000) });
    await ok('POST', `/documents/${b.id}/reglements`, pay(550000, `${y}-06-10`));
    const p = (await ok('POST', '/documents', purchase(`${y}-04-01`, 84000, 16000, 'F-2'))).document;
    await ok('POST', `/documents/${p.id}/reglements`, pay(100000, `${y}-04-05`, 'cheque'));

    const r = await ok('GET', `/registre?year=${y}`);
    // CA = 400 000 + 600 000 − 50 000; receipts = 200 000 + 250 000 + 550 000; expenses = the purchase paid TTC.
    assert.deepEqual(fig(r), { ca: DA(950000), encaisse: DA(1000000), depenses: DA(100000), solde: DA(900000) });
    assert.equal(r.chiffreAffaires.anneePrecedente, DA(200000));
    assert.deepEqual(r.recettes.map((l) => [l.date, l.montant, l.cumul]), [
      [`${y}-01-15`, DA(200000), DA(200000)],
      [`${y}-03-20`, DA(250000), DA(450000)],
      [`${y}-06-10`, DA(550000), DA(1000000)],
    ]);
    assert.equal(r.depenses[0].mode, 'cheque');
    // IFU auto-entrepreneur (2026-12-20, the client): the invoices collected less the refunds and credit notes — the
    // 100 000 of expenses are NOT deducted. The credit note of 50 000 came before any payment: no refund.
    // 1 000 000 × 0,5 % = 5 000, below the minimum of 10 000.
    assert.deepEqual(r.ifu.base, { encaisse: DA(1000000), remboursements: 0, net: DA(1000000) });
    assert.equal(r.ifu.avantMinimum, DA(5000));
    assert.equal(r.ifu.montant, DA(10000));
    assert.equal(r.seuil.plafond, DA(5000000));
    // The ceiling against the taxable turnover (collected, less refunds and credit notes): 1 000 000 / 5 000 000.
    assert.equal(r.seuil.base, DA(1000000));
    assert.equal(r.seuil.part, 0.2);
    assert.equal(r.seuil.depasse, false);
    assert.equal(r.casnos.forfait, DA(24000));

    const g12 = await ok('GET', `/fiscalite/liasse?year=${y}`);
    assert.equal(g12.modele, 'g12');
    assert.equal(g12.source, 'registre');
    assert.equal(g12.vide, false);
    assert.equal(g12.tableaux.chiffreAffaires.realise, DA(950000), 'the turnover is no longer 0');
    assert.equal(g12.tableaux.chiffreAffaires.anneePrecedente, DA(200000));
    assert.equal(g12.ifu.montant, DA(10000));

    const csv = await t.request('GET', `/fin/entreprise/registre?year=${y}&format=csv`, { user: undefined });
    assert.ok([401, 403].includes(csv.status), 'the register is not public');
  });

  test('above the minimum and above the ceiling', async () => {
    const { ok } = await organisation('PUB-02');
    await ok('POST', '/documents', sale(`${y}-02-01`, 3000000));
    const r = await ok('GET', `/registre?year=${y}`);
    // 3 000 000 × 0,5 % = 15 000, above the minimum.
    // Nothing collected yet: a net of 0, the minimum.
    assert.equal(r.totaux.recettes, 0, 'nothing collected yet');
    assert.equal(r.ifu.montant, DA(10000));
    const first = (await ok('GET', '/documents')).documents[0];
    await ok('POST', `/documents/${first.id}/reglements`, pay(3000000, `${y}-02-10`));
    // 3 000 000 collected: 15 000, above the minimum.
    assert.equal((await ok('GET', `/registre?year=${y}`)).ifu.montant, DA(15000));
    const big = (await ok('POST', '/documents', sale(`${y}-09-01`, 2200000))).document;
    // Invoiced but not collected: the ceiling is not crossed (the client, 2026-12-20: collected, not invoiced).
    const invoiced = await ok('GET', `/registre?year=${y}`);
    assert.equal(invoiced.chiffreAffaires.facture, DA(5200000));
    assert.equal(invoiced.seuil.depasse, false);
    await ok('POST', `/documents/${big.id}/reglements`, pay(2200000, `${y}-09-15`));
    assert.equal((await ok('GET', `/registre?year=${y}`)).seuil.depasse, true, '5 200 000 collected');
    // A credit note of 300 000 on the paid invoice leaves 300 000 to refund; the refund actually paid brings it back
    // under the ceiling (AE correctifs §3, 2026-12-20: « avoir seul sans remboursement : pas de flux fictif »).
    const credit = (await ok('POST', `/documents/${big.id}/avoirs`, { issuedAt: `${y}-10-01`, amountExcl: DA(300000) })).avoir;
    assert.equal((await ok('GET', `/registre?year=${y}`)).seuil.base, DA(5200000), 'not refunded yet');
    await ok('POST', `/documents/${credit.id}/reglements`, pay(300000, `${y}-10-05`));
    const back = await ok('GET', `/registre?year=${y}`);
    assert.equal(back.seuil.base, DA(4900000));
    assert.equal(back.seuil.depasse, false);
  });
});

describe('other organisations without accounts', () => {
  test('a liberal profession (BNC) declares its receipts less its expenses paid', async () => {
    const { ok } = await organisation('PUB-01');
    const s = (await ok('POST', '/documents', sale(`${y}-05-01`, 300000, 57000))).document;
    await ok('POST', `/documents/${s.id}/reglements`, pay(357000, `${y}-05-20`));
    const p = (await ok('POST', '/documents', purchase(`${y}-05-02`, 50000, 0, 'F-3'))).document;
    await ok('POST', `/documents/${p.id}/reglements`, pay(50000, `${y}-05-03`));
    const g13 = await ok('GET', `/fiscalite/liasse?year=${y}`);
    assert.equal(g13.modele, 'g13');
    assert.equal(g13.source, 'registre');
    // 2026-12-20 (the client): excluding tax — 357 000 collected = 300 000 + 57 000 of VAT owed to the State.
    assert.equal(g13.tableaux.recettes.total, DA(300000));
    assert.equal(g13.tableaux.depenses.total, DA(50000));
    assert.equal(g13.tableaux.resultat.beneficeNet, DA(250000));
    assert.deepEqual(g13.tableaux.tva, { collectee: DA(57000), deductible: 0, nette: DA(57000) });
    // The gross IRG of the profit by the annual scale: 250 000 is above 240 000 → 23 % × 10 000 = 2 300 DA.
    assert.equal(g13.tableaux.resultat.irgBrut, DA(2300));
  });

  test('an IFU micro-enterprise: no VAT on sales; the IFU at the rate of the nature of the activity', async () => {
    const { call, ok } = await organisation('PUB-05');
    assert.equal((await call('POST', '/documents', sale(`${y}-02-01`, 100000, 19000))).body.error.details.reason, 'noVatUnderIfu');
    const d = (await ok('POST', '/documents', sale(`${y}-02-01`, 100000))).document;
    await ok('POST', `/documents/${d.id}/reglements`, pay(100000, `${y}-02-05`));
    const r = await ok('GET', `/registre?year=${y}`);
    // The test account declared a service activity: a net of 100 000 × 12 % = 12 000, below the minimum of 30 000.
    assert.equal(r.ifu.bareme, 'general');
    assert.equal(r.ifu.taux, 0.12);
    assert.equal(r.ifu.avantMinimum, DA(12000));
    assert.equal(r.ifu.montant, DA(30000));
    assert.equal(r.seuil.plafond, DA(8000000));
  });
});

describe('the indicative IFU', () => {
  test('on the collected turnover less refunds and credit notes, rates by part, mixed activity, minimum', async () => {
    const { indicativeIfu } = await import('../../src/services/finRegister.service.js');
    const ifu = (encaisse, remboursements, receipts) => indicativeIfu({ publicKey: 'PUB-05' }, { encaisse: DA(encaisse), remboursements: DA(remboursements), receipts: Object.fromEntries(Object.entries(receipts).map(([k, v]) => [k, DA(v)])) });
    assert.equal(ifu(1000000, 0, { biens: 1000000 }).montant, DA(50000));
    assert.equal(ifu(1000000, 0, { services: 1000000 }).montant, DA(120000));
    assert.equal(ifu(1200000, 200000, { services: 1200000 }).montant, DA(120000), 'net 1 000 000 × 12 %');
    assert.equal(ifu(400000, 0, { biens: 400000 }).montant, DA(30000), 'minimum');
    assert.equal(ifu(300000, 500000, { biens: 300000 }).montant, DA(30000), 'a negative net is 0: the minimum');
    // Mixed (the guide's case): 2 000 000 of goods and 1 000 000 of services collected, nothing paid: 100 000 + 120 000.
    const mixed = ifu(3000000, 0, { biens: 2000000, services: 1000000 });
    assert.equal(mixed.montant, DA(220000));
    assert.deepEqual(mixed.ventilation.map((p) => [p.partie, p.base, p.montant]), [['biens', DA(2000000), DA(100000)], ['services', DA(1000000), DA(120000)]]);
    // With 600 000 refunded: a net of 2 400 000 shared 2/3 – 1/3 → 1 600 000 × 5 % + 800 000 × 12 % = 80 000 + 96 000.
    assert.equal(ifu(3000000, 600000, { biens: 2000000, services: 1000000 }).montant, DA(176000));
    const unknown = ifu(1000000, 0, { inconnue: 1000000 });
    assert.equal(unknown.montant, null);
    assert.equal(unknown.manque, 'nature');
    assert.equal(indicativeIfu({ publicKey: 'PUB-02' }, { encaisse: DA(4000000), remboursements: 0 }).montant, DA(20000));
  });

  test('a mixed IFU micro-enterprise: each sale says goods or services', async () => {
    const { call, ok } = await organisation('PUB-05');
    const g = (await ok('POST', '/documents', sale(`${y}-03-01`, 2000000, 0, { ifuNature: 'biens' }))).document;
    const sv = (await ok('POST', '/documents', sale(`${y}-03-02`, 1000000))).document;
    await ok('POST', `/documents/${g.id}/reglements`, pay(2000000, `${y}-03-10`));
    await ok('POST', `/documents/${sv.id}/reglements`, pay(1000000, `${y}-03-11`));
    const r = await ok('GET', `/registre?year=${y}`);
    assert.deepEqual(r.ifu.encaissementsParPartie, { biens: DA(2000000), services: DA(1000000), inconnue: 0 }, 'the second sale takes the activity of the profile (services)');
    assert.equal(r.ifu.montant, DA(220000));
    const g12 = await ok('GET', `/fiscalite/liasse?year=${y}`);
    assert.equal(g12.ifu.montant, DA(220000));
    assert.equal((await call('POST', '/documents', { kind: 'purchase', number: 'X-1', label: 'Achat', issuedAt: `${y}-03-01`, amountExcl: DA(10), taxAmount: 0, currency: 'DZD', ifuNature: 'biens' })).body.error.details.reason, 'ifuNatureForSales');
  });
});
