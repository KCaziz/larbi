import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { holderFile, missionsView } from '../../src/services/finProjectGp01.service.js';

// test.txt V2-J, model GP01 (2026-12-23) — the auto-entrepreneur's project: the holder's file read from the organisation
// (GP01-F001: a missing piece blocks the execution, never the idea), and the missions with their hourly rate and load
// (GP01-F002: a quote or an order never makes revenue).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const PRO = { 'X-Espace': 'professionnel' };

describe('the rules of GP01', () => {
  test('the holder file lists what is missing; the company, partners and capital are never asked', () => {
    const empty = holderFile({ name: 'Karim', aeFormalities: null });
    assert.deepEqual(empty.manquants, ['activity', 'card', 'startedAt', 'taxId', 'casnos', 'account']);
    assert.equal(empty.executionBloquee, true);
    assert.deepEqual(empty.masques, ['companyIdentity', 'partners', 'capital']);
    const full = holderFile({ name: 'Karim', taxId: '001616012345678', proAccountRef: 'CCP 123', aeFormalities: { activite: { intitule: 'Menuiserie' }, debutLe: '2026-01-04', carte: { delivreeLe: '2026-01-04', expireLe: '2029-01-04' }, etapes: { casnos: '2026-01-10' } } }, new Date('2026-12-23'));
    assert.deepEqual(full.manquants, []);
    assert.equal(full.executionBloquee, false);
    const expired = holderFile({ name: 'Karim', aeFormalities: { carte: { delivreeLe: '2023-01-01', expireLe: '2026-01-01' } } }, new Date('2026-12-23'));
    assert.ok(expired.manquants.includes('card'), 'an expired card is a missing piece');
  });

  test('a mission gives its hourly rate; the load is judged only against hours given; the revenue stays 0', () => {
    const view = missionsView({ availableHours: 100, minHourlyRate: C(1500), missions: [{ id: 'M1', client: 'Café du port', object: 'Site vitrine', priceNet: C(120_000), hours: 60 }, { id: 'M2', client: 'Atelier', object: 'Logo', priceNet: C(20_000), hours: 50 }, { id: 'M3', client: 'École', object: 'À chiffrer', priceNet: null, hours: null }] });
    assert.equal(view.missions[0].tauxHoraire, C(2000), '120 000 DA over 60 h = 2 000 DA an hour');
    assert.equal(view.missions[1].tauxHoraire, C(400));
    assert.equal(view.missions[2].tauxHoraire, null, 'no hours: not calculated, never 0');
    assert.equal(view.heuresPrevues, 110);
    assert.equal(view.surcharge, true);
    assert.equal(view.chargePct, 110);
    assert.deepEqual(view.sousLePlancher, ['M2']);
    assert.equal(view.prixPrevu, C(140_000));
    assert.equal(view.chiffreAffaires, 0, 'a quote or an order is not revenue');
    assert.equal(missionsView({ availableHours: null, missions: [] }).surcharge, null, 'no hours given: the load is not judged');
  });
});

describe('the GP01 project of an auto-entrepreneur', () => {
  test('the holder file blocks the execution (J4) but not the idea; the missions are saved, never revenue', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Karim Menuiserie', currency: 'DZD', publicKey: 'PUB-02' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const as = { ...PRO, 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Lancer mon offre', nature: 'autre', budget: C(200_000), currency: 'DZD' })).body.projet;
    assert.ok(project, 'project created');
    const base = `/projets/${project.id}`;

    let view = (await call('GET', `${base}/gp01`)).body;
    assert.equal(view.applicable, true);
    assert.ok(view.dossierTitulaire.manquants.includes('taxId'));

    // The idea moves on: J1 to J3 do not ask the holder's file.
    const dossier = { model: 'GP01', mode: 'essentiel', tools: ['checklist'], swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire du porteur', proof: null, impact: 3, urgency: 2, confirmed: false }], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] };
    assert.equal((await call('PUT', `${base}/dossier`, dossier)).status, 200);
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Dix prestations', activity: 'Menuiserie' });
    await call('PUT', `${base}/fiche`, { objective: 'Dix prestations', deliverables: ['Offre et devis type'] });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Premières missions', weight: 100, dueAt: '2027-03-01' });
    await call('POST', '/risques-projets', { scope: 'Offre', projectId: project.id, title: 'Client unique', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) {
      const moved = await call('POST', `${base}/cycle`, { to });
      assert.equal(moved.status, 200, `${to}: ${JSON.stringify(moved.body?.error?.details ?? moved.body)}`);
    }
    const blocked = await call('POST', `${base}/cycle`, { to: 'running' });
    assert.equal(blocked.status, 422);
    assert.ok(blocked.body.error.details.missing.includes('holderFileIncomplete'), 'a missing piece blocks the execution');

    // The missions: saved on the version read, refused twice the same, never revenue.
    view = (await call('GET', `${base}/gp01`)).body;
    const body = { availableHours: 80, minHourlyRate: null, missions: [{ id: 'M1', client: 'Café du port', object: 'Comptoir', priceNet: C(90_000), hours: 30, orderRef: 'BC-1' }] };
    const saved = await call('PUT', `${base}/gp01/missions`, body, { 'If-Match': String(view.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.missions.missions[0].tauxHoraire, C(3000));
    assert.equal(saved.body.missions.chiffreAffaires, 0);
    assert.equal((await call('PUT', `${base}/gp01/missions`, body, { 'If-Match': String(view.version) })).status, 412, 'a stale version is refused');
    const twice = await call('PUT', `${base}/gp01/missions`, { ...body, missions: [body.missions[0], body.missions[0]] });
    assert.equal(twice.body.error.details.reason, 'duplicateMission');
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await t.request('GET', `/fin/entreprise${base}/gp01`, { user: stranger, headers: PRO })).status));
  });

  test('another public has no GP01 page and no missions', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'Atelier', nature: 'construction', budget: C(100_000), currency: 'DZD' })).body.projet;
    assert.equal((await call('GET', `/projets/${project.id}/gp01`)).body.applicable, false);
    const refused = await call('PUT', `/projets/${project.id}/gp01/missions`, { availableHours: null, missions: [] });
    assert.equal(refused.body.error.details.reason, 'notGp01');
  });
});
