import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { HOSTILE, PDF, PNG } from '../helpers/fixtures.js';

// 2026-12-20 — the firm RECEIVES its clients' files (complement 3, « 02 Espace cabinet » §02, §03, §05, §06 and
// « 03 Circuit de validation » §02): the client's question « les espaces comptables … pour recevoir des dossiers de
// leurs clients ». What the API allows, rule by rule — including the tests the document lists (§06): client A does
// not see B, an ended mandate closes everything, a duplicate import is stopped.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const firmPath = (space, rest = '') => `/fin/partenaire/espaces/${space.id}/cabinet${rest}`;
const form = (bytes, fields = {}, { name = 'facture.pdf', type = 'application/pdf' } = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  f.append('file', new Blob([bytes], { type }), name);
  return f;
};
// Another valid PDF (another fingerprint).
const PDF2 = Buffer.concat([PDF, Buffer.from('% autre pièce\n')]);

async function firm(name = 'Cabinet Benali') {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name, kind: 'accounting' } })).body.espace;
  const people = {};
  for (const role of ['manager', 'member']) {
    people[role] = await t.adult();
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: people[role].email, role } });
  }
  return { space, ...people };
}
async function company(name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey: 'PUB-06' } });
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id }, org: created.body.entreprise };
}
const giveMandate = async (c, f, scope = {}) =>
  (await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue 2026', consent: true, ...scope } })).body.mandat;

describe('C1 / C2 / C4 — the client sends files; the firm reads them', () => {
  test('a requested piece answered with its file; the firm opens it (journaled) and validates it', async () => {
    const f = await firm();
    const c = await company();
    const m = await giveMandate(c, f);
    const piece = (await t.request('POST', firmPath(f.space, '/pieces'), { user: f.manager, json: { mandateId: m.id, period: '2026-11', kind: 'bank', label: 'Relevé BNA novembre' } })).body.piece;

    const noFile = await t.request('POST', `/fin/entreprise/cabinets/pieces/${piece.id}/fichier`, { user: c.owner, headers: c.as, form: (() => { const x = new FormData(); x.append('answer', 'ci-joint'); return x; })() });
    assert.equal(noFile.body.error.details.reason, 'fileRequired');
    const hostile = HOSTILE['ZIP renamed to .pdf'];
    const refused = await t.request('POST', `/fin/entreprise/cabinets/pieces/${piece.id}/fichier`, { user: c.owner, headers: c.as, form: form(hostile.bytes, {}, { name: hostile.name, type: hostile.type }) });
    assert.ok(refused.status >= 400 && refused.status < 500, 'a file that is not a PDF or an image is refused by its content');

    const answered = await t.request('POST', `/fin/entreprise/cabinets/pieces/${piece.id}/fichier`, { user: c.owner, headers: c.as, form: form(PDF, { answer: 'Relevé complet' }) });
    assert.equal(answered.status, 201, JSON.stringify(answered.body).slice(0, 300));
    assert.equal(answered.body.piece.status, 'provided');
    assert.ok(answered.body.piece.vaultDocId, 'the file is a document of the client’s vault');

    const read = await t.request('GET', firmPath(f.space, `/pieces/${piece.id}/fichier`), { user: f.manager, raw: false });
    assert.equal(read.status, 200);
    assert.match(read.headers.get('content-type'), /pdf/);
    const journal = await t.request('GET', '/fin/entreprise/journal', { user: c.owner, headers: c.as });
    assert.ok(JSON.stringify(journal.body).includes('firm.piece.read'), 'the client sees that its firm opened the file');
    assert.equal((await t.request('PUT', firmPath(f.space, `/pieces/${piece.id}`), { user: f.manager, json: { decision: 'validated' } })).body.piece.status, 'validated');
    // The client reads its own file too.
    assert.equal((await t.request('GET', `/fin/entreprise/cabinets/pieces/${piece.id}/fichier`, { user: c.owner, headers: c.as })).status, 200);
  });

  test('a piece deposited unprompted; the same file twice is stopped unless a reason is given', async () => {
    const f = await firm();
    const c = await company();
    const m = await giveMandate(c, f);
    const deposit = (bytes, fields) => t.request('POST', `/fin/entreprise/cabinets/mandats/${m.id}/pieces`, { user: c.owner, headers: c.as, form: form(bytes, { period: '2026-11', kind: 'invoice', label: 'Facture fournisseur SONELGAZ', ...fields }) });
    const first = await deposit(PDF);
    assert.equal(first.status, 201, JSON.stringify(first.body).slice(0, 300));
    assert.deepEqual([first.body.piece.origin, first.body.piece.status], ['client', 'provided']);
    const again = await deposit(PDF);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.details.reason, 'duplicatePiece');
    assert.equal(again.body.error.details.document.titre, 'Facture fournisseur SONELGAZ');
    const kept = await deposit(PDF, { duplicateReason: 'Duplicata demandé par la banque' });
    assert.equal(kept.status, 201);
    assert.equal(kept.body.piece.duplicateReason, 'Duplicata demandé par la banque');
    assert.equal((await deposit(PDF2)).status, 201, 'another file goes through');
    const bad = await t.request('POST', `/fin/entreprise/cabinets/mandats/${m.id}/pieces`, { user: c.owner, headers: c.as, form: form(PDF2, { period: '2026-13', kind: 'invoice', label: 'x' }) });
    assert.equal(bad.status, 422);

    // The firm sees the deposited pieces, to check.
    const pieces = (await t.request('GET', firmPath(f.space, `/pieces?mandateId=${m.id}`), { user: f.manager })).body.pieces;
    assert.equal(pieces.filter((p) => p.origin === 'client' && p.status === 'provided').length, 3);
  });

  test('without the « documents » scope, nothing is deposited nor read; an ended mandate closes the files', async () => {
    const f = await firm();
    const c = await company();
    const m = await giveMandate(c, f, { documents: false, finance: true });
    const refused = await t.request('POST', `/fin/entreprise/cabinets/mandats/${m.id}/pieces`, { user: c.owner, headers: c.as, form: form(PDF, { period: '2026-11', kind: 'invoice', label: 'Facture' }) });
    assert.equal(refused.body.error.details.reason, 'scopeMissing');

    const c2 = await company('Menuiserie Amrani');
    const m2 = await giveMandate(c2, f);
    const piece = (await t.request('POST', `/fin/entreprise/cabinets/mandats/${m2.id}/pieces`, { user: c2.owner, headers: c2.as, form: form(PDF, { period: '2026-11', kind: 'invoice', label: 'Facture' }) })).body.piece;
    // Client A does not reach B's piece.
    assert.equal((await t.request('GET', `/fin/entreprise/cabinets/pieces/${piece.id}/fichier`, { user: c.owner, headers: c.as })).status, 404);
    await t.request('DELETE', `/fin/entreprise/cabinets/mandats/${m2.id}`, { user: c2.owner, headers: c2.as });
    assert.equal((await t.request('GET', firmPath(f.space, `/pieces/${piece.id}/fichier`), { user: f.manager })).status, 404, 'a revoked mandate: the file is gone for the firm');
  });
});

