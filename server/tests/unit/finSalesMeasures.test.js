import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBusinessDashboard, documentSettlement, isIssuedInvoice } from '../../src/services/finBusinessView.service.js';
import { invoiceMeasures, salesMeasures } from '../../src/services/finSalesMeasures.service.js';

// R61-1 (2026-12-22) — the sales measures of the invoicing screens (MES), worked by hand.
//
// A: 100 000 HT + 19 000 tax, issued 01/11, due 30/11, 50 000 paid on 15/11, credit note 10 000 HT + 1 900 on 20/11
//    → net 107 100, still due 57 100, 22 days late on 22/12.
// B: 200 000, issued 01/12, due 31/12 (not due yet), nothing paid.
// C: 50 000, issued 01/10, due 31/10, paid in full on 05/11.
// A quote of 900 000 never counts.

const NOW = new Date('2026-12-22T10:00:00Z');
const doc = (id, extra) => ({ id, kind: 'sale', docType: 'invoice', state: 'issued', currency: 'DZD', taxAmount: 0, relatedId: null, dueAt: null, ...extra });
const documents = [
  doc('A', { number: 'FAC-1', amountExcl: 100_000, taxAmount: 19_000, issuedAt: new Date('2026-11-01'), dueAt: new Date('2026-11-30') }),
  doc('B', { number: 'FAC-2', amountExcl: 200_000, issuedAt: new Date('2026-12-01'), dueAt: new Date('2026-12-31') }),
  doc('C', { number: 'FAC-3', amountExcl: 50_000, issuedAt: new Date('2026-10-01'), dueAt: new Date('2026-10-31') }),
  doc('AV', { docType: 'credit_note', number: 'AV-1', amountExcl: 10_000, taxAmount: 1_900, issuedAt: new Date('2026-11-20'), relatedId: 'A' }),
  doc('Q', { docType: 'quote', state: 'sent', amountExcl: 900_000, issuedAt: new Date('2026-12-02') }),
];
const payments = [
  { id: 'p1', documentId: 'A', value: 50_000, currency: 'DZD', receivedAt: new Date('2026-11-15') },
  { id: 'p2', documentId: 'C', value: 50_000, currency: 'DZD', receivedAt: new Date('2026-11-05') },
];
const rowsOf = (docs, pays) => docs.filter(isIssuedInvoice).map((document) => ({ document, settlement: documentSettlement(document, pays, docs) }));
const measures = (opts = {}) => salesMeasures({ rows: rowsOf(documents, payments), creditNotes: documents, payments, currency: 'DZD', now: NOW, ...opts });

