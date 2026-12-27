import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { publicAfter } from '../../src/services/finTransition.service.js';

// FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs_Regles_et_Recette (2026-12-20), section 5 « cas complet de recette
// chiffrée », replayed through the API (tests T03 to T09 of section 8). Every expected figure is the client's own.

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

const y = new Date().getUTCFullYear() - 1; // a past year: every due date is behind us
const DA = (n) => n * 100;

async function organisation() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'AE recette section 5', currency: 'DZD', publicKey: 'PUB-02' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, 'Idempotency-Key': `s5-${n++}` }, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { ok, call, owner, as };
}
const sale = (number, issuedAt, amount, dueAt) => ({ kind: 'sale', number, label: `Vente ${number}`, issuedAt, dueAt, amountExcl: DA(amount), taxAmount: 0, currency: 'DZD' });
const purchase = (number, issuedAt, excl, tax, extra = {}) => ({ kind: 'purchase', number, label: `Achat ${number}`, issuedAt, dueAt: issuedAt, amountExcl: DA(excl), taxAmount: DA(tax), currency: 'DZD', ...extra });
const pay = (value, receivedAt) => ({ value: DA(value), receivedAt, currency: 'DZD', method: 'virement' });
const move = (kind, value, movedAt, method = 'bank') => ({ kind, value: DA(value), currency: 'DZD', movedAt, method });