describe('C3 — the firm reads the client’s vault through its mandate', () => {
  test('current, non-confidential documents only; each opening journaled', async () => {
    const f = await firm();
    const c = await company();
    const m = await giveMandate(c, f);
    const mk = async (json) => (await t.request('POST', '/fin/entreprise/coffre', { user: c.owner, headers: c.as, json })).body.document;
    const statuts = await mk({ type: 'juridique', titre: 'Statuts SARL' });
    await t.request('POST', `/fin/entreprise/coffre/${statuts.id}/fichier`, { user: c.owner, headers: c.as, form: form(PDF) });
    await mk({ type: 'rh', titre: 'Contrat du gérant', confidentiel: true });
    const docs = (await t.request('GET', firmPath(f.space, `/clients/${m.id}/coffre`), { user: f.manager })).body.documents;
    assert.deepEqual(docs.map((d) => d.titre), ['Statuts SARL'], 'the confidential document is never shown');
    assert.equal((await t.request('GET', firmPath(f.space, `/clients/${m.id}/coffre/${statuts.id}/fichier`), { user: f.manager })).status, 200);
    const journal = await t.request('GET', '/fin/entreprise/journal', { user: c.owner, headers: c.as });
    assert.ok(JSON.stringify(journal.body).includes('firm.vault.read'));
    // A collaborator not assigned to this client sees nothing.
    assert.equal((await t.request('GET', firmPath(f.space, `/clients/${m.id}/coffre`), { user: f.member })).status, 404);
  });
});

