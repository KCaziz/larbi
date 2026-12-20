import '../helpers/setup-env.js';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { neutralise } from '../../src/utils/csvSafe.js';

// 2026-12-20 — three defects found by the tests run on the live site with « test recette » accounts.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const y = new Date().getUTCFullYear() - 1;
const DA = (n) => n * 100;
const sale = (issuedAt, amount, extra = {}) => ({ kind: 'sale', label: 'Prestation', issuedAt, amountExcl: DA(amount), taxAmount: 0, currency: 'DZD', ...extra });

async function organisation(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Recette', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': created.body.entreprise.id, 'Idempotency-Key': `rec-${n++}` }, json });
  return { call };
}

test('an invoice is dated by its day in Algiers: 1 January 00:30 belongs to the new year', async () => {
  const { call } = await organisation('PUB-02');
  assert.equal((await call('POST', '/documents', sale(`${y}-12-31T23:30:00+01:00`, 100000))).status, 201);
  const late = await call('POST', '/documents', sale(`${y + 1}-01-01T00:30:00+01:00`, 200000));
  assert.equal(late.status, 201);
  assert.equal(late.body.document.issuedAt, `${y + 1}-01-01T00:00:00.000Z`);
  assert.equal(late.body.document.number, `FAC-${y + 1}-0001`, 'numbered in the new year');
  assert.equal((await call('GET', `/registre?year=${y}`)).body.chiffreAffaires.facture, DA(100000));
  assert.equal((await call('GET', `/registre?year=${y + 1}`)).body.chiffreAffaires.facture, DA(200000));
  // A plain day is unchanged.
  const plain = await call('POST', '/documents', sale(`${y}-06-15`, 1000));
  assert.equal(plain.body.document.issuedAt, `${y}-06-15T00:00:00.000Z`);
});

