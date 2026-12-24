import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R26 / R27 (2026-12-02): the client's remarks of test.txt and their follow-up.
//   - an invoice line draws its stock item, a purchase brings a lot in;
//   - the pro forma and the deposit invoice;
//   - the start-up's validation workshop, closed to the other publics;
//   - the startup being created: its creation steps, then the dashboard;
//   - import-export for the PME and the PMI;
//   - the requests under the law 18-07; the public regulatory watch.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
async function organisation(publicKey, name = 'Organisation') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { ...PRO, 'Idempotency-Key': randomUUID() }, json: { name, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const as = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, 'Idempotency-Key': randomUUID() }, json });
  return { owner, call, business: created.body.entreprise };
}
const day = () => new Date().toISOString();

describe('R26-04 — invoices, stock and margin', () => {
  test('a purchase brings a lot in, a sale draws it first in first out, an over-sale is refused', async () => {
    const { call } = await organisation('PUB-06');
    const item = await call('POST', '/stock/articles', { name: 'Chaise', unit: 'pièce' });
    assert.equal(item.status, 201, JSON.stringify(item.body));
    const itemId = item.body.article?.id ?? item.body.item?.id;
    const purchase = await call('POST', '/documents', { kind: 'purchase', number: 'F-FOUR-1', label: 'Achat chaises', issuedAt: day(), amountExcl: 1_000_000, taxAmount: 0, currency: 'DZD', stockEntry: { itemId, quantity: 10 } });
    assert.equal(purchase.status, 201, JSON.stringify(purchase.body));
    const sale = await call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: day(), currency: 'DZD', taxAmount: 0, lines: [{ label: 'Chaise', quantity: 4, unitPrice: 250_000, itemId }] });
    assert.equal(sale.status, 201, JSON.stringify(sale.body));
    assert.equal(sale.body.document.costExcl, 400_000, 'the cost of the four chairs drawn from the lot');
    const stock = (await call('GET', '/stock')).body.articles.find((a) => a.id === itemId);
    assert.equal(Number(stock.quantite), 6);
    const tooMuch = await call('POST', '/documents', { kind: 'sale', label: 'Trop', issuedAt: day(), currency: 'DZD', taxAmount: 0, lines: [{ label: 'Chaise', quantity: 50, unitPrice: 250_000, itemId }] });
    assert.equal(tooMuch.status, 422);
    assert.equal(tooMuch.body.error.details.reason, 'notEnoughStock');
  });

  test('a pro forma accepted, a deposit invoiced, the final invoice deducts it', async () => {
    const { call } = await organisation('PUB-06');
    const contact = await call('POST', '/tiers', { kind: 'client', name: 'Acheteur' });
    const contactId = contact.body.tiers?.id ?? contact.body.contact?.id;
    const pf = await call('POST', '/documents', { kind: 'sale', docType: 'proforma', contactId, label: 'Pro forma', issuedAt: day(), currency: 'DZD', taxAmount: 190_000, lines: [{ label: 'Prestation', quantity: 1, unitPrice: 1_000_000 }] });
    assert.equal(pf.status, 201, JSON.stringify(pf.body));
    assert.match(pf.body.document.number, /^PF-/);
    const id = pf.body.document.id;
    assert.equal((await call('POST', `/documents/${id}/acompte`, { amountExcl: 300_000 })).body.error?.details?.reason, 'quoteNotAccepted');
    assert.equal((await call('POST', `/documents/${id}/accepter`, {})).status, 200);
    const deposit = await call('POST', `/documents/${id}/acompte`, { amountExcl: 300_000 });
    assert.equal(deposit.status, 201, JSON.stringify(deposit.body));
    assert.equal((await call('POST', `/documents/${id}/acompte`, { amountExcl: 900_000 })).body.error?.details?.reason, 'depositExceedsQuote');
    const final = await call('POST', `/documents/${id}/facturer`, {});
    assert.equal(final.status, 201, JSON.stringify(final.body));
    assert.equal(final.body.document.amountExcl, 700_000);
    assert.equal(final.body.document.taxAmount, 133_000, 'the VAT deducted in proportion');
  });

  test('RGL-0011 (24/12): a deposit received before the final invoice settles the deposit only, never the final invoice', async () => {
    const { call } = await organisation('PUB-06');
    const contact = await call('POST', '/tiers', { kind: 'client', name: 'Acheteur' });
    const contactId = contact.body.tiers?.id ?? contact.body.contact?.id;
    const pf = await call('POST', '/documents', { kind: 'sale', docType: 'proforma', contactId, label: 'Pro forma', issuedAt: day(), currency: 'DZD', taxAmount: 0, lines: [{ label: 'Prestation', quantity: 1, unitPrice: 1_000_000 }] });
    const id = pf.body.document.id;
    await call('POST', `/documents/${id}/accepter`, {});
    const deposit = (await call('POST', `/documents/${id}/acompte`, { amountExcl: 300_000, taxAmount: 0 })).body.document;
    assert.equal((await call('POST', `/documents/${deposit.id}/reglements`, { value: 300_000, currency: 'DZD', receivedAt: day() })).status, 201);
    const final = (await call('POST', `/documents/${id}/facturer`, {})).body.document;
    const list = (await call('GET', '/documents')).body.documents;
    const finalRow = list.find((d) => d.id === final.id);
    const depositRow = list.find((d) => d.id === deposit.id);
    assert.equal(depositRow.settlement?.state ?? depositRow.reglement?.state ?? depositRow.paymentState, 'paid', JSON.stringify(depositRow).slice(0, 300));
    // The final invoice owes the rest (1 000 000 − 300 000), and no payment is attached to it: the deposit was never
    // turned into a settlement of the final invoice.
    assert.equal(final.amountExcl, 700_000);
    const finalState = finalRow.settlement?.state ?? finalRow.reglement?.state ?? finalRow.paymentState;
    assert.ok(['unpaid', undefined].includes(finalState) || finalRow.state === 'draft', JSON.stringify(finalRow).slice(0, 300));
    // Paying the deposit's amount again on the final invoice is a real payment of the rest, not refused as « already paid ».
    if (finalRow.state === 'draft') await call('POST', `/documents/${final.id}/emettre`, {});
    assert.equal((await call('POST', `/documents/${final.id}/reglements`, { value: 700_000, currency: 'DZD', receivedAt: day() })).status, 201);
    assert.equal((await call('POST', `/documents/${final.id}/reglements`, { value: 1, currency: 'DZD', receivedAt: day() })).body.error?.details?.reason, 'overpayment');
  });
});

