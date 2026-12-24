import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt F3 (2026-12-22) — the carriers' and the insurers' light functions.
// F3a a carrier or forwarder invited on ONE shipment (no account, the link only): he sees the shipment and two documents, never
// a cost, a counterparty, a bank or a margin; he records the milestones and sends a proof; the link ends with the shipment.
// F3b the policy of an operation (expiry, claim). F3c the catalogue of covers, compared with an indicative premium, never an
// offer. F3d the official rates, with their licence and their age.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Import Oran', currency: 'DZD', publicKey: 'PUB-09' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const op = (await call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence', plannedAt: new Date(Date.now() + 20 * 86_400_000).toISOString() })).body;
  assert.ok(op.operation, JSON.stringify(op).slice(0, 300));
  return { owner, call, op: op.operation };
}

describe('F3a — a carrier invited on one shipment', () => {
  test('he sees the shipment only, records milestones and a proof; the link ends when the goods are received', async () => {
    const { call, op } = await setUp();
    const made = await call('POST', `/operations/${op.id}/transporteurs`, { role: 'forwarder', name: 'Transit Oran', organisation: 'TO SARL', validityDays: 30, consent: true });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 300));
    const { secret } = made.body;

    const opened = await t.request('GET', `/invites-expedition/${secret}`, {});
    assert.equal(opened.status, 200, JSON.stringify(opened.body).slice(0, 300));
    assert.equal(opened.body.expedition.reference, op.reference);
    assert.equal(opened.body.expedition.pays, 'ES');
    assert.deepEqual(opened.body.piecesDemandees.map((p) => p.type).sort(), ['packing_list', 'transport_document']);
    const text = JSON.stringify(opened.body);
    for (const forbidden of ['cout', 'marge', 'fournisseur', 'banque', 'contrepartie', 'invoice']) assert.ok(!text.toLowerCase().includes(forbidden), `the carrier must not see « ${forbidden} »`);

    const step = await t.request('POST', `/invites-expedition/${secret}/jalons`, { json: { milestone: 'pickup', occurredAt: day(0) } });
    assert.equal(step.status, 200, JSON.stringify(step.body).slice(0, 300));
    assert.equal(step.body.jalons.length, 1);
    const future = await t.request('POST', `/invites-expedition/${secret}/jalons`, { json: { milestone: 'departed', occurredAt: day(5) } });
    assert.equal(future.status, 422);
    assert.equal(future.body.error.details.reason, 'futureMilestone');

    const list = await call('GET', `/operations/${op.id}/transporteurs`);
    assert.equal(list.body.transporteurs[0].jalons.length, 1);

    // the shipment ends once the goods are received: the link answers 410
    await call('PUT', `/operations/${op.id}`, { status: 'cancelled' });
    const ended = await t.request('GET', `/invites-expedition/${secret}`, {});
    assert.equal(ended.status, 410);
  });

  test('a revoked link answers 410, a stranger cannot read the carriers, an unknown link answers 404', async () => {
    const { owner, call, op } = await setUp();
    const { secret } = (await call('POST', `/operations/${op.id}/transporteurs`, { role: 'carrier', name: 'Camions Est', validityDays: 30, consent: true })).body;
    const id = (await call('GET', `/operations/${op.id}/transporteurs`)).body.transporteurs[0].id;
    assert.equal((await call('DELETE', `/operations/${op.id}/transporteurs/${id}`)).status, 204);
    assert.equal((await t.request('GET', `/invites-expedition/${secret}`, {})).status, 410);
    assert.equal((await t.request('GET', '/invites-expedition/inconnu', {})).status, 404);
    const stranger = await t.adult();
    const denied = await t.request('GET', `/fin/entreprise/operations/${op.id}/transporteurs`, { user: stranger, headers: { 'X-Organisation': (await t.request('POST', '/fin/entreprise', { user: stranger, json: { name: 'Autre', currency: 'DZD', publicKey: 'PUB-09' } })).body.entreprise.id } });
    assert.equal(denied.status, 404);
    assert.ok(owner);
  });
});

