import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 2026-12-20 — the client's remarks on the auto-entrepreneur: the turnover is the money collected excluding tax, less the
// refunds and credit notes; a partly paid invoice keeps its share due; an unpaid supplier is listed; the owner's own money
// moves the cash, never the turnover; no double. Every figure below is worked by hand.

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

const y = new Date().getUTCFullYear();
const DA = (n) => n * 100;

async function organisation(publicKey = 'PUB-02') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'AE flux', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, 'Idempotency-Key': `flux-${n++}` }, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, as, call, ok };
}
const sale = (issuedAt, amount, extra = {}) => ({ kind: 'sale', label: 'Prestation', issuedAt, amountExcl: DA(amount), taxAmount: 0, currency: 'DZD', ...extra });
const pay = (value, receivedAt) => ({ value: DA(value), receivedAt, currency: 'DZD', method: 'virement' });

describe('auto-entrepreneur — flows of cash and turnover', () => {
  test('partial payment, refund on a credit note, unpaid supplier, owner money: one mechanism, no double', async () => {
    const { ok, call } = await organisation();
    // A: 400 000 invoiced, 100 000 collected at creation → 25 % paid, 75 % due.
    const a = (await ok('POST', '/documents', sale(`${y}-01-10`, 400000, { reglement: { method: 'especes', receivedAt: `${y}-01-10`, value: DA(100000) } }))).document;
    // B: 300 000 invoiced and paid, then a credit note of 100 000 → 100 000 to refund, then refunded.
    const b = (await ok('POST', '/documents', sale(`${y}-01-12`, 300000))).document;
    await ok('POST', `/documents/${b.id}/reglements`, pay(300000, `${y}-01-15`));
    const credit = (await ok('POST', `/documents/${b.id}/avoirs`, { issuedAt: `${y}-01-20`, amountExcl: DA(100000) })).avoir;
    const tooMuch = await call('POST', `/documents/${credit.id}/reglements`, pay(150000, `${y}-01-25`));
    assert.equal(tooMuch.status, 422);
    assert.equal(tooMuch.body.error.details.reason, 'refundTooLarge');
    await ok('POST', `/documents/${credit.id}/reglements`, pay(100000, `${y}-01-25`));
    // A supplier invoice of 50 000 TTC, unpaid.
    await ok('POST', '/documents', { kind: 'purchase', number: 'F-9', label: 'Fournitures', issuedAt: `${y}-01-18`, amountExcl: DA(42000), taxAmount: DA(8000), currency: 'DZD' });
    // The owner: opening cash 20 000, puts in 30 000, takes out 10 000.
    await ok('POST', '/mouvements-titulaire', { kind: 'solde_initial', value: DA(20000), currency: 'DZD', movedAt: `${y}-01-01` });
    const twice = await call('POST', '/mouvements-titulaire', { kind: 'solde_initial', value: DA(1), currency: 'DZD', movedAt: `${y}-01-02` });
    assert.equal(twice.status, 409);
    await ok('POST', '/mouvements-titulaire', { kind: 'apport', value: DA(30000), currency: 'DZD', movedAt: `${y}-01-05` });
    await ok('POST', '/mouvements-titulaire', { kind: 'retrait', value: DA(10000), currency: 'DZD', movedAt: `${y}-01-30` });
    const huge = await call('POST', '/mouvements-titulaire', { kind: 'retrait', value: DA(10_000_000), currency: 'DZD', movedAt: `${y}-01-31` });
    assert.equal(huge.status, 422);
    assert.equal(huge.body.error.details.reason, 'withdrawalTooLarge');

    const r = await ok('GET', `/registre?year=${y}`);
    // Taxable turnover: collected 100 000 + 300 000 = 400 000, less the refund 100 000 = 300 000. The supplier and the
    // owner's money do not count.
    assert.deepEqual({ encaisse: r.caImposable.encaisse, remboursements: r.caImposable.remboursements, net: r.caImposable.net }, { encaisse: DA(400000), remboursements: DA(100000), net: DA(300000) });
    // One refund line only (no double), marked as refunded.
    const refunds = r.recettes.filter((l) => l.nature !== 'facture');
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].rembourse?.montant, DA(100000));
    // Sales: A partly paid, 75 % due; B paid. Purchase: unpaid, 100 % due.
    const rowA = r.factures.ventes.find((f) => f.documentId === a.id);
    assert.equal(rowA.etat, 'partielle');
    assert.equal(rowA.reste, DA(300000));
    assert.equal(rowA.pourcentageDu, 75);
    assert.equal(r.factures.ventes.find((f) => f.documentId === b.id).etat, 'payee');
    assert.equal(r.factures.achats.length, 1);
    assert.equal(r.factures.achats[0].etat === 'impayee' || r.factures.achats[0].etat === 'echue', true);
    assert.equal(r.factures.achats[0].reste, DA(50000));

    // Real cash: 20 000 + 30 000 − 10 000 + collected 400 000 − refunded 100 000 = 340 000.
    const m = await ok('GET', `/mouvements-titulaire?year=${y}`);
    assert.equal(m.mouvements.length, 3);
    assert.equal(m.tresorerie.encaissements, DA(400000));
    assert.equal(m.tresorerie.decaissements, DA(100000));
    assert.equal(m.tresorerie.fin, DA(340000));
  });

  test('the rest of an invoice collected in one payment; more than due is refused', async () => {
    const { ok, call } = await organisation();
    const over = await call('POST', '/documents', sale(`${y}-02-01`, 100000, { reglement: { method: 'especes', receivedAt: `${y}-02-01`, value: DA(150000) } }));
    assert.equal(over.status, 422);
    const doc = (await ok('POST', '/documents', sale(`${y}-02-01`, 100000, { reglement: { method: 'especes', receivedAt: `${y}-02-01`, value: DA(40000) } }))).document;
    await ok('POST', `/documents/${doc.id}/reglements`, pay(60000, `${y}-02-10`));
    const r = await ok('GET', `/registre?year=${y}`);
    assert.equal(r.factures.ventes.find((f) => f.documentId === doc.id).etat, 'payee');
  });

  test('an auto-entrepreneur has no internal accountant; the professional account is kept on the file', async () => {
    const { owner, as, ok } = await organisation();
    const other = await t.adult();
    const refused = await t.request('POST', '/fin/entreprise/membres', { user: owner, headers: { ...as, 'Idempotency-Key': 'role-1' }, json: { email: other.email, role: 'accountant_internal' } });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'roleNotForPublic');
    const saved = await ok('PUT', '/compte-pro', { proAccountBank: 'CCP', proAccountRef: '0012345 67' });
    assert.deepEqual(saved, { proAccountBank: 'CCP', proAccountRef: '0012345 67' });
  });
});