describe('R26-10 / R27-02 — the startup: validation workshop and creation path', () => {
  test('a hypothesis is concluded only with what the test showed; other publics have no workshop', async () => {
    const { call } = await organisation('PUB-04');
    const h = await call('POST', '/validation/hypotheses', { kind: 'probleme', statement: 'Les commerçants perdent du temps', test: '15 entretiens', criterion: '10 sur 15' });
    assert.equal(h.status, 201);
    const id = h.body.hypothese.id;
    assert.equal((await call('PUT', `/validation/hypotheses/${id}`, { status: 'validee' })).body.error.details.reason, 'resultRequired');
    assert.equal((await call('PUT', `/validation/hypotheses/${id}`, { status: 'validee', result: '12 sur 15' })).status, 200);
    const board = (await call('GET', '/validation')).body;
    assert.equal(board.indicateurs.testees, 1);
    assert.equal(board.indicateurs.tauxTestees, 1);

    const pme = await organisation('PUB-06');
    const refused = await pme.call('GET', '/validation');
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'moduleNotForPublic');
  });

  test('a startup being created follows its steps first, then becomes an operating startup', async () => {
    const { call, owner } = await organisation('PUB-03', 'Mon projet');
    let path = (await call('GET', '/creation')).body;
    assert.equal(path.enCreation, true);
    assert.equal(path.faites, 0);
    assert.equal(path.total, 11, 'the label is optional');
    assert.equal((await call('POST', '/creation/terminer', {})).body.error.details.reason, 'creationStepsLeft');
    // The counted steps are not ticked by hand.
    assert.equal((await call('PUT', '/creation/etapes/registre', { done: true })).body.error.details.reason, 'stepCounted');
    for (const key of ['idee', 'marche', 'plan', 'financement', 'statuts', 'banque', 'affiliation']) {
      assert.equal((await call('PUT', `/creation/etapes/${key}`, { done: true })).status, 200);
    }
    for (let i = 0; i < 3; i += 1) {
      const h = (await call('POST', '/validation/hypotheses', { kind: 'marche', statement: `Hypothèse numéro ${i}` })).body.hypothese;
      await call('PUT', `/validation/hypotheses/${h.id}`, { status: i ? 'invalidee' : 'validee', result: 'Ce que le test a montré' });
    }
    const current = (await call('GET', '')).body.entreprise;
    const fiche = await t.request('PUT', '/fin/entreprise', {
      user: owner,
      headers: { ...PRO, 'X-Organisation': current.id, 'If-Match': String(current.version) },
      json: { tradeRegister: '16/00-1234567B26', taxId: '001616012345678', statisticalId: '001616012345678' },
    });
    assert.equal(fiche.status, 200, JSON.stringify(fiche.body));
    path = (await call('GET', '/creation')).body;
    assert.equal(path.pret, true, JSON.stringify(path.steps.filter((s) => !s.done)));
    const done = await call('POST', '/creation/terminer', {});
    assert.equal(done.status, 200);
    const after = (await call('GET', '')).body.entreprise;
    assert.equal(after.publicKey, 'PUB-04');
    assert.ok(after.createdAsStartupAt);
    assert.equal((await call('POST', '/creation/terminer', {})).body.error.details.reason, 'notInCreation');
  });

  test('registering as a startup being created opens the startup-in-creation public', async () => {
    const owner = await t.adult({ accountType: 'startup-creation' });
    const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { ...PRO, 'Idempotency-Key': randomUUID() }, json: { name: 'Idée', currency: 'DZD' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.entreprise.publicKey, 'PUB-03');
  });
});