describe('C6 / C7 — the firm invites a client; one thread per mandate', () => {
  test('nothing is readable before the client accepts and gives the mandate itself', async () => {
    const f = await firm();
    const c = await company();
    const sent = await t.request('POST', firmPath(f.space, '/invitations'), { user: f.manager, json: { email: c.owner.email.toUpperCase(), entityName: 'Atelier Kaci', mission: 'Tenue comptable 2027' } });
    assert.equal(sent.status, 201, JSON.stringify(sent.body).slice(0, 200));
    assert.equal((await t.request('POST', firmPath(f.space, '/invitations'), { user: f.member, json: { email: 'x@example.com', entityName: 'X', mission: 'Y' } })).status, 403, 'a collaborator does not invite');
    assert.equal((await t.request('POST', firmPath(f.space, '/invitations'), { user: f.manager, json: { email: c.owner.email, entityName: 'Atelier Kaci', mission: 'Bis' } })).body.error.details.reason, 'invitationExists');
    // Before the answer, the firm has no client.
    assert.equal((await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients.length, 0);

    const mine = (await t.request('GET', '/fin/entreprise/cabinets/invitations', { user: c.owner, headers: c.as })).body.invitations;
    assert.deepEqual(mine.map((i) => [i.cabinet.name, i.mission]), [['Cabinet Benali', 'Tenue comptable 2027']]);
    // 27/12: the invited account is told at once, and can read its invitations from any space it has.
    const told = (await t.request('GET', '/fin/notifications', { user: c.owner })).body.notifications.filter((x) => x.type === 'firm_invitation');
    assert.deepEqual(told.map((x) => [x.params.cabinet, x.params.entity, x.link]), [['Cabinet Benali', 'Atelier Kaci', '/mes-espaces']]);
    assert.equal((await t.request('GET', '/fin/entreprise/cabinets/invitations', { user: f.member })).status, 200, 'an account of the firm space alone may read its list');
    const stranger = await t.adult();
    assert.equal((await t.request('POST', `/fin/entreprise/cabinets/invitations/${mine[0].id}/accepter`, { user: stranger, headers: c.as, json: { consent: true } })).status, 404, 'a stranger to the organisation does not even see it');
    const accepted = await t.request('POST', `/fin/entreprise/cabinets/invitations/${mine[0].id}/accepter`, { user: c.owner, headers: c.as, json: { documents: true, finance: true, consent: true } });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body).slice(0, 300));
    assert.equal(accepted.body.invitation.statut, 'accepted');
    const clients = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients;
    assert.equal(clients.length, 1);
    const mandateId = accepted.body.invitation.mandat;

    // The thread: the client writes, the firm answers; the history stays in order.
    assert.equal((await t.request('POST', `/fin/entreprise/cabinets/mandats/${mandateId}/messages`, { user: c.owner, headers: c.as, json: { body: 'Bonjour, les relevés arrivent vendredi.' } })).status, 201);
    assert.equal((await t.request('POST', firmPath(f.space, `/clients/${mandateId}/messages`), { user: f.manager, json: { body: 'Merci, nous attendons aussi la facture SONELGAZ.' } })).status, 201);
    const thread = (await t.request('GET', `/fin/entreprise/cabinets/mandats/${mandateId}/messages`, { user: c.owner, headers: c.as })).body.messages;
    assert.deepEqual(thread.map((x) => x.cote), ['client', 'firm']);
    const other = await company('Autre');
    assert.equal((await t.request('GET', `/fin/entreprise/cabinets/mandats/${mandateId}/messages`, { user: other.owner, headers: other.as })).status, 404, 'another client never reads the thread');
  });

  test('a declined or cancelled invitation gives no access', async () => {
    const f = await firm();
    const c = await company();
    const inv = (await t.request('POST', firmPath(f.space, '/invitations'), { user: f.manager, json: { email: c.owner.email, entityName: 'Atelier', mission: 'Révision' } })).body.invitation;
    assert.equal((await t.request('POST', `/fin/entreprise/cabinets/invitations/${inv.id}/refuser`, { user: c.owner, headers: c.as, json: {} })).body.invitation.statut, 'declined');
    assert.equal((await t.request('POST', `/fin/entreprise/cabinets/invitations/${inv.id}/accepter`, { user: c.owner, headers: c.as, json: { consent: true } })).body.error.details.reason, 'invalidTransition');
    const inv2 = (await t.request('POST', firmPath(f.space, '/invitations'), { user: f.manager, json: { email: c.owner.email, entityName: 'Atelier', mission: 'Révision' } })).body.invitation;
    assert.equal((await t.request('DELETE', firmPath(f.space, `/invitations/${inv2.id}`), { user: f.manager })).body.invitation.statut, 'cancelled');
    assert.equal((await t.request('GET', '/fin/entreprise/cabinets/invitations', { user: c.owner, headers: c.as })).body.invitations.length, 0);
    assert.equal((await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients.length, 0);
  });
});

