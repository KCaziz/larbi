import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00198 (the bank domiciliation) and TST-00199 (the payment guarantees), 2026-12-24 — default rules, to confirm.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function setUp(name = 'Import Oran') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name, currency: 'DZD', publicKey: 'PUB-09' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const op = (await call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence', plannedAt: new Date(Date.now() + 20 * 86_400_000).toISOString() })).body;
  assert.ok(op.operation, JSON.stringify(op).slice(0, 300));
  return { owner, call, op: op.operation };
}

describe('TST-00198 — the bank domiciliation of an operation', () => {
  test('requested, then issued with its bank reference, then released; never « used »; an ended item is frozen', async () => {
    const { call, op } = await setUp();
    const base = `/operations/${op.id}/banque`;
    assert.deepEqual((await call('GET', base)).body.elements, [], 'nothing yet');
    const made = await call('POST', base, { kind: 'domiciliation', bank: 'BNA agence Oran' });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 300));
    const id = made.body.element.id;
    assert.equal(made.body.element.statut, 'requested');
    assert.equal((await call('GET', base)).body.domiciliation, null, 'a request is not a domiciliation yet');

    const noReference = await call('PUT', `${base}/${id}`, { status: 'issued' });
    assert.equal(noReference.status, 422);
    assert.equal(noReference.body.error.details.reason, 'referenceRequired');
    const issued = await call('PUT', `${base}/${id}`, { status: 'issued', reference: 'DOM-2026-0457' });
    assert.equal(issued.status, 200, JSON.stringify(issued.body).slice(0, 300));
    assert.equal(issued.body.element.emisLe, day(0), 'issued today when no date is given');
    assert.equal((await call('GET', base)).body.domiciliation.reference, 'DOM-2026-0457');

    const used = await call('PUT', `${base}/${id}`, { status: 'used' });
    assert.equal(used.status, 422);
    assert.equal(used.body.error.details.reason, 'statusNotForKind');
    assert.equal((await call('PUT', `${base}/${id}`, { status: 'released', note: 'Opération soldée' })).status, 200);
    const frozen = await call('PUT', `${base}/${id}`, { note: 'trop tard' });
    assert.equal(frozen.status, 409);
    assert.equal(frozen.body.error.details.reason, 'bankItemEnded');
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { objectId: op.id } })).map((j) => j.action);
    assert.ok(actions.includes('bankItem.created') && actions.includes('bankItem.updated'), 'every step is in the journal');
  });

  test('a stranger and another organisation’s operation are out of reach', async () => {
    const a = await setUp('Import A');
    const b = await setUp('Import B');
    const stranger = await t.adult();
    assert.equal((await a.call('GET', `/operations/${a.op.id}/banque`, undefined, stranger)).status, 404);
    assert.equal((await b.call('POST', `/operations/${a.op.id}/banque`, { kind: 'domiciliation', bank: 'BEA' })).status, 404, 'the operation of another organisation');
  });
});

describe('TST-00199 — the payment guarantees of an operation', () => {
  test('a guarantee states its amount and currency; the expiry follows the issue; the proofs are the operation’s own', async () => {
    const { call, op } = await setUp();
    const base = `/operations/${op.id}/banque`;
    assert.equal((await call('POST', base, { kind: 'documentary_credit', bank: 'BEA' })).body.error.details.reason, 'amountRequired');
    assert.equal((await call('POST', base, { kind: 'documentary_credit', bank: 'BEA', amount: C(50_000) })).body.error.details.reason, 'currencyRequired');
    assert.equal((await call('POST', base, { kind: 'bank_guarantee', bank: 'BEA', amount: C(5_000), currency: 'EUR', issuedAt: day(0), expiresAt: day(-3) })).body.error.details.reason, 'datesOutOfOrder');
    assert.equal((await call('POST', base, { kind: 'bank_guarantee', bank: 'BEA', amount: C(5_000), currency: 'EUR', pieceIds: ['11111111-1111-4111-8111-111111111111'] })).body.error.details.reason, 'pieceNotOfOperation');
    assert.equal((await call('POST', base, { kind: 'letter', bank: 'BEA', amount: 1, currency: 'EUR' })).status, 400, 'an unknown kind');
  });

  test('what is covered is told per currency, never added across; an expiry in 30 days is soon, a passed one is late; the steps follow', async () => {
    const { call, op } = await setUp();
    const base = `/operations/${op.id}/banque`;
    const make = async (body) => (await call('POST', base, { bank: 'BEA', ...body })).body.element;
    const lc = await make({ kind: 'documentary_credit', amount: C(50_000), currency: 'EUR', expiresAt: day(20) });
    const gu = await make({ kind: 'bank_guarantee', amount: C(8_000), currency: 'USD', expiresAt: day(-2), issuedAt: day(-40) });
    const adv = await make({ kind: 'advance_payment', amount: C(10_000), currency: 'EUR', expiresAt: day(90) });
    for (const item of [lc, gu, adv]) assert.equal((await call('PUT', `${base}/${item.id}`, { status: 'issued', reference: `REF-${item.id.slice(0, 4)}`, issuedAt: day(-40) })).status, 200);
    const view = (await call('GET', base)).body;
    const covered = Object.fromEntries(view.couvert.map((c) => [c.devise, c.montant]));
    assert.deepEqual(covered, { EUR: C(60_000), USD: C(8_000) }, 'euros with euros, dollars apart');
    assert.equal(view.bientot, 1, 'the credit expires within 30 days');
    assert.equal(view.echus, 1, 'the dollar guarantee is past its expiry');
    assert.equal(view.garanties.find((g) => g.id === gu.id).echu, true);
    assert.equal(view.garanties.find((g) => g.id === adv.id).bientot, false, 'in 90 days it is not soon');

    const skipped = await call('PUT', `${base}/${(await make({ kind: 'bank_guarantee', amount: C(1_000), currency: 'EUR' })).id}`, { status: 'used' });
    assert.equal(skipped.status, 409, 'a request is issued before it is used');
    assert.equal(skipped.body.error.details.reason, 'invalidTransition');
    assert.equal((await call('PUT', `${base}/${lc.id}`, { status: 'used' })).status, 200);
    const after = (await call('GET', base)).body;
    assert.deepEqual(Object.fromEntries(after.couvert.map((c) => [c.devise, c.montant])), { EUR: C(10_000), USD: C(8_000) }, 'a guarantee that was used no longer covers');
  });

  test('nothing is booked: the operation’s figures do not move', async () => {
    const { call, op } = await setUp();
    const before = await t.prisma.finLedgerEntry.count();
    await call('POST', `/operations/${op.id}/banque`, { kind: 'advance_payment', bank: 'BEA', amount: C(10_000), currency: 'EUR' });
    assert.equal(await t.prisma.finLedgerEntry.count(), before);
  });
});