describe('R27-01 — import-export for the PME and the PMI', () => {
  test('a PME and a PMI open international operations; a micro-enterprise does not', async () => {
    for (const publicKey of ['PUB-06', 'PUB-07']) {
      const { call } = await organisation(publicKey);
      const me = (await call('GET', '')).body;
      assert.ok(me.modules.includes('trade'), publicKey);
      const op = await call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR' });
      assert.equal(op.status, 201, `${publicKey} ${JSON.stringify(op.body)}`);
    }
    const micro = await organisation('PUB-05');
    const refused = await micro.call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR' });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'moduleNotForPublic');
  });
});

describe('R26-05 / R26-08 — law 18-07 requests and the public regulatory watch', () => {
  test('anyone sends a request and receives its reference; a signed-in person lists theirs', async () => {
    const sent = await t.request('POST', '/donnees/demandes', { json: { name: 'Amina B.', email: 'amina@test.local', kind: 'acces', message: 'Quelles données gardez-vous sur moi ?' } });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.match(sent.body.request.reference, /^DD-\d{4}-\d{4}$/);
    const user = await t.adult();
    await t.request('POST', '/donnees/demandes', { user, json: { name: 'Karim', email: user.email, kind: 'effacement', message: 'Merci d’effacer mon compte et mes données.' } });
    const mine = await t.request('GET', '/donnees/demandes', { user });
    assert.equal(mine.status, 200);
    assert.equal(JSON.stringify(mine.body).includes('effacement'), true);
    assert.equal((await t.request('GET', '/donnees/demandes')).status, 401);
  });

  test('the public regulatory watch answers without an account', async () => {
    const res = await t.request('GET', '/veille');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.rules));
  });
});

