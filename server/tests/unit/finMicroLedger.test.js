import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { allocateByKey, invoiceTracking, lotLandedCost, marginOf, suggestedPrice, tripCash, tripResult } from '../../src/services/finMicroLedger.js';

// R63 (2026-12-27): the client's trip V01 (FINCLUDIA_PRO_Micro_importation_Correctifs, sheets Lots, Factures and
// Bilan), replayed figure by figure. Every expected value is the client's own.

const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 0.005, `${label}: ${actual} ≠ ${expected}`);

describe('micro-import — common costs, landed cost per lot (MI-15)', () => {
  test('T-22 : 10 000 DA de frais communs entre deux lots de 90 000 et 60 000 DA donnent 6 000 et 4 000 DA', () => {
    const r = allocateByKey(10000, [90000, 60000]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.shares, [6000, 4000]);
    assert.deepEqual(r.poids, [0.6, 0.4]);
  });

  test('MI-15 : le reliquat d’arrondi va une seule fois au dernier lot, la clé nulle est refusée', () => {
    const r = allocateByKey(1000, [1, 1, 1]);
    assert.deepEqual(r.shares, [333, 333, 334]);
    assert.equal(r.shares.reduce((s, v) => s + v, 0), 1000);
    assert.equal(allocateByKey(1000, [0, 0]).reason, 'keyIsZero');
    // T-23 (the explicit zero): a common cost of 0 is accepted and gives nothing to anyone.
    assert.deepEqual(allocateByKey(0, [90000, 60000]).shares, [0, 0]);
  });

  test('Lots V01 : coût rendu 102 000 et 68 000 DA, soit 1 020 et 1 360 DA par unité', () => {
    const a = lotLandedCost({ units: 100, purchase: 90000, duties: 4500, common: 6000, direct: 1500 });
    const b = lotLandedCost({ units: 50, purchase: 60000, duties: 3000, common: 4000, direct: 1000 });
    assert.deepEqual([a.total, a.unitaire, b.total, b.unitaire], [102000, 1020, 68000, 1360]);
    // The duties of the trip (7 500) shared on the purchase value: 4 500 and 3 000.
    assert.deepEqual(allocateByKey(7500, [90000, 60000]).shares, [4500, 3000]);
  });
});

describe('micro-import — price and margin (MI-16)', () => {
  test('T-24 : coût complet 800 DA et taux de marque 20 % donnent 1 000 DA ; à 750 DA, perte de 50 DA', () => {
    assert.equal(suggestedPrice(800, 0.2).prix, 1000);
    const m = marginOf(750, 800);
    assert.equal(m.marge, -50);
    assert.equal(m.negative, true);
    assert.equal(m.base, 'prix de vente');
    assert.equal(suggestedPrice(800, 1).reason, 'markupOutOfRange');
  });

  test('Lots V01 : prix conseillé 1 416,19 et 1 888,26 DA au taux de marque de 25 %', () => {
    close(suggestedPrice(1062.1425, 0.25).prix, 1416.19, 'lot A');
    close(suggestedPrice(1416.19, 0.25).prix, 1888.25, 'lot B');
    close(marginOf(1600, 1020).tauxDeMarque, 0.3625, 'taux A');
  });
});

describe('micro-import — tracking per invoice (MI-20)', () => {
  test('T-30 : 40 000 DA imputés sur 100 000 DA, revu le lendemain de l’échéance → partielle, échue impayée, 60 000 DA, 60 %', () => {
    const r = invoiceTracking({ net: 100000, settled: 40000, dueAt: '2026-12-20', controlAt: '2026-12-21' });
    assert.equal(r.reglement, 'partiel');
    assert.equal(r.exigibilite, 'echue_impayee');
    assert.equal(r.resteDu, 60000);
    assert.equal(r.partRestante, 0.6);
    assert.equal(r.joursRetard, 1);
  });

  test('Factures V01 : FV-01 partielle, échue de 6 jours, 63,24 % restant ; FV-02 soldée, jamais en retard', () => {
    const fv1 = invoiceTracking({ net: 108800, settled: 40000, dueAt: '2026-12-20', controlAt: '2026-12-26' });
    assert.equal(fv1.resteDu, 68800);
    assert.equal(fv1.joursRetard, 6);
    close(fv1.partRestante, 0.6323529411764706, 'part');
    const fv2 = invoiceTracking({ net: 55000, settled: 55000, dueAt: '2026-12-18', controlAt: '2026-12-26' });
    assert.deepEqual([fv2.reglement, fv2.exigibilite, fv2.joursRetard], ['soldee', 'sans_solde', 0]);
  });
});

describe('micro-import — the trip V01 balance (MI-26)', () => {
  const lots = [
    { units: 100, purchase: 90000, duties: 4500, common: 6000, direct: 1500, delivered: 70, returned: 2, lost: 1, grossSales: 112000, credited: 3200 },
    { units: 50, purchase: 60000, duties: 3000, common: 4000, direct: 1000, delivered: 25, returned: 0, lost: 2, grossSales: 55000, credited: 0 },
  ];

  test('T-40 : ventes nettes 163 800, coût vendu 103 360, marge 60 440, pertes 3 740, résultat 49 676,25, stock final 62 900', () => {
    const r = tripResult({ lots, indirect: 6000, ifu: 1023.75 });
    assert.equal(r.ventesNettes, 163800);
    assert.equal(r.coutVendu, 103360);
    assert.equal(r.marge, 60440);
    assert.equal(r.pertes, 3740);
    close(r.resultat, 49676.25, 'résultat');
    assert.equal(r.stockFinal, 62900);
    assert.deepEqual(r.lots.map((l) => [l.venduesNettes, l.stockFinalUnites, l.stockFinal]), [[68, 31, 31620], [25, 23, 31280]]);
    assert.equal(r.coherent, true);
  });

  test('T-40 : flux du voyage −82 023,75 DA, égal au flux reconstitué depuis le résultat, sans écart', () => {
    const r = tripResult({ lots, indirect: 6000, ifu: 1023.75 });
    const cash = tripCash({ received: 95000, supplierPaid: 150000, customsPaid: 8523.75, otherPaid: 18500, result: r.resultat, finalStock: r.stockFinal, receivables: 68800, landedOfAll: 170000, costOfSold: r.coutVendu, losses: r.pertes });
    close(cash.flux, -82023.75, 'flux');
    close(cash.reconstitue, -82023.75, 'flux reconstitué');
    assert.equal(cash.ecartRapprochement, 0);
    assert.equal(cash.ecartValorisation, 0);
  });

  test('T-39 : vente à terme 20 000 DA, coût vendu 12 000 DA, sans règlement → marge 8 000, créance 20 000, encaissement nul', () => {
    const r = tripResult({ lots: [{ units: 10, purchase: 12000, delivered: 10, grossSales: 20000 }] });
    assert.equal(r.ventesNettes, 20000);
    assert.equal(r.marge, 8000);
    const t = invoiceTracking({ net: 20000, settled: 0, dueAt: '2026-12-30', controlAt: '2026-12-27' });
    assert.deepEqual([t.resteDu, t.reglement, t.exigibilite], [20000, 'non_reglee', 'a_echoir']);
  });
});