describe('C13 — the engagement letter', () => {
  test('attached to the mandate by the holder, kept in the vault as a contract', async () => {
    const f = await firm();
    const c = await company();
    const m = await giveMandate(c, f);
    const done = await t.request('POST', `/fin/entreprise/cabinets/mandats/${m.id}/lettre-de-mission`, { user: c.owner, headers: c.as, form: form(PNG, {}, { name: 'lettre.png', type: 'image/png' }) });
    assert.equal(done.status, 201, JSON.stringify(done.body).slice(0, 300));
    assert.ok(done.body.mandat.engagementDocId);
    const vault = (await t.request('GET', '/fin/entreprise/coffre', { user: c.owner, headers: c.as })).body.documents;
    assert.ok(vault.some((d) => d.type === 'contrat' && d.titre.startsWith('Lettre de mission')));
  });
});

describe('C16 — a file belongs to the mandated firm alone; an expired mandate closes everything', () => {
  test('another firm cannot open a deposited file; a mandate whose end is past gives no access', async () => {
    const f = await firm('Cabinet Benali');
    const other = await firm('Cabinet Rahmani');
    const c = await company();
    const m = await giveMandate(c, f);
    const piece = (await t.request('POST', `/fin/entreprise/cabinets/mandats/${m.id}/pieces`, { user: c.owner, headers: c.as, form: form(PDF, { period: '2026-11', kind: 'invoice', label: 'Facture' }) })).body.piece;
    assert.equal((await t.request('GET', firmPath(f.space, `/pieces/${piece.id}/fichier`), { user: f.manager })).status, 200, 'the mandated firm opens it');
    assert.equal((await t.request('GET', firmPath(other.space, `/pieces/${piece.id}/fichier`), { user: other.manager })).status, 404, 'another firm cannot, even as its manager');
    assert.equal((await t.request('GET', firmPath(f.space, `/pieces/${piece.id}/fichier`), { user: other.manager })).status >= 400, true, 'nor a person who is not of this firm');

    const c2 = await company('Menuiserie Amrani');
    const past = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c2.owner, headers: c2.as, json: { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue 2026', consent: true, startsAt: '2026-01-01', endsAt: '2026-06-01' } });
    assert.equal(past.status, 201, JSON.stringify(past.body).slice(0, 200));
    const deposit = await t.request('POST', `/fin/entreprise/cabinets/mandats/${past.body.mandat.id}/pieces`, { user: c2.owner, headers: c2.as, form: form(PDF2, { period: '2026-11', kind: 'invoice', label: 'Facture' }) });
    assert.ok(deposit.status >= 400 && deposit.status < 500, 'an expired mandate takes no deposit');
    const portfolio = (await t.request('GET', firmPath(f.space), { user: f.manager })).body;
    assert.equal(JSON.stringify(portfolio).includes('Atelier Kaci'), true, 'the active client is in the portfolio');
    assert.equal(JSON.stringify(portfolio).includes('Menuiserie Amrani'), false, 'and the client is gone from the firm’s portfolio');
  });
});
