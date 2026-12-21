// 2026-12-12 — deleting an account erases the person's data, but never what
// belongs to others too: a shared space's common expenses, the accounting's
// payment orders, the forum's answers. Those are handed to an anonymous
// « Ancien membre » that holds nothing personal.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { boot } from '../helpers/server.js';

const PASSWORD = 'correct horse battery staple';
let t;
let a;
let b;
const api = (method, path, json, user = a) => t.request(method, path, { user, ...(json === undefined ? {} : { json }) });
const erase = (user) => api('POST', '/fin/confiance/suppression', { consent: true, currentPassword: PASSWORD, email: user.email }, user);

before(async () => {
  t = await boot({ subscribers: true });
});
beforeEach(async () => {
  await t.reset();
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  a = await t.adult({ name: 'Amel Exemple', passwordHash, finPublic: 'SAL', finCurrency: 'DZD', finOnboardedAt: new Date() });
  b = await t.adult({ name: 'Bilal', passwordHash, finPublic: 'SAL', finCurrency: 'DZD', finOnboardedAt: new Date() });
});
after(() => t.close());

async function sharedSpaceWithAnExpense() {
  const space = (await api('POST', '/fin/espaces', { kind: 'flatshare', label: 'Coloc', currency: 'DZD', displayName: 'Amel' })).body.space;
  const invite = await api('POST', `/fin/espaces/${space.id}/invitations`, { role: 'member' });
  await api('POST', '/fin/espaces/rejoindre', { token: invite.body.token }, b);
  const members = (await api('GET', `/fin/espaces/${space.id}/membres`)).body.membres;
  const mine = members.find((m) => m.isMe).id;
  const theirs = members.find((m) => !m.isMe).id;
  const expense = await api('POST', `/fin/espaces/${space.id}/depenses`, { label: 'Courses', value: 900000, occurredAt: new Date().toISOString(), splitMode: 'equal', payerId: mine, participants: [{ memberId: mine }, { memberId: theirs }] });
  assert.equal(expense.status, 201);
  return space;
}

test('the other member of a shared space keeps its common expenses, paid by « Ancien membre »', async () => {
  const space = await sharedSpaceWithAnExpense();
  assert.equal((await erase(a)).status, 200);
  assert.equal(await t.prisma.user.count({ where: { id: a.id } }), 0, 'the account is gone');

  const expenses = (await api('GET', `/fin/espaces/${space.id}/depenses`, undefined, b)).body;
  assert.equal(expenses.total, 1, 'the common expense is still there for Bilal');
  const members = (await api('GET', `/fin/espaces/${space.id}/membres`, undefined, b)).body.membres;
  assert.deepEqual(members.map((m) => m.name).sort(), ['Ancien membre', 'Bilal']);
  assert.equal((await api('GET', `/fin/espaces/${space.id}/soldes`, undefined, b)).status, 200);

  const successor = await t.prisma.user.findFirst({ where: { name: 'Ancien membre' } });
  assert.match(successor.email, /^ancien-membre-[0-9a-f-]+@fincludia\.invalid$/, 'nothing of the person: not their e-mail');
  assert.equal(successor.status, 'suspended');
  assert.equal(successor.passwordHash, '!', 'no password opens it');
  const listed = (await t.request('GET', '/admin/users?limit=100', { user: await t.admin() })).body;
  assert.ok(!JSON.stringify(listed).includes('fincludia.invalid'), 'it is not listed among the accounts to administer');
});

test('a space where the person was alone goes with them', async () => {
  const space = (await api('POST', '/fin/espaces', { kind: 'flatshare', label: 'Seule', currency: 'DZD', displayName: 'Amel' })).body.space;
  assert.equal((await erase(a)).status, 200);
  assert.equal(await t.prisma.finSpace.count({ where: { id: space.id } }), 0);
  assert.equal(await t.prisma.user.count({ where: { name: 'Ancien membre' } }), 0, 'no successor when nothing is shared');
});

test('someone who paid can delete their account; the payment stays for the accounting, anonymous', async () => {
  const offer = await t.prisma.paymentOffer.create({ data: { name: 'Premium', amount: 100000, currency: 'DZD' } });
  const order = await t.prisma.paymentOrder.create({ data: { userId: a.id, offerId: offer.id, amount: 100000, currency: 'DZD', accessLevel: 'premium', provider: 'fake', status: 'paid', paidAt: new Date() } });
  assert.equal((await erase(a)).status, 200, 'the payment no longer blocks the deletion');
  assert.equal(await t.prisma.user.count({ where: { id: a.id } }), 0);
  const kept = await t.prisma.paymentOrder.findUnique({ where: { id: order.id }, include: { user: true } });
  assert.equal(kept.amount, 100000);
  assert.equal(kept.user.name, 'Ancien membre');
});

// SRV-0150 (2026-12-23): the regulatory bulletin subscription and the history of its consents go with the person.
test('the subscription to the regulatory bulletin and its consent history are erased with the account', async () => {
  await t.prisma.finRegSubscription.create({ data: { userId: a.id, themes: ['fiscal'], email: true, consentAt: new Date() } });
  await t.prisma.consentEvent.create({ data: { channel: 'regwatch', subjectId: a.id, kind: 'given' } });
  await t.prisma.consentEvent.create({ data: { channel: 'regwatch', subjectId: b.id, kind: 'given' } });
  assert.equal((await erase(a)).status, 200);
  assert.equal(await t.prisma.finRegSubscription.count({ where: { userId: a.id } }), 0);
  assert.equal(await t.prisma.consentEvent.count({ where: { subjectId: a.id } }), 0);
  // Someone else's history is untouched.
  assert.equal(await t.prisma.consentEvent.count({ where: { subjectId: b.id } }), 1);
});
