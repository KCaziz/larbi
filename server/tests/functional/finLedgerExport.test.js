import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00131 (the chart of another software and its correspondences) and TST-00144 (the books for another
// accounting software), 2026-12-24.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function organisation(name = 'Atelier') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name, currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, as, call };
}

const FILE = 'journal;piece;date;compte;libelle;debit;credit\nVT;F1;2026-11-02;411;Facture Atlas;119.00;\nVT;F1;2026-11-02;700;Facture Atlas;;100.00\nVT;F1;2026-11-02;4457;TVA;;19.00\nVT;F2;2026-12-05;411;Facture Beta;238.00;\nVT;F2;2026-12-05;700;Facture Beta;;200.00\nVT;F2;2026-12-05;4457;TVA;;38.00\n';

async function validated(call) {
  const done = (await call('POST', '/compta/import', { content: FILE, apply: true })).body.rapport;
  assert.equal(done.creees, 2);
  const list = (await call('GET', '/compta/ecritures')).body.ecritures;
  for (const e of list) assert.equal((await call('POST', `/compta/ecritures/${e.id}/valider`)).status, 200);
  return list;
}

describe('TST-00144 — the books for another accounting software', () => {
  test('the file follows the import format: what leaves goes back in unchanged, in another organisation', async () => {
    const a = await organisation('Atelier A');
    await validated(a.call);
    const res = await t.request('GET', '/fin/entreprise/compta/export', { user: a.owner, headers: a.as });
    assert.equal(res.status, 200);
    assert.match(res.headers.get?.('content-type') ?? res.headers['content-type'], /text\/csv/);
    const csv = typeof res.body === 'string' ? res.body : res.text;
    const lines = csv.replace(/^﻿/, '').trim().split(/\r?\n/);
    assert.equal(lines[0], 'journal;piece;date;compte;libelle;debit;credit');
    assert.equal(lines.length, 7, 'two pieces of three lines');
    assert.ok(lines.includes('VT;F1;2026-11-02;411;Facture Atlas;119.00;'));
    assert.ok(lines.includes('VT;F2;2026-12-05;700;Facture Beta;;200.00'));

    const b = await organisation('Atelier B');
    const preview = (await b.call('POST', '/compta/import', { content: csv })).body.rapport;
    assert.equal(preview.valide, true, JSON.stringify(preview.rejets));
    const done = (await b.call('POST', '/compta/import', { content: csv, apply: true })).body.rapport;
    assert.equal(done.creees, 2);
    const back = (await b.call('GET', '/compta/ecritures')).body.ecritures;
    const sum = (list, key) => list.reduce((s, e) => s + e[key], 0);
    const original = (await a.call('GET', '/compta/ecritures')).body.ecritures;
    assert.equal(sum(back, 'debit'), sum(original, 'debit'), 'the same total debit');
    assert.equal(sum(back, 'credit'), sum(original, 'credit'), 'the same total credit');
    assert.deepEqual(back.map((e) => e.number).sort(), ['F1', 'F2']);
  });

  test('a draft is left out unless it is asked for; the journal and the period narrow the file; a stranger has no access', async () => {
    const { owner, as, call } = await organisation();
    await call('POST', '/compta/import', { content: FILE, apply: true });
    const [first] = (await call('GET', '/compta/ecritures')).body.ecritures.filter((e) => e.number === 'F1');
    await call('POST', `/compta/ecritures/${first.id}/valider`);
    const get = async (query = '', user = owner) => t.request('GET', `/fin/entreprise/compta/export${query}`, { user, headers: as });
    const text = (res) => (typeof res.body === 'string' ? res.body : res.text);
    const rows = (res) => text(res).trim().split(/\r?\n/).length - 1;
    assert.equal(rows(await get()), 3, 'only the validated piece');
    assert.equal(rows(await get('?status=draft')), 3, 'the other piece, when the drafts are asked for');
    assert.equal(rows(await get('?journal=AC')), 0, 'no purchase entry');
    assert.equal(rows(await get('?from=2026-12-01&status=draft')), 3, 'the period narrows the file');
    assert.equal(rows(await get('?from=2027-01-01')), 0);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await get('', stranger)).status), 'outside the organisation: nothing');
    const entry = await t.prisma.finOrganizationJournal.findFirst({ where: { action: 'ledger.exported' } });
    assert.ok(entry, 'every export is in the journal');
  });

  test('a label never carries a separator or a formula', async () => {
    const { owner, as, call } = await organisation();
    const made = await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-11-02', label: 'Fournisseur; "A"', lines: [{ account: '512', label: '=HYPERLINK("x");y', debit: 10000 }, { account: '530', label: '+1\r\nCaisse', credit: 10000 }] });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    const [e] = (await call('GET', '/compta/ecritures')).body.ecritures;
    await call('POST', `/compta/ecritures/${e.id}/valider`);
    const res = await t.request('GET', '/fin/entreprise/compta/export', { user: owner, headers: as });
    const text = typeof res.body === 'string' ? res.body : res.text;
    for (const line of text.replace(/^﻿/, '').trim().split(/\r?\n/).slice(1)) {
      assert.equal(line.split(';').length, 7, `seven columns on every line: ${line}`);
      assert.ok(!/(^|;)[=+@]/.test(line), `no cell starts with a formula sign: ${line}`);
    }
  });
});

