import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { csvToLines, textPdf } from '../../src/utils/simplePdf.js';

// ECR-0016 / ECR-0189 / ECR-0322 (24/12) — a PDF made by the server, and the exports planned again at each due date
// (taken at the first visit after the date, with the rights of the person who planned them).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, p, json, user = owner) => t.request(method, `/fin/entreprise${p}`, { user, headers: as, json });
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

describe('PDF made by the server', () => {
  test('a well-formed PDF, Latin-1 kept, other characters replaced and announced', () => {
    const pdf = textPdf('Atelier — pièces', csvToLines('numero;montant\n"FAC-1";"5 000"\nعربي;1'), { footer: '2026-12-24' });
    const text = pdf.toString('latin1');
    assert.ok(text.startsWith('%PDF-1.4'));
    assert.ok(text.trimEnd().endsWith('%%EOF'));
    assert.match(text, /FAC-1 \| 5 000/);
    assert.match(text, /pi\xe8ces/, 'an accent is kept in Latin-1');
    assert.match(text, /outside Latin-1/, 'the replacement is announced');
    const startxref = Number(text.match(/startxref\n(\d+)/)[1]);
    assert.equal(text.slice(startxref, startxref + 4), 'xref', 'the cross-reference offset is exact');
  });

  test('an export asked as PDF is served as a PDF', async () => {
    const { call } = await setUp();
    const asked = await call('POST', '/exports', { kind: 'documents', format: 'pdf' });
    assert.equal(asked.status, 202, JSON.stringify(asked.body));
    const state = await ready(call, asked.body.export.id);
    assert.equal(state.etat, 'pret', JSON.stringify(state));
    assert.match(state.nomFichier, /\.pdf$/);
    const file = await call('GET', `/exports/${asked.body.export.id}/fichier`);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-type'), /application\/pdf/);
    assert.equal(file.buffer.subarray(0, 5).toString(), '%PDF-');
    // SRV-0020 / SRV-0088: each page carries the watermark (who, when, which export) and the reference in its footer.
    const text = file.buffer.toString('latin1');
    assert.ok(text.includes(`ref. ${asked.body.export.id.slice(0, 8)}`));
    assert.match(text, /0\.86 g BT \/F2 22 Tf/);
  });
});

describe('scheduled exports', () => {
  test('due → taken once at the next visit, the date moves on; stopped → never taken again', async () => {
    const { call, businessId } = await setUp();
    const made = await call('POST', '/exports/planifications', { kind: 'documents', frequency: 'mensuel' });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.ok(new Date(made.body.planification.prochaineLe) > new Date(), 'the first one is a month away');
    // Nothing is due yet: listing takes no export.
    assert.equal((await call('GET', '/exports')).body.exports.length, 0);
    // The date has passed (two months late): one export only, and the next date is in the future.
    await t.prisma.finExportSchedule.update({ where: { id: made.body.planification.id }, data: { nextRunAt: new Date(Date.now() - 62 * 86400000) } });
    const listed = await call('GET', '/exports');
    assert.equal(listed.body.exports.length, 1, 'one export per due date, never a catch-up');
    await ready(call, listed.body.exports[0].id);
    assert.equal((await call('GET', '/exports')).body.exports.length, 1, 'a second visit takes nothing more');
    const row = await t.prisma.finExportSchedule.findUnique({ where: { id: made.body.planification.id } });
    assert.ok(row.nextRunAt > new Date());
    // Stopped: even past its date, nothing more.
    assert.equal((await call('DELETE', `/exports/planifications/${made.body.planification.id}`)).status, 204);
    await t.prisma.finExportSchedule.update({ where: { id: row.id }, data: { nextRunAt: new Date(Date.now() - 86400000) } });
    assert.equal((await call('GET', '/exports')).body.exports.length, 1);
    const journal = await t.prisma.finOrganizationJournal.findMany({ where: { businessId, action: { in: ['export.scheduled', 'export.scheduleStopped'] } } });
    assert.equal(journal.length, 2);
  });

  test('the planner lost the right → the schedule stops, nothing is taken', async () => {
    const { owner, call, businessId } = await setUp();
    const made = await call('POST', '/exports/planifications', { kind: 'documents', frequency: 'hebdomadaire' });
    // The planner is no longer a member in force (revoked).
    const other = await t.adult();
    const member = await t.prisma.finOrganizationMember.findFirst({ where: { businessId, userId: owner.id } });
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: other.id, email: other.email, role: 'owner', status: 'active' } });
    await t.prisma.finOrganizationMember.update({ where: { id: member.id }, data: { revokedAt: new Date() } });
    await t.prisma.finExportSchedule.update({ where: { id: made.body.planification.id }, data: { nextRunAt: new Date(Date.now() - 86400000) } });
    const listed = await call('GET', '/exports', undefined, other);
    assert.equal(listed.body.exports.length, 0);
    const row = await t.prisma.finExportSchedule.findUnique({ where: { id: made.body.planification.id } });
    assert.equal(row.active, false);
    assert.equal(row.stopReason, 'rightLost');
  });

  test('an unknown frequency or export is refused', async () => {
    const { call } = await setUp();
    assert.equal((await call('POST', '/exports/planifications', { kind: 'documents', frequency: 'quotidien' })).status, 400);
    assert.equal((await call('POST', '/exports/planifications', { kind: 'bilan', frequency: 'mensuel' })).status, 400);
  });
});
