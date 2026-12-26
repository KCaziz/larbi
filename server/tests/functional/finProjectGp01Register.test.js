import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { registerOf } from '../../src/services/finProjectGp01.service.js';

// test.txt GP01-F003 to F008 and F020 (2026-12-23): the auto-entrepreneur's project reads the register, with the recipe cases
// GP01-T003, T005, T007 and T008 of the client's workbook.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;
const y = new Date().getUTCFullYear();

describe('the project reads the register', () => {
  test('GP01-T007: collected 92 000, expenses 42 000, 40 hours → margin 50 000, 54.35 %, 2 300 DA/h', () => {
    const r = registerOf({ annee: y, gestion: { caEncaisseNet: DA(92000), caFactureNet: DA(92000), depensesNettes: DA(42000), marge: { montant: DA(50000), taux: 54.35 }, creances: { reste: 0 }, dettes: { reste: 0 }, aRembourser: { clients: 0 }, tresorerie: { fin: { total: 0 } } }, caImposable: { net: DA(92000) }, seuil: { plafond: DA(5_000_000), part: 0.0184 }, cloture: { fermee: false }, vide: false }, [{ hoursDone: 25 }, { hoursDone: 15 }]);
    assert.deepEqual(r.marge, { montant: DA(50000), taux: 54.35 });
    assert.equal(r.tauxHoraireReel, DA(2300));
    assert.equal(r.seuil.statut, 'a_verifier', 'GP01-T008: the ceiling ratio stays to check until the year is closed');
    assert.equal(registerOf({ annee: y, gestion: { caEncaisseNet: 0, marge: null }, cloture: null, vide: true }, []).tauxHoraireReel, null, 'no hours: « non calculé »');
  });

  test('GP01-T003 and T005 through the API: invoice 120 000 paid 72 000, purchase 50 000 + VAT 9 500 paid 30 000 (GP01-T009, GP01-T020)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'AE projet', currency: 'DZD', publicKey: 'PUB-02' } });
    let n = 0;
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, 'Idempotency-Key': `gp01-${n++}`, ...extra }, json });
    const ok = async (method, path, json, extra) => {
      const res = await call(method, path, json, extra);
      assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
      return res.body;
    };
    const v1 = (await ok('POST', '/documents', { kind: 'sale', number: 'V1', label: 'Mission', issuedAt: `${y}-01-05`, dueAt: `${y}-02-05`, amountExcl: DA(120000), taxAmount: 0, currency: 'DZD' })).document;
    await ok('POST', `/documents/${v1.id}/reglements`, { value: DA(72000), receivedAt: `${y}-01-20`, currency: 'DZD', method: 'virement' });
    const a1 = (await ok('POST', '/documents', { kind: 'purchase', number: 'A1', label: 'Matériel', issuedAt: `${y}-01-10`, dueAt: `${y}-01-10`, amountExcl: DA(50000), taxAmount: DA(9500), currency: 'DZD' })).document;
    await ok('POST', `/documents/${a1.id}/reglements`, { value: DA(30000), receivedAt: `${y}-01-25`, currency: 'DZD', method: 'virement' });
    const project = (await ok('POST', '/projets', { name: 'Missions de conseil', nature: 'autre', budget: DA(20000), currency: 'DZD' })).projet;
    const before = await ok('GET', `/projets/${project.id}/gp01`);
    assert.equal(before.applicable, true, JSON.stringify(before).slice(0, 200));
    await ok('PUT', `/projets/${project.id}/gp01/missions`, { availableHours: 120, missions: [{ id: 'M1', client: 'Société A', object: 'Audit', priceNet: DA(120000), hours: 50, hoursDone: 40 }] }, { 'If-Match': String(before.version) });
    const v = await ok('GET', `/projets/${project.id}/gp01`);
    const r = v.registre;
    assert.ok(v.evolution && Array.isArray(v.evolution.historique), 'GP01-F009: the project shows the status evolution');
    const last = await ok('GET', `/projets/${project.id}/gp01?annee=${new Date().getUTCFullYear() - 1}`);
    assert.equal(last.registre.annee, new Date().getUTCFullYear() - 1, 'GP01-F020: the register of the year chosen');
    assert.equal(last.registre.caEncaisseNet, 0, 'GP01-F020: nothing collected last year');
    assert.equal(v.evolution.aPreparer, v.evolution.part !== null && v.evolution.part >= 0.8, 'GP01-F009: prepare from 80 % of the ceiling');
    assert.equal(r.caEncaisseNet, DA(72000), 'collected, not invoiced');
    assert.equal(r.creances, DA(48000));
    assert.equal(r.depensesNettes, DA(30000), 'an unpaid part is no cash out');
    assert.equal(r.dettes, DA(29500), 'TTC 59 500 − 30 000, the VAT is part of the cost');
    assert.equal(r.tauxHoraireReel, DA(1800));
    assert.equal(v.missions.chiffreAffaires, 0, 'a mission is never revenue');
    // GP01-T010: no firm on an auto-entrepreneur's account.
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet AE', kind: 'accounting' } })).body.espace;
    const refused = await call('POST', '/cabinets/mandats', { spaceId: space.id, documents: true, finance: true, financing: false, purpose: 'Tenue', consent: true });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'noFirmForAutoEntrepreneur');
    const onProject = await call('POST', `/projets/${project.id}/mandats-cabinet`, { spaceId: space.id, purpose: 'revue', startsAt: `${y}-12-01`, endsAt: `${y + 1}-12-31`, consent: true });
    assert.equal(onProject.body.error.details.reason, 'noFirmForAutoEntrepreneur');
  });
});