describe('R61-1 — sales measures worked by hand', () => {
  test('net turnover (CAL-0080): invoices excluding tax minus credit notes, the quote left out; by period', () => {
    assert.equal(measures().caNet.resultat, 340_000);
    assert.equal(measures().caNet.formule_id, 'CAL-0080');
    assert.equal(measures().caNet.unite, 'DZD');
    const november = measures({ from: new Date('2026-11-01'), to: new Date('2026-11-30T23:59:59Z') });
    assert.equal(november.caNet.resultat, 90_000, 'A (100 000) minus its credit note (10 000)');
    assert.deepEqual(november.periode, { debut: '2026-11-01', fin: '2026-11-30' });
  });

  test('open receivables (CAL-0086) are 57 100 + 200 000 and do not follow the period', () => {
    assert.equal(measures().creancesOuvertes.resultat, 257_100);
    assert.equal(measures({ from: new Date('2026-12-01'), to: new Date('2026-12-31') }).creancesOuvertes.resultat, 257_100);
  });

  test('confirmed collections (CAL-0099) follow the period; a period without any payment is not 0', () => {
    assert.equal(measures().encaissements.resultat, 100_000);
    const december = measures({ from: new Date('2026-12-01'), to: new Date('2026-12-31') }).encaissements;
    assert.equal(december.resultat, null);
    assert.equal(december.raison, 'noPayment');
  });

  test('of the invoices due (A and C: 157 100), 57 100 unpaid (36,3 %) and 100 000 recovered (63,7 %)', () => {
    const m = measures();
    assert.equal(m.tauxImpayeEchu.resultat, 0.363);
    assert.equal(m.tauxRecouvrement.resultat, 0.637);
    assert.equal(m.tauxImpayeEchu.unite, 'ratio');
    assert.deepEqual(m.tauxRecouvrement.entrees, { facturesEchues: 2 });
  });

  test('days late (CAL-0266): A is 22 days late, B not due is 0; the longest is 22', () => {
    const m = measures();
    assert.equal(m.retardMax.resultat, 22);
    assert.deepEqual(
      m.retards.map((r) => [r.numero, r.jours]),
      [
        ['FAC-1', 22],
        ['FAC-2', 0],
      ],
    );
  });

  test('an overpayment does not raise the recovery rate above 100 %', () => {
    const docs = [doc('D', { number: 'FAC-9', amountExcl: 1_000, issuedAt: new Date('2026-11-01'), dueAt: new Date('2026-11-10') })];
    const pays = [{ id: 'p', documentId: 'D', value: 1_500, currency: 'DZD', receivedAt: new Date('2026-11-05') }];
    const m = salesMeasures({ rows: rowsOf(docs, pays), creditNotes: docs, payments: pays, currency: 'DZD', now: NOW });
    assert.equal(m.tauxRecouvrement.resultat, 1);
    assert.equal(m.tauxImpayeEchu.resultat, 0);
  });

  test('nothing issued: every measure is « not computed » with its reason, never 0', () => {
    const m = salesMeasures({ rows: [], currency: 'DZD', now: NOW });
    for (const key of ['caNet', 'creancesOuvertes', 'encaissements', 'tauxImpayeEchu', 'tauxRecouvrement', 'retardMax']) assert.equal(m[key].resultat, null, key);
    assert.equal(m.caNet.raison, 'noInvoice');
    assert.equal(m.tauxRecouvrement.raison, 'noDueInvoice');
    assert.equal(m.retardMax.raison, 'noOpenInvoice');
  });

  test('another currency and a purchase are left out', () => {
    const docs = [
      doc('E', { amountExcl: 7_000, currency: 'EUR', issuedAt: new Date('2026-11-01') }),
      doc('F', { kind: 'purchase', amountExcl: 3_000, issuedAt: new Date('2026-11-01') }),
    ];
    assert.equal(salesMeasures({ rows: rowsOf(docs, []), creditNotes: docs, currency: 'DZD', now: NOW }).caNet.resultat, null);
  });

  test('one invoice: A is 22 days late and 46,7 % recovered; an open invoice without a due date has no delay', () => {
    const rows = rowsOf(documents, payments);
    const a = rows.find((r) => r.document.id === 'A');
    const one = invoiceMeasures(a.document, a.settlement, { creditNotes: documents, payments, now: NOW });
    assert.equal(one.retard.resultat, 22);
    assert.equal(one.tauxRecouvrement.resultat, 0.467, '50 000 / 107 100');
    assert.equal(one.encaissements.resultat, 50_000);
    const g = doc('G', { amountExcl: 5_000, issuedAt: new Date('2026-12-01') });
    const noDue = invoiceMeasures(g, documentSettlement(g, [], []), { now: NOW });
    assert.equal(noDue.retard.resultat, null);
    assert.equal(noDue.retard.raison, 'noDueDate');
  });

  test('the same figures as the dashboard already shows (E011 turnover, E007 receivables)', () => {
    const board = buildBusinessDashboard({ business: { currency: 'DZD' }, documents, payments, now: NOW });
    assert.equal(board.caFacture.resultat, measures().caNet.resultat);
    assert.equal(board.creances.resultat, measures().creancesOuvertes.resultat);
  });
});