describe('F3a — the proof a carrier sends', () => {
  test('the proof is stored, its fingerprint shown to the owner, who can open the file; a file is required', async () => {
    const { call, op } = await setUp();
    const { secret } = (await call('POST', `/operations/${op.id}/transporteurs`, { role: 'carrier', name: 'Camions Est', validityDays: 30, consent: true })).body;
    const missing = await t.request('POST', `/invites-expedition/${secret}/preuve`, { form: new FormData() });
    assert.equal(missing.status, 422, JSON.stringify(missing.body).slice(0, 200));
    const form = new FormData();
    form.append('note', 'Bon de livraison signé');
    form.append('file', new Blob(['%PDF-1.4 bon de livraison'], { type: 'application/pdf' }), 'bl.pdf');
    const sent = await t.request('POST', `/invites-expedition/${secret}/preuve`, { form });
    assert.equal(sent.status, 200, JSON.stringify(sent.body).slice(0, 300));
    assert.equal(sent.body.preuves.length, 1);
    const row = (await call('GET', `/operations/${op.id}/transporteurs`)).body.transporteurs[0];
    assert.equal(row.preuves.length, 1);
    assert.match(row.preuves[0].empreinte, /^[0-9a-f]{64}$/);
    const file = await call('GET', `/operations/${op.id}/transporteurs/${row.id}/preuves/${row.preuves[0].id}/fichier`);
    assert.equal(file.status, 200);
  });
});

describe('F3b — the policy of an operation', () => {
  test('a policy with its expiry; a past one and one ending before the planned date are flagged; a claim needs its note and amount', async () => {
    const { call, op } = await setUp();
    const good = await call('POST', `/operations/${op.id}/assurances`, { insurer: 'CAAT', policyNumber: 'P-100', coverage: 'Tous risques transport', insuredAmount: C(2_000_000), currency: 'DZD', expiresAt: day(90) });
    assert.equal(good.status, 201, JSON.stringify(good.body).slice(0, 300));
    const policy = good.body.assurance ?? good.body;
    assert.equal(policy.etat, 'valide');
    assert.deepEqual(policy.avertissements, []);

    const short = await call('POST', `/operations/${op.id}/assurances`, { insurer: 'SAA', policyNumber: 'P-200', coverage: 'Marchandises', expiresAt: day(5) });
    assert.ok((short.body.assurance ?? short.body).avertissements.includes('expiresBeforePlanned'));
    const past = await call('POST', `/operations/${op.id}/assurances`, { insurer: 'SAA', policyNumber: 'P-300', coverage: 'Marchandises', expiresAt: day(-3) });
    assert.equal((past.body.assurance ?? past.body).etat, 'expiree');
    const inverted = await call('POST', `/operations/${op.id}/assurances`, { insurer: 'SAA', policyNumber: 'P-400', coverage: 'Marchandises', startsAt: day(10), expiresAt: day(2) });
    assert.equal(inverted.status, 422);
    assert.equal(inverted.body.error.details.reason, 'datesOutOfOrder');

    const noNote = await call('PUT', `/operations/${op.id}/assurances/${policy.id}`, { claimStatus: 'declared' });
    assert.equal(noNote.body.error.details.reason, 'claimNoteRequired');
    const noAmount = await call('PUT', `/operations/${op.id}/assurances/${policy.id}`, { claimStatus: 'settled', claimNote: 'Avarie de conteneur' });
    assert.equal(noAmount.body.error.details.reason, 'claimAmountRequired');
    const settled = await call('PUT', `/operations/${op.id}/assurances/${policy.id}`, { claimStatus: 'settled', claimNote: 'Avarie de conteneur', claimAmount: C(150_000) });
    assert.equal(settled.status, 200, JSON.stringify(settled.body).slice(0, 300));
    assert.equal((settled.body.assurance ?? settled.body).sinistre.statut, 'settled');
  });
});

