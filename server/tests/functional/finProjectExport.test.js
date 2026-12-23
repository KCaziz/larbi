import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { closingState, contractState, deliveryState, exportMargin, transportState } from '../../src/utils/exportRules.js';

// test.txt GP11-F004, GP12-F002, F004, F007, F008 (2026-12-23), with the recipe cases of the client's workbook (GPxx-T00x).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);

describe('the export and import steps, with the cases of the workbook', () => {
  test('GP11-T004: an imported service gets no transport checklist', () => {
    assert.deepEqual(transportState({ qualification: { tradeType: 'services' }, transport: {} }), { mode: 'service', statut: 'a_prouver' });
    const goods = transportState({ qualification: { tradeType: 'resale' }, transport: { carrier: 'CMA', receivedAt: '2026-12-01' } });
    assert.deepEqual(goods.manquants, ['documents', 'declarationRef']);
    assert.equal(goods.statut, 'en_cours', 'a reception without its proof is not confirmed');
  });

  test('GP12-T002: a draft contract is no real export revenue and no receivable', () => {
    const c = contractState({ contract: { client: 'Lyon Import', quantity: 100, unitPrice: 2_000, currency: 'EUR', incoterm: 'FOB', dueDate: '2027-03-01', paymentTerms: '30 jours' } });
    assert.equal(c.statut, 'brouillon');
    assert.equal(c.venteReelle, false);
    assert.equal(c.montantPrevu, 200_000);
    assert.deepEqual(c.manquants, []);
  });

  test('GP12-T004: 100 units planned, 80 delivered → 80 %, target of 100 % not reached', () => {
    assert.deepEqual(deliveryState({ delivery: { plannedQty: 100, deliveredQty: 80 } }), { prevu: 100, livre: 80, taux: 0.8, objectifAtteint: false, preuve: null });
  });

  test('GP12-T007: net revenue 1.5 M DA, costs 1.1 M → margin 400 000, rate 26.67 %; the exchange gap stays apart', () => {
    const m = exportMargin({ performance: { netRevenue: C(1_500_000), transport: C(600_000), insurance: C(200_000), fees: C(300_000), fxGap: C(-25_000), plannedMargin: C(450_000) } });
    assert.equal(m.couts, C(1_100_000));
    assert.equal(m.marge, C(400_000));
    assert.equal(m.taux, 0.2667);
    assert.equal(m.ecartPrevu, C(-50_000));
    assert.equal(m.ecartChange, C(-25_000));
  });

  test('GP12-T008: lot delivered, 40 % of the receivable open → the balance stays followed, no false clearing', () => {
    const r = closingState({ contract: { statut: 'signe' }, delivery: { taux: 1, objectifAtteint: true }, receivable: { invoiced: 1_000, paid: 600, open: 400 }, repatriation: { statut: 'attendu' } });
    assert.equal(r.soldeSuivi, true);
    assert.deepEqual(r.suivis.map((s) => s.cle), ['creanceOuverte', 'rapatriementOuvert']);
    assert.equal(r.suivis[0].part, 0.4);
  });
});

describe('the export project through the API', () => {
  test('saves the contract, the delivery and the performance, and reads them back', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Export Alger', currency: 'DZD', publicKey: 'PUB-09' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Dattes Lyon', nature: 'autre', budget: C(2_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const dossier = { model: 'GP11', mode: 'essentiel', tools: ['checklist'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] };
    dossier.model = 'GP12';
    assert.equal((await call('PUT', `${base}/dossier`, dossier)).status, 200);
    const before = (await call('GET', `${base}/echanges`)).body;
    const saved = await call('PUT', `${base}/echanges/dossier`, {
      qualification: { tradeType: 'resale', counterpart: 'Lyon Import', destination: 'Lyon', product: 'Dattes', restrictions: 'none' },
      contract: { client: 'Lyon Import', quantity: 100, unitPrice: 2_000, currency: 'EUR', incoterm: 'FOB', dueDate: '2027-03-01', paymentTerms: '30 jours' },
      delivery: { plannedQty: 100, deliveredQty: 80 },
      performance: { netRevenue: C(1_500_000), transport: C(1_100_000) },
    }, { 'If-Match': String(before.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const v = (await call('GET', `${base}/echanges`)).body;
    assert.equal(v.contrat.statut, 'brouillon');
    assert.equal(v.livraison.taux, 0.8);
    assert.equal(v.marge.marge, C(400_000));
    assert.equal(v.creance, null, 'no operation followed: no receivable invented');
    assert.ok(v.cloture.suivis.some((s) => s.cle === 'contratNonSigne'));
    // GP12-F001: the same buyer written differently in a second export project is shown as a possible duplicate.
    assert.deepEqual(v.doublons.projets, []);
    const second = (await call('POST', '/projets', { name: 'Dattes Lyon bis', nature: 'autre', budget: C(100_000), currency: 'DZD' })).body.projet;
    assert.equal((await call('PUT', `/projets/${second.id}/dossier`, dossier)).status, 200);
    const b2 = (await call('GET', `/projets/${second.id}/echanges`)).body;
    assert.equal((await call('PUT', `/projets/${second.id}/echanges/dossier`, { qualification: { tradeType: 'resale', counterpart: '  lyon  IMPORT ', destination: 'Lyon', product: 'Dattes', restrictions: 'none' } }, { 'If-Match': String(b2.version) })).status, 200);
    const dup = (await call('GET', `/projets/${second.id}/echanges`)).body.doublons;
    assert.deepEqual(dup.projets.map((p) => p.id), [project.id], 'case and spaces do not hide the duplicate');
  });
});
