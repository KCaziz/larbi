import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { boot } from '../helpers/server.js';
import { MAX_XLSX_ROWS } from '../../src/services/finReports.service.js';

// R56-13 — ECR-0016, 0189, 0322, 0349: the exports and archives centre.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-05' } });
  assert.equal(created.status, 201);
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const call = as(owner);
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  await ok('PUT', '/fiscalite/regime', { regime: 'reel' });
  return { owner, businessId, as, call, ok };
}

describe('ECR-0016 / 0322 / 0349 — exports and archives', () => {
  test('the archive lists the snapshots with a fingerprint; CSV and Excel come from the same snapshot; the journal tells who took what', async () => {
    const { ok, call, as, businessId } = await setUp();
    const atlas = (await ok('POST', '/tiers', { kind: 'client', name: 'Atlas' })).tiers;
    await ok('POST', '/documents', { kind: 'sale', contactId: atlas.id, label: '=HYPERLINK("x")', issuedAt: day(-10), dueAt: day(20), amountExcl: 100_000, taxAmount: 19_000, currency: 'DZD' });
    const report = (await ok('POST', '/rapports/generes', { du: day(-60), au: day(0), rapport: 'ventes', titre: 'Ventes par client' })).rapport;

    assert.equal((await call('GET', `/rapports/generes/${report.id}/export`)).status, 200);
    const xlsx = await call('GET', `/rapports/generes/${report.id}/export.xlsx`);
    assert.equal(xlsx.status, 200);
    assert.match(xlsx.headers.get('content-type'), /spreadsheetml/);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(xlsx.buffer);
    const sheet = book.getWorksheet('Rapport');
    assert.equal(sheet.getRow(2).getCell(1).value, 'Atlas');
    // Amounts are numbers (in dinars), not text: 100 000 centimes of tax-excluded sales = 1 000,00.
    const numbers = sheet.getRow(2).values.filter((v) => typeof v === 'number');
    assert.ok(numbers.includes(1000), `the amount is a number: ${JSON.stringify(sheet.getRow(2).values)}`);
    const info = book.getWorksheet('Informations');
    assert.equal(info.getRow(1).getCell(2).value, 'Ventes par client');

    const center = await ok('GET', '/exports-archives');
    assert.equal(center.archives.length, 1);
    assert.equal(center.archives[0].numero, 1);
    assert.equal(center.archives[0].auteur !== null, true);
    assert.match(center.archives[0].empreinte, /^[0-9a-f]{64}$/);
    // The fingerprint is what the Excel file says, and a second reading gives the same one: nothing moves.
    assert.equal(info.getRow(8).getCell(2).value, center.archives[0].empreinte);
    assert.equal((await ok('GET', '/exports-archives')).archives[0].empreinte, center.archives[0].empreinte);
    assert.equal((await call('POST', `/rapports/generes/${report.id}/impression`, {})).status, 200);
    assert.deepEqual((await ok('GET', '/exports-archives')).exports.map((e) => e.format).sort(), ['csv', 'pdf', 'xlsx']);
    assert.equal(center.droits.generer, true);
    assert.equal(center.limiteLignes, MAX_XLSX_ROWS);

    // A reader sees the centre and the files, but does not generate.
    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    const seen = await as(reader)('GET', '/exports-archives');
    assert.equal(seen.status, 200);
    assert.equal(seen.body.droits.generer, false);
    assert.equal((await as(reader)('GET', `/rapports/generes/${report.id}/export.xlsx`)).status, 200);
    // Someone who is not a member sees nothing.
    const stranger = await t.adult();
    assert.ok([401, 403, 404].includes((await as(stranger)('GET', '/exports-archives')).status));
    assert.equal((await call('GET', '/rapports/generes/not-a-report/export.xlsx')).status, 404);
  });
});

describe('R60-4 — ECR-0322 JSON and module exports from the centre', () => {
  test('the JSON file carries the same snapshot and fingerprint; the centre lists the module exports the role may take', async () => {
    const { ok, call } = await setUp();
    const atlas = (await ok('POST', '/tiers', { kind: 'client', name: 'Atlas' })).tiers;
    await ok('POST', '/documents', { kind: 'sale', contactId: atlas.id, label: 'Vente', issuedAt: day(-10), dueAt: day(20), amountExcl: 100_000, taxAmount: 19_000, currency: 'DZD' });
    const report = (await ok('POST', '/rapports/generes', { du: day(-60), au: day(0), rapport: 'ventes', titre: 'Ventes par client' })).rapport;
    const json = await call('GET', `/rapports/generes/${report.id}/export.json`);
    assert.equal(json.status, 200);
    const center = await ok('GET', '/exports-archives');
    const archive = center.archives.find((a) => a.id === report.id);
    assert.equal(json.body.empreinte, archive.empreinte, 'same snapshot, same fingerprint');
    assert.equal(json.body.numero, archive.numero);
    assert.ok(center.formats.includes('json'));
    assert.ok(center.exports.some((e) => e.format === 'json'), 'the take is journaled');
    assert.deepEqual(center.modules.map((m) => m.cle).sort(), ['clients', 'coffre', 'documents', 'tresorerie']);
    for (const m of center.modules) assert.equal((await call('GET', m.chemin.replace('/fin/entreprise', ''))).status, 200, m.chemin);
    assert.equal((await call('GET', '/rapports/generes/00000000-0000-0000-0000-000000000000/export.json')).status, 404);
  });
});

describe('MES-0157 / MES-0167 — état des données dans le centre', () => {
  test('sans écriture ni rapprochement : jamais collectée et aucun rapprochement, jamais 0', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier PME', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201);
    const center = (await t.request('GET', '/fin/entreprise/exports-archives', { user: owner, headers: { 'X-Organisation': created.body.entreprise.id } })).body;
    assert.equal(center.donnees.age.resultat, null);
    assert.equal(center.donnees.age.raison, 'neverCollected');
    assert.equal(center.donnees.rapprochement.resultat, null);
    assert.equal(center.donnees.rapprochement.raison, 'noCheck');
  });
});
