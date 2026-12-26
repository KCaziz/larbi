import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { KPI_CATALOGUE } from '../../src/services/finProjectKpi.service.js';
import { SHEETS } from '../../src/constants/finProjectModelSheets.js';

// GP02-F019 to GP12-F018 (workbook, 2026-12-23): « sélectionner une période sans donnée et cliquer KPI » → only the KPIs
// of the model, an explicit empty state, the period kept. Amounts in centimes.

let t;
before(async () => { t = await boot(); });
beforeEach(() => t.reset());
after(() => t.close());
const C = (n) => Math.round(n * 100);

describe('the dashboard of each model', () => {
  test('every model GP02 to GP12 has its list, and every section it reads exists in its model file', () => {
    assert.deepEqual(Object.keys(KPI_CATALOGUE).sort(), ['GP02', 'GP03', 'GP04', 'GP05', 'GP06', 'GP07', 'GP08', 'GP09', 'GP10', 'GP11', 'GP12']);
    for (const [model, list] of Object.entries(KPI_CATALOGUE)) {
      for (const k of list) if (k.source?.startsWith('Fiche du modèle, ')) {
        const id = k.source.slice('Fiche du modèle, '.length);
        assert.ok(SHEETS[model]?.some((s) => s.id === id), `${model} reads ${id}`);
      }
    }
  });

  test('an empty GP05 project gives « non mesurable » with the missing data; a filled runway gives its value; a period without data stays empty (GP05-T002)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup KPI', currency: 'DZD', publicKey: 'PUB-09' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Croissance', nature: 'autre', budget: C(500_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    assert.equal((await call('GET', `${base}/kpi`)).body.applicable, false, 'no model, no list');
    const dossier = { model: 'GP05', mode: 'essentiel', tools: ['checklist'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: null, unit: 'mois', items: [] }, checklist: [], indicators: [] };
    assert.equal((await call('PUT', `${base}/dossier`, dossier, { 'If-Match': String(project.version) })).status, 200);

    const empty = (await call('GET', `${base}/kpi`)).body;
    assert.equal(empty.modele, 'GP05');
    assert.equal(empty.indicateurs.length, KPI_CATALOGUE.GP05.length, 'only the KPIs of GP05');
    assert.ok(empty.indicateurs.every((i) => i.etat === 'non_mesurable' && i.valeur === null && i.note), 'nothing measured, each says what is missing');

    const view = (await call('GET', `${base}/modele`)).body;
    assert.equal((await call('PUT', `${base}/modele`, { data: { 'GP05-F002': { cash: C(1_200_000), inflows: 0, outflows: C(200_000) } } }, { 'If-Match': String(view.version) })).status, 200);
    const filled = (await call('GET', `${base}/kpi`)).body;
    const runway = filled.indicateurs.find((i) => i.libelle.startsWith('Autonomie'));
    assert.equal(runway.valeur, 6, '1 200 000 ÷ 200 000 = 6 months');
    assert.equal(runway.source, 'Fiche du modèle, GP05-F002');

    const period = (await call('GET', `${base}/kpi?du=2020-01-01&au=2020-01-31`)).body;
    assert.deepEqual(period.periode, { du: '2020-01-01', au: '2020-01-31' }, 'the period is kept');
    assert.equal(period.indicateurs.find((i) => i.libelle === 'Trésorerie du projet').etat, 'non_mesurable');
    assert.equal((await call('GET', `${base}/kpi?du=bad`)).status, 400);
  });
});