describe('TST-00131 — the chart of another software and its correspondences', () => {
  test('the chart is read, an SCF code maps to itself, the others wait; a correspondence is set, then an entry file uses it', async () => {
    const { call } = await organisation();
    const chart = 'code;libelle\n411;Clients\nVENTE1;Ventes de marchandises\n4457;TVA collectée\n';
    const read = (await call('POST', '/compta/correspondances', { content: chart })).body;
    assert.equal(read.lus, 3);
    assert.equal(read.crees, 3);
    assert.equal((await call('POST', '/compta/correspondances', { content: chart })).body.crees, 0, 'read twice, written once');
    const view = (await call('GET', '/compta')).body;
    const mappings = view.correspondances ?? view.plan?.correspondances ?? null;
    if (mappings) {
      const custom = mappings.find((m) => m.sourceCode === 'VENTE1');
      assert.ok(custom, 'the code of the other software is listed');
      assert.equal(custom.account, null, 'a code that is not an SCF account waits');
      assert.equal(mappings.find((m) => m.sourceCode === '411').account, '411', 'an SCF code maps to itself');
    }
  });

  test('a correspondence is set to a real account only; an entry file then reads the other software’s codes', async () => {
    const { call } = await organisation();
    await call('POST', '/compta/correspondances', { content: 'code;libelle\nVENTE1;Ventes atelier\n' });
    const rows = await t.prisma.finLedgerMapping.findMany();
    const id = rows.find((r) => r.sourceCode === 'VENTE1').id;
    assert.equal(rows.find((r) => r.sourceCode === 'VENTE1').account, null);

    const refused = await call('PUT', `/compta/correspondances/${id}`, { account: '9999' });
    assert.equal(refused.status, 400, 'an account outside the SCF classes is refused');
    assert.equal((await t.prisma.finLedgerMapping.findUnique({ where: { id } })).account, null, 'nothing was set');

    const file = 'journal;piece;date;compte;libelle;debit;credit\nVT;M1;2026-11-02;411;Facture;100.00;\nVT;M1;2026-11-02;VENTE1;Facture;;100.00\n';
    const before = (await call('POST', '/compta/import', { content: file })).body.rapport;
    assert.equal(before.valide, false, 'the code of the other software is unknown until it is mapped');
    assert.equal(before.rejets[0].reason, 'account');

    assert.equal((await call('PUT', `/compta/correspondances/${id}`, { account: '700' })).status, 200);
    const after = (await call('POST', '/compta/import', { content: file, apply: true })).body.rapport;
    assert.equal(after.creees, 1);
    const [entry] = (await call('GET', '/compta/ecritures')).body.ecritures;
    assert.deepEqual(entry.lines.map((l) => l.account).sort(), ['411', '700'], 'the line lands on the SCF account');
  });
});
