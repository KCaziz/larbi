import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { boot } from '../helpers/server.js';
import { useScanner } from '../../src/utils/antivirus.js';
import { TMP_DIR, ingestUpload } from '../../src/services/storage.service.js';

// SRV-0020 / SRV-0155 / SRV-0132 / SRV-0153 / SRV-0202 — an export built by the server after the answer, announced « prêt »,
// downloaded by the person or through a signed link that expires; an infected file is refused.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => {
  useScanner(null);
  return t.close();
});

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path2, json, user = owner) => t.request(method, `/fin/entreprise${path2}`, { user, headers: as, json });
  await call('POST', '/documents', { kind: 'sale', label: 'Vente test', issuedAt: '2026-03-01T00:00:00.000Z', amountExcl: 500000, currency: 'DZD' });
  return { owner, call, businessId: created.body.entreprise.id };
}

async function ready(call, id) {
  for (let i = 0; i < 40; i += 1) {
    const state = (await call('GET', `/exports/${id}`)).body.export;
    if (state.etat !== 'en_preparation') return state;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('the export never finished');
}

describe('exports taken in the background', () => {
  test('asked, answered at once, built after, announced, downloaded with its fingerprint', async () => {
    const { owner, call } = await setUp();
    const asked = await call('POST', '/exports', { kind: 'documents' });
    assert.equal(asked.status, 202, JSON.stringify(asked.body));
    assert.equal(asked.body.export.etat, 'en_preparation');
    const state = await ready(call, asked.body.export.id);
    assert.equal(state.etat, 'pret', JSON.stringify(state));
    assert.ok(state.octets > 0 && state.lignes >= 1);
    const file = await call('GET', `/exports/${asked.body.export.id}/fichier`);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-type'), /text\/csv/);
    assert.equal(createHash('sha256').update(file.buffer).digest('hex'), state.empreinte, 'the fingerprint is the one of the file');
    assert.match(file.text, /FAC-2026-0001/);
    const notes = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'export_ready' } });
    assert.equal(notes.length, 1, '« export prêt » is written once');
    // The file on the disk is encrypted, not the CSV in clear.
    const row = await t.prisma.finExportJob.findUnique({ where: { id: asked.body.export.id } });
    const onDisk = await fs.readFile(path.join(t.storageDir, 'private', row.storageKey));
    assert.equal(onDisk.subarray(0, 4).toString(), 'FNC1');
  });

  test('an unknown export, a wrong parameter and a stranger are refused', async () => {
    const { call } = await setUp();
    assert.equal((await call('POST', '/exports', { kind: 'bilan' })).status, 400);
    assert.equal((await call('POST', '/exports', { kind: 'documents', query: { from: 'hier' } })).status, 400);
    const asked = await call('POST', '/exports', { kind: 'documents' });
    const stranger = await t.adult();
    assert.equal((await call('GET', `/exports/${asked.body.export.id}`, undefined, stranger)).status, 404);
    assert.equal((await call('POST', `/exports/${asked.body.export.id}/lien`, {}, stranger)).status, 404);
  });

  test('the signed link opens the file without an account, and an altered or expired one does not', async () => {
    const { call } = await setUp();
    const asked = (await call('POST', '/exports', { kind: 'documents' })).body.export;
    await ready(call, asked.id);
    const made = await call('POST', `/exports/${asked.id}/lien`, { jours: 3 });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const days = (new Date(made.body.expireLe) - Date.now()) / 86400000;
    assert.ok(days > 2.9 && days <= 3.01, 'the link lasts what was asked');
    const opened = await t.request('GET', `/exports-partages/${made.body.jeton}`);
    assert.equal(opened.status, 200);
    assert.match(opened.text, /FAC-2026-0001/);
    // SRV-0209 (2026-12-24): the file says its source — application, formulas, last event included.
    assert.match(opened.text, /# Source : FINCLUDIA \S+ · formules [0-9a-f]{10} · événement \d+ · \d{4}-/);
    const [payload, signature] = made.body.jeton.split('.');
    assert.equal((await t.request('GET', `/exports-partages/${payload}.${signature.slice(0, -2)}xx`)).status, 404, 'a changed signature');
    assert.equal((await t.request('GET', '/exports-partages/n-importe-quoi')).status, 404);
    const tooLong = await call('POST', `/exports/${asked.id}/lien`, { jours: 30 });
    assert.equal(tooLong.status, 400, '7 days at most');
    // The file's time has passed: the link no longer opens it.
    await t.prisma.finExportJob.update({ where: { id: asked.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await t.request('GET', `/exports-partages/${made.body.jeton}`)).status, 410);
    assert.equal((await call('GET', `/exports/${asked.id}/fichier`)).status, 410);
  });

  test('a job left pending too long is shown as interrupted, never as ready', async () => {
    const { call, businessId, owner } = await setUp();
    const job = await t.prisma.finExportJob.create({ data: { businessId, kind: 'documents', params: {}, requestedById: owner.id, expiresAt: new Date(Date.now() + 86400000), createdAt: new Date(Date.now() - 10 * 60000) } });
    assert.equal((await call('GET', `/exports/${job.id}`)).body.export.etat, 'interrompu');
    assert.equal((await call('GET', `/exports/${job.id}/fichier`)).status, 409);
  });
});

describe('the antivirus hook', () => {
  const pdf = async () => {
    const file = path.join(TMP_DIR, `av-${Date.now()}-${Math.random().toString(16).slice(2)}.pdf`);
    await fs.writeFile(file, Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'));
    return { path: file, size: (await fs.stat(file)).size, originalname: 'facture.pdf' };
  };

  test('an infected file is refused and never kept; a clean one and an unscanned one are kept', async () => {
    useScanner(async () => 'infected');
    const infected = await pdf();
    await assert.rejects(() => ingestUpload(infected, ['document']), (e) => e.statusCode === 422 && e.details?.reason === 'infected');
    await assert.rejects(() => fs.stat(infected.path), 'the temporary file is removed');

    useScanner(async () => 'clean');
    const stored = await ingestUpload(await pdf(), ['document']);
    assert.equal(stored.mimeType, 'application/pdf');
    await fs.unlink(path.join(t.storageDir, 'private', stored.storageKey));

    useScanner(null);
    const unscanned = await ingestUpload(await pdf(), ['document']);
    assert.ok(unscanned.storageKey, 'without a scanner the file is kept, as unscanned');
    await fs.unlink(path.join(t.storageDir, 'private', unscanned.storageKey));
  });

  test('a file whose content is not what it claims is refused whatever its name', async () => {
    useScanner(null);
    const file = path.join(TMP_DIR, `fake-${Date.now()}.pdf`);
    await fs.writeFile(file, 'MZ this is a program, not a pdf');
    await assert.rejects(() => ingestUpload({ path: file, size: 40, originalname: 'facture.pdf' }, ['document']), (e) => e.statusCode === 415);
  });
});