describe('auto-entrepreneur — the client’s full worked case (section 5)', () => {
  test('T03–T09: CA net 92 000, purchases 42 000, margin 50 000, receivables 158 000, payables 49 500, cash 154 000', async () => {
    const { ok } = await organisation();
    const reg = () => ok('GET', `/registre?year=${y}`);
    await ok('POST', '/mouvements-titulaire', move('solde_initial', 100000, `${y}-01-01`));

    // T03: V1 issued → nothing collected, cash unchanged; 72 000 collected → 48 000 due, 60 % paid.
    const v1 = (await ok('POST', '/documents', sale('V1', `${y}-01-10`, 120000, `${y}-02-10`))).document;
    let r = await reg();
    assert.equal(r.gestion.caEncaisseNet, 0);
    assert.equal(r.gestion.tresorerie.fin.total, DA(100000));
    await ok('POST', `/documents/${v1.id}/reglements`, pay(72000, `${y}-01-20`));
    r = await reg();
    assert.equal(r.gestion.caEncaisseNet, DA(72000));
    const rowV1 = r.factures.ventes.find((f) => f.documentId === v1.id);
    assert.equal(rowV1.reste, DA(48000));
    assert.equal(rowV1.pourcentageDu, 40);

    // T04: V2 unpaid, V4 unpaid with a credit note of 10 000 → due 30 000, the collected turnover untouched; overdue.
    const v2 = (await ok('POST', '/documents', sale('V2', `${y}-02-01`, 80000, `${y}-03-01`))).document;
    const v4 = (await ok('POST', '/documents', sale('V4', `${y}-02-15`, 40000, `${y}-03-15`))).document;
    await ok('POST', `/documents/${v4.id}/avoirs`, { issuedAt: `${y}-02-20`, amountExcl: DA(10000) });
    r = await reg();
    assert.equal(r.factures.ventes.find((f) => f.documentId === v4.id).reste, DA(30000));
    assert.equal(r.factures.ventes.find((f) => f.documentId === v2.id).etat, 'echue');
    assert.equal(r.gestion.caEncaisseNet, DA(72000));

    // T05: V3 collected 30 000, credit note 10 000 → 10 000 to refund, the turnover still 30 000 until the refund is paid;
    // refunded → V3 counts 20 000, deducted once.
    const v3 = (await ok('POST', '/documents', sale('V3', `${y}-03-01`, 30000, `${y}-03-31`))).document;
    await ok('POST', `/documents/${v3.id}/reglements`, pay(30000, `${y}-03-05`));
    const credit = (await ok('POST', `/documents/${v3.id}/avoirs`, { issuedAt: `${y}-03-10`, amountExcl: DA(10000) })).avoir;
    r = await reg();
    assert.equal(r.gestion.caEncaisseNet, DA(102000));
    const rowV3 = r.factures.ventes.find((f) => f.documentId === v3.id);
    assert.deepEqual([rowV3.etat, rowV3.avoirId, rowV3.reste], ['a_rembourser', credit.id, -DA(10000)], 'the credit note to refund on');
    assert.equal(r.gestion.aRembourser.clients, DA(10000));
    await ok('POST', `/documents/${credit.id}/reglements`, pay(10000, `${y}-03-12`));
    r = await reg();
    assert.equal(r.gestion.caEncaisseNet, DA(92000));
    assert.equal(r.recettes.filter((l) => l.nature === 'remboursement').length, 1);

    // T06: A1 59 500 TTC paid 30 000 → due 29 500, expense 30 000, no VAT credit; A2 unpaid → no cash out; A3 cash.
    const a1 = (await ok('POST', '/documents', purchase('A1', `${y}-01-15`, 50000, 9500))).document;
    await ok('POST', `/documents/${a1.id}/reglements`, pay(30000, `${y}-01-25`));
    await ok('POST', '/documents', purchase('A2', `${y}-02-05`, 20000, 0));
    await ok('POST', '/documents', purchase('A3', `${y}-02-10`, 12000, 0, { reglement: { method: 'virement', receivedAt: `${y}-02-10`, value: DA(12000) } }));
    r = await reg();
    assert.equal(r.factures.achats.find((f) => f.documentId === a1.id).reste, DA(29500));
    assert.equal(r.tva, null);

    // T07: the owner's money, the loan and the taxes move the cash, never the turnover; the transfer nets to zero.
    await ok('POST', '/mouvements-titulaire', move('apport', 25000, `${y}-04-01`));
    await ok('POST', '/mouvements-titulaire', move('emprunt', 40000, `${y}-04-02`));
    await ok('POST', '/mouvements-titulaire', move('retrait', 15000, `${y}-04-10`));
    await ok('POST', '/mouvements-titulaire', move('remb_emprunt', 10000, `${y}-06-01`));
    await ok('POST', '/mouvements-titulaire', move('interets', 2000, `${y}-06-01`));
    await ok('POST', '/mouvements-titulaire', move('impot', 10000, `${y}-06-30`));
    await ok('POST', '/mouvements-titulaire', move('cotisation', 24000, `${y}-06-30`));
    r = await reg();
    const before = r.gestion.tresorerie.fin.total;
    await ok('POST', '/mouvements-titulaire', move('vers_caisse', 20000, `${y}-07-01`));
    r = await reg();
    assert.equal(r.gestion.tresorerie.fin.total, before);

    // T08: the whole case.
    const g = r.gestion;
    assert.equal(g.caFactureNet, DA(250000));
    assert.equal(g.caEncaisseNet, DA(92000));
    assert.equal(g.depensesNettes, DA(42000));
    assert.deepEqual(g.marge, { montant: DA(50000), taux: 54.35 });
    assert.equal(g.creances.reste, DA(158000));
    assert.equal(g.dettes.reste, DA(49500));
    assert.equal(g.aRembourser.clients, 0);
    assert.deepEqual(g.tresorerie.ouverture, { total: DA(100000), banque: DA(100000), caisse: 0 });
    assert.equal(g.tresorerie.entrees, DA(167000));
    assert.equal(g.tresorerie.sorties, DA(113000));
    assert.equal(g.tresorerie.variation, DA(54000));
    assert.deepEqual(g.tresorerie.fin, { total: DA(154000), banque: DA(134000), caisse: DA(20000) });
    assert.equal(g.excedent, DA(14000));
    assert.equal(r.caImposable.net, DA(92000));

    // The figures of a chosen period (January): collected 72 000 (V1), paid 30 000 (A1), cash 142 000 at the 31st.
    const jan = await ok('GET', `/registre?year=${y}&from=${y}-01-01&to=${y}-01-31`);
    assert.deepEqual(jan.gestion.periode, { debut: `${y}-01-01`, fin: `${y}-01-31` });
    assert.deepEqual([jan.gestion.caEncaisseNet, jan.gestion.depensesNettes, jan.gestion.marge.montant, jan.gestion.tresorerie.fin.total], [DA(72000), DA(30000), DA(42000), DA(142000)]);
    assert.equal(jan.ifu.montant, DA(10000), 'the IFU stays the year’s');

    // T09: IFU max(92 000 × 0,5 % ; 10 000) = 10 000.
    assert.equal(r.ifu.montant, DA(10000));

    // T08 (« aucun écart entre accueil, registre, rapport et passeport »): the passport carries the same figures.
    const passport = await ok('POST', '/passeports', { from: `${y}-01-01`, to: `${y}-12-31`, items: ['activity', 'receivables', 'books'] });
    const pr = (passport.passeport ?? passport).content.registre;
    assert.deepEqual(
      [pr.caImposable, pr.marge, pr.tauxMarge, pr.creances, pr.dettes, pr.tresorerie, pr.fluxNets, pr.excedent],
      [DA(92000), DA(50000), 54.35, DA(158000), DA(49500), DA(154000), DA(54000), DA(14000)],
    );
  });

  test('a receivable of a past year stays in the balances, at the end of each year', async () => {
    const { ok } = await organisation();
    const old = (await ok('POST', '/documents', sale('V0', `${y - 1}-11-10`, 60000, `${y - 1}-12-10`))).document;
    await ok('POST', `/documents/${old.id}/reglements`, pay(20000, `${y - 1}-12-01`));
    const r = await ok('GET', `/registre?year=${y}`);
    assert.equal(r.factures.ventes.length, 0, 'not an invoice of the year');
    assert.deepEqual(r.gestion.creances, { reste: DA(40000), echues: DA(40000) }, 'still due at the end of the year, overdue');
    await ok('POST', `/documents/${old.id}/reglements`, pay(40000, `${y}-02-01`));
    assert.equal((await ok('GET', `/registre?year=${y}`)).gestion.creances.reste, 0);
    assert.equal((await ok('GET', `/registre?year=${y - 1}`)).gestion.creances.reste, DA(40000), 'at the end of the past year');
  });

  test('one payment shared between invoices; a bank reference recorded once only', async () => {
    const { ok, call } = await organisation();
    const a = (await ok('POST', '/documents', sale('G1', `${y}-05-01`, 50000, `${y}-06-01`))).document;
    const b = (await ok('POST', '/documents', sale('G2', `${y}-05-02`, 30000, `${y}-06-02`))).document;
    const body = (allocations, value, reference) => ({ value: DA(value), currency: 'DZD', receivedAt: `${y}-05-20`, method: 'virement', ...(reference ? { reference } : {}), allocations });
    // The shares never exceed the payment (R63-05: what is left of it is an advance), and none exceeds what its invoice owes.
    assert.equal((await call('POST', '/reglements-groupes', body([{ documentId: a.id, value: DA(50000) }, { documentId: b.id, value: DA(10000) }], 50000))).status, 400);
    const over = await call('POST', '/reglements-groupes', body([{ documentId: a.id, value: DA(60000) }], 60000));
    assert.equal(over.status, 422);
    assert.equal(over.body.error.details.reason, 'overpayment');
    const done = await ok('POST', '/reglements-groupes', body([{ documentId: a.id, value: DA(50000) }, { documentId: b.id, value: DA(10000) }], 60000, 'VIR-2026-0042'));
    assert.equal(done.reglements.length, 2);
    let r = await ok('GET', `/registre?year=${y}`);
    assert.equal(r.gestion.caEncaisseNet, DA(60000));
    assert.equal(r.factures.ventes.find((f) => f.documentId === b.id).reste, DA(20000));
    // The same bank reference again (a statement imported after the manual entry): refused, no second flow.
    const twice = await call('POST', `/documents/${b.id}/reglements`, { value: DA(20000), receivedAt: `${y}-05-21`, currency: 'DZD', method: 'virement', reference: 'VIR-2026-0042' });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.details.reason, 'duplicatePayment');
    r = await ok('GET', `/registre?year=${y}`);
    assert.equal(r.gestion.caEncaisseNet, DA(60000));
  });

  test('T11: the year closed by its owner, nothing recorded in it, a correction in an open period, reopened with a reason', async () => {
    const { ok, call } = await organisation();
    const v = (await ok('POST', '/documents', sale('C1', `${y}-03-01`, 40000, `${y}-04-01`))).document;
    await ok('POST', `/documents/${v.id}/reglements`, pay(40000, `${y}-03-10`));
    assert.equal((await call('POST', `/registre/${y}/cloturer`, {})).body.error.details.reason, 'confirmationRequired');
    const future = await call('POST', `/registre/${y + 1}/cloturer`, { confirm: true });
    assert.equal(future.body.error.details.reason, 'yearNotOver');
    const closed = await ok('POST', `/registre/${y}/cloturer`, { confirm: true });
    assert.equal(closed.fermee, true);
    assert.equal((await ok('GET', `/registre?year=${y}`)).cloture.fermee, true);
    // Nothing dated in the closed year: no invoice, payment, credit note nor owner move.
    for (const [path, json] of [
      ['/documents', sale('C2', `${y}-06-01`, 1000, `${y}-07-01`)],
      [`/documents/${v.id}/avoirs`, { issuedAt: `${y}-12-01`, amountExcl: DA(5000) }],
      ['/mouvements-titulaire', move('apport', 1000, `${y}-08-01`)],
    ]) {
      const res = await call('POST', path, json);
      assert.equal(res.status, 409, path);
      assert.equal(res.body.error.details.reason, 'periodClosed');
    }
    // The correction is a new event in an open period: a credit note dated next year, the closed figures untouched.
    await ok('POST', `/documents/${v.id}/avoirs`, { issuedAt: `${y + 1}-01-05`, amountExcl: DA(5000) });
    assert.equal((await ok('GET', `/registre?year=${y}`)).gestion.caEncaisseNet, DA(40000));
    // Reopened with a reason only.
    assert.equal((await call('POST', `/registre/${y}/rouvrir`, {})).body.error.details.reason, 'reasonRequired');
    const reopened = await ok('POST', `/registre/${y}/rouvrir`, { reason: 'Facture oubliée' });
    assert.deepEqual([reopened.fermee, reopened.derniereReouverture.motif], [false, 'Facture oubliée']);
    await ok('POST', '/mouvements-titulaire', move('apport', 1000, `${y}-08-01`));
  });

  test('TST-00078: three successive years closed one after the other; each keeps its own figures and the next year starts clean', async () => {
    const { ok, call } = await organisation();
    const years = [y - 2, y - 1, y];
    const amounts = [DA(30000), DA(50000), DA(70000)];
    for (const [i, year] of years.entries()) {
      const v = (await ok('POST', '/documents', sale(`C${i}`, `${year}-03-01`, amounts[i] / 100, `${year}-04-01`))).document;
      await ok('POST', `/documents/${v.id}/reglements`, pay(amounts[i] / 100, `${year}-03-10`));
    }
    for (const [i, year] of years.entries()) {
      assert.equal((await ok('POST', `/registre/${year}/cloturer`, { confirm: true })).fermee, true, `the year ${year} closes`);
      // Each closed year reads its own turnover; the following ones are not yet closed.
      assert.equal((await ok('GET', `/registre?year=${year}`)).gestion.caEncaisseNet, amounts[i]);
      assert.equal((await ok('GET', `/registre?year=${year}`)).cloture.fermee, true);
      if (i < years.length - 1) assert.equal((await ok('GET', `/registre?year=${years[i + 1]}`)).cloture.fermee, false);
    }
    // All three stay closed and untouched: nothing is recorded in any of them.
    for (const year of years) {
      const refused = await call('POST', '/documents', sale('Cx', `${year}-09-01`, 1000, `${year}-10-01`));
      assert.equal(refused.body.error.details.reason, 'periodClosed', String(year));
    }
  });

  test('T12: the same organisation evolves to a SARL from a date of this month; the AE history stays as it was', async () => {
    const { ok, call, owner, as } = await organisation();
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    // Last year as an AE: one invoice collected 100 000, one still due 30 000.
    const paid = (await ok('POST', '/documents', sale('E1', `${y}-03-01`, 100000, `${y}-04-01`))).document;
    await ok('POST', `/documents/${paid.id}/reglements`, pay(100000, `${y}-03-10`));
    const due = (await ok('POST', '/documents', sale('E2', `${y}-11-01`, 30000, `${y}-12-01`))).document;
    const before = await ok('GET', `/registre?year=${y}`);
    // The decision: confirmed, with a reason, to an allowed structure, from a date of this month.
    const evolution = (json) => call('POST', '/transition/evolution', { target: 'sarl', effectiveAt: monthStart, reason: 'Plafond dépassé', confirm: true, ...json });
    assert.equal((await evolution({ target: 'auto_entrepreneur' })).body.error.details.reason, 'targetNotAllowed');
    assert.equal((await evolution({ effectiveAt: `${y}-06-01` })).body.error.details.reason, 'effectiveDateOutOfRange', 'never backdated');
    const done = await evolution({});
    assert.equal(done.status, 201, JSON.stringify(done.body));
    assert.ok(done.body.moisClotures >= 12, 'the AE months closed');
    const org = (await t.request('GET', '/fin/entreprise', { user: owner, headers: as })).body.statuts;
    assert.deepEqual([org.length, org[0].fromPublic, org[0].toPublic, org[0].toStatus, org[0].reason], [1, 'PUB-02', 'PUB-05', 'sarl', 'Plafond dépassé'], 'a TPE: the micro-entreprise space');
    // Its size decides the space (loi 17-02): 10 people or more, or more than 40 M DA → a PME.
    assert.deepEqual([publicAfter(null), publicAfter({ headcount: 9, annualRevenue: 4_000_000_000 }), publicAfter({ headcount: 10 }), publicAfter({ annualRevenue: 4_000_000_001 })], ['PUB-05', 'PUB-05', 'PUB-06', 'PUB-06']);
    // Last year is still read as the AE's: same register, same IFU (0,5 %, minimum 10 000), nothing duplicated.
    const after = await ok('GET', `/registre?year=${y}`);
    assert.deepEqual([after.ifu?.bareme, after.ifu?.montant, after.gestion.caEncaisseNet, after.gestion.creances.reste], [before.ifu.bareme, before.ifu.montant, before.gestion.caEncaisseNet, DA(30000)]);
    // The AE history cannot be changed any more; the open invoice carries on and is collected under the new status.
    assert.equal((await call('POST', '/documents', sale('E3', `${y}-12-15`, 1000, `${y}-12-31`))).body.error.details.reason, 'periodClosed');
    await ok('POST', `/documents/${due.id}/reglements`, pay(30000, today));
    const thisYear = await ok('GET', `/registre?year=${y + 1}`);
    assert.equal(thisYear.gestion.caEncaisseNet, DA(30000), 'collected once, under the new status');
    assert.equal((await ok('GET', `/registre?year=${y}`)).gestion.creances.reste, DA(30000), 'still due at the end of the AE year');
  });
});