describe('R27-04 — each international solution is its own access', () => {
  const INTL = { 'X-Espace': 'international' };
  const create = (user, publicKey) => t.request('POST', '/fin/entreprise', { user, headers: { ...INTL, 'Idempotency-Key': randomUUID() }, json: { name: 'Org', currency: 'DZD', publicKey } });

  test('a diaspora account reaches the diaspora only; opening another solution is premium', async () => {
    const user = await t.adult({ accountType: 'diaspora', spaces: ['international'], solutions: ['PUB-10'] });
    assert.equal((await create(user, 'PUB-10')).status, 201);
    const closed = await create(user, 'PUB-08');
    assert.equal(closed.status, 403);
    assert.equal(closed.body.error.details.reason, 'solutionClosed');
    const refused = await t.request('POST', '/auth/espaces', { user, json: { space: 'international', solution: 'PUB-08' } });
    assert.equal(refused.body.error.details.reason, 'premiumRequired');
    assert.equal((await t.request('POST', '/auth/espaces', { user, json: { space: 'international' } })).body.error.details.reason, 'solutionRequired');
    const me = await t.request('GET', '/auth/me', { user });
    assert.deepEqual(me.body.user.solutions, ['PUB-10']);
  });

  test('a premium account opens another solution; an organisation of a closed solution is not reached', async () => {
    const owner = await t.adult({ spaces: ['international'], solutions: ['PUB-08'] });
    const org = (await create(owner, 'PUB-08')).body.entreprise;
    const premium = await t.adult({ accountType: 'diaspora', spaces: ['international'], solutions: ['PUB-10'], accessLevel: 'premium' });
    const opened = await t.request('POST', '/auth/espaces', { user: premium, json: { space: 'international', solution: 'PUB-09' } });
    assert.equal(opened.status, 201);
    assert.deepEqual(opened.body.user.solutions, ['PUB-09', 'PUB-10']);
    assert.equal((await create(premium, 'PUB-09')).status, 201);
    // A member whose account lost the solution no longer reaches its organisation.
    const member = await t.adult({ spaces: ['international'], solutions: ['PUB-10'] });
    await t.prisma.finOrganizationMember.create({ data: { businessId: org.id, userId: member.id, email: member.email, role: 'collaborator', status: 'active' } });
    const reached = await t.request('GET', '/fin/entreprise', { user: member, headers: { ...INTL, 'X-Organisation': org.id } });
    assert.equal(reached.status, 404);
  });
});

describe('R27-05 — the account type stays within the opened spaces', () => {
  test('switching to a type of a space or a solution not opened is refused; within them it is allowed', async () => {
    const user = await t.adult({ accountType: 'pme', spaces: ['professionnel'], solutions: null });
    // R29: within the space, only the type of a window that exists (an organisation of that public).
    assert.equal((await t.request('PATCH', '/auth/me', { user, json: { accountType: 'pmi' } })).status, 403);
    await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Usine', currency: 'DZD', publicKey: 'PUB-07' } });
    assert.equal((await t.request('PATCH', '/auth/me', { user, json: { accountType: 'pmi' } })).status, 200);
    const other = await t.request('PATCH', '/auth/me', { user, json: { accountType: 'diaspora' } });
    assert.equal(other.status, 403);
    assert.equal(other.body.error.details.reason, 'typeOtherSpace');
    const diaspora = await t.adult({ accountType: 'diaspora', spaces: ['international'], solutions: ['PUB-10'] });
    const solution = await t.request('PATCH', '/auth/me', { user: diaspora, json: { accountType: 'micro-importateur' } });
    assert.equal(solution.body.error.details.reason, 'typeOtherSpace');
  });
});