test('a label starting with « = » never becomes a spreadsheet formula in the CSV exports', async () => {
  assert.equal(neutralise('=HYPERLINK("x")'), `'=HYPERLINK("x")`);
  assert.equal(neutralise('+1'), `'+1`);
  assert.equal(neutralise('@SUM(A1)'), `'@SUM(A1)`);
  assert.equal(neutralise('-A1'), `'-A1`);
  assert.equal(neutralise('-1200.00'), '-1200.00', 'an amount is left as it is');
  assert.equal(neutralise('-1 200,00'), '-1 200,00');
  assert.equal(neutralise('Prestation'), 'Prestation');
  const { call } = await organisation('PUB-02');
  const d = (await call('POST', '/documents', sale(`${y}-06-01`, 1000, { label: '=HYPERLINK("http://exemple.invalid","clic")' }))).body.document;
  await call('POST', `/documents/${d.id}/reglements`, { value: DA(1000), receivedAt: `${y}-06-02`, currency: 'DZD', method: 'virement' });
  const csv = (await call('GET', `/registre?year=${y}&format=csv`)).text;
  const row = csv.split(/\r?\n/).find((l) => l.includes('HYPERLINK'));
  assert.ok(row && !/;"?=HYPERLINK/.test(row), row);
  assert.ok(row.includes(`"'=HYPERLINK`), row);
});

test('eight invoices issued at the same moment are all numbered, without a duplicate or a gap', async () => {
  const { call } = await organisation('PUB-06');
  const many = await Promise.all(Array.from({ length: 8 }, (_, i) => call('POST', '/documents', sale(`${y}-04-10`, 1000 + i))));
  assert.deepEqual(many.map((r) => r.status), Array(8).fill(201), JSON.stringify(many.map((r) => r.body?.error)));
  const numbers = many.map((r) => r.body.document.number).sort();
  assert.deepEqual(numbers, Array.from({ length: 8 }, (_, i) => `FAC-${y}-${String(i + 1).padStart(4, '0')}`));
});

test('the ceiling of a document: 100 milliards DA, above it the amount is refused with its reason', async () => {
  const { call } = await organisation('PUB-06');
  assert.equal((await call('POST', '/documents', sale(`${y}-05-01`, 100_000_000_000))).status, 201, 'at the ceiling');
  const over = await call('POST', '/documents', sale(`${y}-05-01`, 100_000_000_000, { taxAmount: 100 }));
  assert.equal(over.status, 422);
  assert.equal(over.body.error.details.reason, 'amountTooLarge');
  const big = await call('POST', '/documents', { kind: 'sale', label: 'Lignes', issuedAt: `${y}-05-01`, currency: 'DZD', lines: [{ label: 'x', quantity: 1000, unitPrice: DA(200_000_000) }] });
  assert.equal(big.body.error?.details?.reason, 'amountTooLarge', 'the lines summed');
});

test('BNC: a receipt with VAT is split — the profit excludes the VAT collected and the VAT deductible', async () => {
  const { call } = await organisation('PUB-01');
  const s = (await call('POST', '/documents', { kind: 'sale', label: 'Honoraires', issuedAt: `${y}-02-01`, amountExcl: DA(500000), taxAmount: DA(95000), currency: 'DZD' })).body.document;
  await call('POST', `/documents/${s.id}/reglements`, { value: DA(297500), receivedAt: `${y}-02-20`, currency: 'DZD', method: 'virement' });
  const p = (await call('POST', '/documents', { kind: 'purchase', number: 'L-1', label: 'Matériel', issuedAt: `${y}-03-01`, amountExcl: DA(100000), taxAmount: DA(19000), currency: 'DZD' })).body.document;
  await call('POST', `/documents/${p.id}/reglements`, { value: DA(119000), receivedAt: `${y}-03-05`, currency: 'DZD', method: 'virement' });
  const r = (await call('GET', `/registre?year=${y}`)).body;
  // Half of the invoice collected: 250 000 + 47 500 of VAT; the purchase paid: 100 000 + 19 000.
  assert.deepEqual(r.horsTaxe, { recettes: DA(250000), depenses: DA(100000), solde: DA(150000) });
  assert.deepEqual(r.tva, { collectee: DA(47500), deductible: DA(19000), nette: DA(28500) });
  assert.deepEqual([r.recettes[0].ht, r.recettes[0].tva], [DA(250000), DA(47500)]);
  const g13 = (await call('GET', `/fiscalite/liasse?year=${y}`)).body;
  assert.deepEqual([g13.tableaux.recettes.total, g13.tableaux.depenses.total, g13.tableaux.resultat.beneficeNet], [DA(250000), DA(100000), DA(150000)]);
  const csv = (await call('GET', `/registre?year=${y}&format=csv`)).text;
  assert.ok(csv.includes('tva_collectee;;;;;;;475.00') || csv.includes('tva_collectee;;;;;;;47500.00'), csv.slice(-300));
});

test('IFU: the turnover excludes the VAT, and the register shows no VAT apart', async () => {
  const { call } = await organisation('PUB-02');
  await call('POST', '/documents', sale(`${y}-05-01`, 3000000));
  const r = (await call('GET', `/registre?year=${y}`)).body;
  assert.equal(r.chiffreAffaires.facture, DA(3000000));
  assert.equal(r.tva, null);
  assert.equal(r.horsTaxe, null);
});

test('the register flags the sale invoices not or partly collected at the end of the year (not in the IFU base)', async () => {
  const { call } = await organisation('PUB-02');
  const pay = (id, v, d) => call('POST', `/documents/${id}/reglements`, { value: DA(v), receivedAt: d, currency: 'DZD', method: 'virement' });
  const paid = (await call('POST', '/documents', sale(`${y}-02-01`, 100000))).body.document;
  const partial = (await call('POST', '/documents', sale(`${y}-03-01`, 200000))).body.document;
  const unpaid = (await call('POST', '/documents', sale(`${y}-11-15`, 50000))).body.document;
  const lateCollected = (await call('POST', '/documents', sale(`${y}-12-20`, 30000))).body.document;
  await pay(paid.id, 100000, `${y}-02-05`);
  await pay(partial.id, 120000, `${y}-03-10`);
  await pay(lateCollected.id, 30000, `${y + 1}-01-10`);
  const r = (await call('GET', `/registre?year=${y}`)).body;
  assert.deepEqual(r.nonEncaissees.lignes.map((l) => [l.piece, l.etat, l.encaisse, l.reste]), [
    [partial.number, 'partielle', DA(120000), DA(80000)],
    [unpaid.number, 'impayee', 0, DA(50000)],
    [lateCollected.number, 'impayee', 0, DA(30000)],
  ], 'collected in January: still due at 31 December');
  assert.deepEqual([r.nonEncaissees.nombre, r.nonEncaissees.impayees, r.nonEncaissees.partielles, r.nonEncaissees.reste], [3, 2, 1, DA(160000)]);
  assert.deepEqual(r.ifu.base, { encaisse: DA(220000), remboursements: 0, net: DA(220000) });
  const g12 = (await call('GET', `/fiscalite/liasse?year=${y}`)).body;
  assert.equal(g12.nonEncaissees.nombre, 3);
  assert.equal((await call('GET', `/registre?year=${y + 1}`)).body.nonEncaissees.nombre, 2, 'the next year: the January payment settled one');
});

test('credit notes and refunds come off the turnover and the receipts (the IFU base)', async () => {
  const { call } = await organisation('PUB-02');
  const pay = (id, v, d) => call('POST', `/documents/${id}/reglements`, { value: DA(v), receivedAt: d, currency: 'DZD', method: 'virement' });
  // Paid in full, then a credit note of 40 000: 40 000 to give back — a refund, a negative receipt.
  const a = (await call('POST', '/documents', sale(`${y}-02-01`, 100000))).body.document;
  await pay(a.id, 100000, `${y}-02-05`);
  const creditA = await call('POST', `/documents/${a.id}/avoirs`, { issuedAt: `${y}-03-01`, amountExcl: DA(40000) });
  assert.equal(creditA.status, 201);
  // Half paid (50 000 of 100 000), then a credit note of 70 000: 50 000 was still due, so 20 000 to give back.
  const b = (await call('POST', '/documents', sale(`${y}-04-01`, 100000))).body.document;
  await pay(b.id, 50000, `${y}-04-05`);
  const creditB = (await call('POST', `/documents/${b.id}/avoirs`, { issuedAt: `${y}-05-01`, amountExcl: DA(70000) })).body.avoir;
  // AE correctifs §3 (2026-12-20): only the refund actually paid comes off the receipts — a credit note alone moves no money.
  const before = (await call('GET', `/registre?year=${y}`)).body;
  assert.equal(before.recettes.filter((l) => l.nature === 'remboursement').length, 0, 'nothing refunded yet');
  await pay(creditA.body.avoir.id, 40000, `${y}-03-05`);
  await pay(creditB.id, 20000, `${y}-05-05`);
  // Unpaid, credit note of 10 000: no money moves, the invoice is due for 90 000.
  const c = (await call('POST', '/documents', sale(`${y}-06-01`, 100000))).body.document;
  await call('POST', `/documents/${c.id}/avoirs`, { issuedAt: `${y}-06-02`, amountExcl: DA(10000) });
  const r = (await call('GET', `/registre?year=${y}`)).body;
  assert.equal(r.chiffreAffaires.facture, DA(300000 - 40000 - 70000 - 10000), 'every credit note off the turnover');
  assert.deepEqual(r.recettes.filter((l) => l.nature === 'remboursement').map((l) => l.montant), [-DA(40000), -DA(20000)]);
  assert.equal(r.totaux.recettes, DA(100000 + 50000 - 40000 - 20000));
  assert.deepEqual(r.ifu.base, { encaisse: DA(150000), remboursements: DA(60000), net: DA(90000) });
  assert.deepEqual(r.caImposable, r.ifu.base, 'the taxable turnover, apart from the register');
  assert.deepEqual(r.nonEncaissees.lignes.map((l) => [l.piece, l.reste]), [[c.number, DA(90000)]]);
});