describe('F3c — the catalogue of covers, compared', () => {
  test('the administrator publishes covers; two are compared with an indicative premium; nothing is an offer; a request for a quote is kept', async () => {
    const { call, op } = await setUp();
    const admin = await t.adult({ name: 'Admin', role: 'admin' });
    const cover = (insurer, rate, guarantees) => ({ insurer, product: 'Marchandises transportées', guarantees, exclusions: ['Guerre'], premiumRate: rate, source: 'Conditions générales publiées', sourceDate: day(-10) });
    const a = await t.request('POST', '/admin/assurances/couvertures', { user: admin, json: cover('CAAT', 0.4, ['Incendie', 'Vol']) });
    assert.equal(a.status, 201, JSON.stringify(a.body).slice(0, 300));
    const b = await t.request('POST', '/admin/assurances/couvertures', { user: admin, json: cover('SAA', 0.25, ['Incendie', 'Avarie']) });
    const idA = (a.body.couverture ?? a.body).id;
    const idB = (b.body.couverture ?? b.body).id;

    const catalogue = await call('GET', '/assurances/catalogue');
    assert.equal(catalogue.body.couvertures.length, 2);
    assert.equal(catalogue.body.offreFerme, false);
    assert.equal(catalogue.body.venteAssurance, false);

    const compared = await call('POST', '/assurances/comparer', { coverIds: [idA, idB], insuredValue: C(1_000_000) });
    assert.equal(compared.status, 200, JSON.stringify(compared.body).slice(0, 300));
    const premium = (insurer) => compared.body.couvertures.find((c) => c.assureur === insurer).primeIndicative;
    assert.equal(premium('CAAT'), C(4000), '1 000 000 × 0,40 %');
    assert.equal(premium('SAA'), C(2500), '1 000 000 × 0,25 %');
    assert.equal(compared.body.meilleurs.primeIndicative, idB);
    assert.equal(compared.body.offreFerme, false);
    const without = await call('POST', '/assurances/comparer', { coverIds: [idA, idB] });
    assert.equal(without.body.couvertures[0].primeIndicative, null, 'no value, no premium — never 0');

    const unknown = await call('POST', '/assurances/comparer', { coverIds: [idA, 'inconnu'] });
    assert.equal(unknown.status, 404);
    assert.equal((await call('POST', '/assurances/comparer', { coverIds: [idA] })).status, 400);

    const quote = await call('POST', '/assurances/devis', { coverId: idA, operationId: op.id, insuredValue: C(1_000_000), currency: 'DZD' });
    assert.equal(quote.status, 201, JSON.stringify(quote.body).slice(0, 300));
    const mine = await call('GET', '/assurances/devis');
    assert.equal((mine.body.devis ?? mine.body).length, 1);
    const queue = await t.request('GET', '/admin/assurances/devis', { user: admin });
    assert.equal((queue.body.devis ?? queue.body).length, 1);
    const forbidden = await t.request('GET', '/admin/assurances/devis', { user: await t.adult() });
    assert.equal(forbidden.status, 403);
  });
});

describe('F3d — the official rates, with licence and age', () => {
  test('an import is all-or-nothing, keeps the licence, and an old rate is flagged stale', async () => {
    const admin = await t.adult({ name: 'Admin', role: 'admin' });
    const recent = new Date().toISOString();
    const old = new Date(Date.now() - 12 * 86_400_000).toISOString();
    const done = await t.request('POST', '/admin/fin/cours/import', { user: admin, json: { source: 'Banque d’Algérie', licence: 'Données publiques, reproduction autorisée', rates: [{ currency: 'EUR', rate: 150, referenceDate: recent }, { currency: 'USD', rate: 135, referenceDate: old }] } });
    assert.equal(done.status, 201, JSON.stringify(done.body).slice(0, 300));
    assert.equal(done.body.imported, 2);
    const rows = (await t.request('GET', '/admin/fin/cours', { user: admin })).body;
    const list = rows.cours ?? rows.currencies ?? rows;
    const pick = (code) => list.find((r) => r.currency === code);
    assert.equal(pick('EUR').stale, false);
    assert.equal(pick('USD').stale, true);
    assert.equal(pick('EUR').licence, 'Données publiques, reproduction autorisée');

    const listOf = async () => { const r = (await t.request('GET', '/admin/fin/cours', { user: admin })).body; return r.cours ?? r.currencies ?? r; };
    const gbpBefore = (await listOf()).find((r) => r.currency === 'GBP')?.rate ?? null;
    const bad = await t.request('POST', '/admin/fin/cours/import', { user: admin, json: { source: 'x', licence: 'y', rates: [{ currency: 'GBP', rate: 190, referenceDate: recent }, { currency: 'ZZZ', rate: 1, referenceDate: recent }] } });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.details.reason, 'unknownCurrency');
    assert.equal((await listOf()).find((r) => r.currency === 'GBP')?.rate ?? null, gbpBefore, 'nothing of a refused import is kept');
  });
});

describe('TST-00250 — the dispute dossier of an operation', () => {
  test('opened with its subject and claim, evidence of the operation only, followed, ended with its outcome and then frozen', async () => {
    const { call, op, owner } = await setUp();
    const base = `/operations/${op.id}/litiges`;
    const empty = (await call('GET', base)).body;
    assert.deepEqual([empty.litiges.length, empty.ouverts], [0, 0]);

    assert.equal((await call('POST', base, { kind: 'quality', subject: 'Pièces non conformes', amountClaimed: C(1_200) })).body.error.details.reason, 'currencyRequired', 'a claim states its currency');
    const foreign = '11111111-1111-4111-8111-111111111111';
    assert.equal((await call('POST', base, { kind: 'quality', subject: 'Pièces non conformes', pieceIds: [foreign] })).body.error.details.reason, 'pieceNotOfOperation');

    const opened = await call('POST', base, { kind: 'quality', subject: 'Pièces non conformes', amountClaimed: C(1_200), currency: 'EUR', note: 'Réclamation envoyée au fournisseur' });
    assert.equal(opened.status, 201, JSON.stringify(opened.body).slice(0, 300));
    const dispute = opened.body.litige;
    assert.deepEqual([dispute.statut, dispute.termine, dispute.suivi.length], ['open', false, 1]);
    assert.equal((await call('GET', base)).body.ouverts, 1);

    const step = await call('PUT', `${base}/${dispute.id}`, { status: 'negotiation', note: 'Avoir de 40 % proposé' });
    assert.equal(step.body.litige.statut, 'negotiation');
    assert.equal(step.body.litige.suivi.length, 3, 'the opening, the note and the change of status are all kept');

    assert.equal((await call('PUT', `${base}/${dispute.id}`, { status: 'resolved' })).body.error.details.reason, 'outcomeRequired', 'an end needs its outcome');
    assert.equal((await call('PUT', `${base}/${dispute.id}`, { settledAmount: C(480) })).body.error.details.reason, 'settledNeedsResolved');

    const ended = await call('PUT', `${base}/${dispute.id}`, { status: 'resolved', outcome: 'Avoir de 480 € accepté', settledAmount: C(480) });
    assert.equal(ended.status, 200, JSON.stringify(ended.body).slice(0, 300));
    assert.deepEqual([ended.body.litige.termine, ended.body.litige.montantRegle, Boolean(ended.body.litige.cloturéLe)], [true, C(480), true]);
    assert.equal((await call('GET', base)).body.ouverts, 0);
    assert.equal((await call('PUT', `${base}/${dispute.id}`, { note: 'Trop tard' })).body.error.details.reason, 'disputeEnded', 'a dispute that has ended is frozen');

    // Another organisation does not see it.
    const other = await t.adult();
    const otherOrg = await t.request('POST', '/fin/entreprise', { user: other, json: { name: 'Autre', currency: 'DZD', publicKey: 'PUB-09' } });
    const seen = await t.request('GET', `/fin/entreprise${base}`, { user: other, headers: { 'X-Organisation': otherOrg.body.entreprise.id } });
    assert.equal(seen.status, 404);
    assert.ok(owner);
  });
});
