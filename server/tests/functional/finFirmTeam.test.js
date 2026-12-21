import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PDF } from '../helpers/fixtures.js';

// 2026-12-21 — cabinets C9 (entry diagnostic), C10 (team and separation), C11 (end of engagement), C12 (proofs as files).

let t;
let prisma;
before(async () => {
  t = await boot();
  ({ prisma } = await import('../../src/config/prisma.js'));
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const firmPath = (space, rest = '') => `/fin/partenaire/espaces/${space.id}/cabinet${rest}`;
async function firm() {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Benali', kind: 'accounting' } })).body.espace;
  const people = {};
  for (const role of ['manager', 'member', 'expert']) {
    people[role] = await t.adult();
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: people[role].email, role } });
  }
  return { space, ...people };
}
async function company() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Atelier Kaci', currency: 'DZD', publicKey: 'PUB-06' } });
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id }, org: created.body.entreprise };
}
const mandate = async (c, f) =>
  (await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue 2026', consent: true, filing: true } })).body.mandat;
const upload = (bytes, fields) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), 'accuse.pdf');
  return form;
};

describe('C9 to C12 — the firm team, the diagnostic, the end of the engagement, the proofs', () => {
  test('C10 — the preparer, the reviewer and the expert are three people; only the manager sets them', async () => {
    const f = await firm();
    const c = await company();
    const m = await mandate(c, f);
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    const idOf = (user) => members.find((x) => x.email === user.email).id;
    const set = (user, json) => t.request('PUT', firmPath(f.space, `/clients/${m.id}`), { user, json });

    assert.equal((await set(f.manager, { assignedMemberId: idOf(f.member) })).status, 200);
    const same = await set(f.manager, { reviewerMemberId: idOf(f.expert), expertMemberId: idOf(f.expert) });
    assert.equal(same.status, 422);
    assert.equal(same.body.error.details.reason, 'separationRequired');
    const memberAsReviewer = await set(f.manager, { reviewerMemberId: idOf(f.manager), expertMemberId: idOf(f.expert), leadMemberId: idOf(f.manager) });
    assert.equal(memberAsReviewer.status, 200);
    assert.equal((await set(f.member, { backupMemberId: idOf(f.member) })).status, 403);
    const wrongExpert = await set(f.manager, { expertMemberId: idOf(f.member) });
    assert.equal(wrongExpert.status, 422);

    const row = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients[0];
    assert.equal(row.equipe.reviseur, idOf(f.manager));
    assert.equal(row.equipe.expert, idOf(f.expert));
    // The expert sees the file now that a seat is theirs.
    assert.equal((await t.request('GET', firmPath(f.space), { user: f.expert })).body.clients.length, 1);
  });

  test('C9 — the diagnostic lists what is held, and the firm confirms the regime', async () => {
    const f = await firm();
    const c = await company();
    const m = await mandate(c, f);
    const read = async () => {
      const r = await t.request('GET', firmPath(f.space, `/clients/${m.id}/diagnostic`), { user: f.manager });
      assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
      return r.body.diagnostic;
    };
    const before = await read();
    const by = (d, key) => d.controles.find((x) => x.key === key);
    assert.equal(by(before, 'regime').statut, 'manquant');
    assert.equal(by(before, 'balanceOuverture').statut, 'manquant');
    assert.equal(by(before, 'equilibre').statut, 'ok');
    // A member not on the team does not even see the file; a collaborator on it may not confirm the regime.
    assert.equal((await t.request('PUT', firmPath(f.space, `/clients/${m.id}`), { user: f.member, json: { confirmedRegime: 'reel' } })).status, 404);
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    await t.request('PUT', firmPath(f.space, `/clients/${m.id}`), { user: f.manager, json: { assignedMemberId: members.find((x) => x.email === f.member.email).id } });
    assert.equal((await t.request('PUT', firmPath(f.space, `/clients/${m.id}`), { user: f.member, json: { confirmedRegime: 'reel' } })).status, 403);
    assert.equal((await t.request('PUT', firmPath(f.space, `/clients/${m.id}`), { user: f.manager, json: { confirmedRegime: 'ifu' } })).status, 200);
    assert.equal(by(await read(), 'regime').statut, 'a_verifier', 'a regime different from the declared one is flagged');
  });

  test('C12 — a filing rests on a proof file; C11 — the end hands the dossier back and removes the rights', async () => {
    const f = await firm();
    const c = await company();
    const m = await mandate(c, f);
    // A closing file authorised, ready to be filed.
    await prisma.finClosingFile.create({ data: { businessId: c.org.id, year: 2025, status: 'autorise', cycles: [], payments: [] } });
    const noProof = await t.request('POST', '/fin/entreprise/cloture/2025/deposer', { user: c.owner, headers: c.as, json: { reference: 'DGI-2025-0042' } });
    assert.equal(noProof.status, 422);
    assert.equal(noProof.body.error.details.reason, 'filingProofRequired');
    const refused = await t.request('POST', '/fin/entreprise/cloture/2025/preuves', { user: c.owner, headers: c.as, form: upload(PDF, { kind: 'autre' }) });
    assert.equal(refused.status, 422);
    const added = await t.request('POST', '/fin/entreprise/cloture/2025/preuves', { user: c.owner, headers: c.as, form: upload(PDF, { kind: 'depot' }) });
    assert.equal(added.status, 201, JSON.stringify(added.body).slice(0, 300));
    const filed = await t.request('POST', '/fin/entreprise/cloture/2025/deposer', { user: c.owner, headers: c.as, json: { reference: 'DGI-2025-0042' } });
    assert.equal(filed.status, 200, JSON.stringify(filed.body).slice(0, 300));
    const closing = (await t.request('GET', '/fin/entreprise/cloture/2025', { user: c.owner, headers: c.as })).body.cloture;
    assert.equal(closing.statut, 'depose');
    assert.equal(closing.preuves.length, 1);
    assert.equal((await t.request('GET', `/fin/entreprise/cloture/2025/preuves/${closing.preuves[0].id}`, { user: c.owner, headers: c.as, raw: false })).status, 200);
    // The firm reads the same proof through its mandate; another firm member without the manager role cannot end it.
    assert.equal((await t.request('POST', firmPath(f.space, `/clients/${m.id}/fin-de-mission`), { user: f.member, json: {} })).status, 403);
    const ended = await t.request('POST', firmPath(f.space, `/clients/${m.id}/fin-de-mission`), { user: f.manager, json: { note: 'Fin de contrat' } });
    assert.equal(ended.status, 201, JSON.stringify(ended.body).slice(0, 300));
    assert.match(ended.body.remise.empreinte, /^[0-9a-f]{64}$/);
    assert.equal(ended.body.contenu.entreprise, 'Atelier Kaci');
    assert.equal(ended.body.contenu.clotures[0].annee, 2025);
    // The firm no longer holds the dossier: not in the portfolio, not readable; the hand-over is on the client's side.
    assert.equal((await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients.length, 0);
    assert.equal((await t.request('GET', firmPath(f.space, `/clients/${m.id}/diagnostic`), { user: f.manager })).status >= 400, true);
    const list = (await t.request('GET', '/fin/entreprise/cabinets/remises', { user: c.owner, headers: c.as })).body.remises;
    assert.equal(list.length, 1);
    const one = await t.request('GET', `/fin/entreprise/cabinets/remises/${list[0].id}`, { user: c.owner, headers: c.as });
    assert.equal(one.status, 200);
    assert.equal(one.body.remise.empreinte, ended.body.remise.empreinte);
    // A second end is impossible: the mandate is over.
    assert.equal((await t.request('POST', firmPath(f.space, `/clients/${m.id}/fin-de-mission`), { user: f.manager, json: {} })).status >= 400, true);
  });

  test('C4 — the same document is recognised by its reference, amount and date, whatever its file; C5 — a flagged entry blocks the closing until a validated piece is linked', async () => {
    const f = await firm();
    const c = await company();
    const m = await mandate(c, f);
    const deposit = (bytes, fields) => t.request('POST', `/fin/entreprise/cabinets/mandats/${m.id}/pieces`, { user: c.owner, headers: c.as, form: upload(Buffer.concat([PDF, Buffer.from(bytes)]), { period: '2026-11', kind: 'invoice', label: 'Facture SONELGAZ', ...fields }) });
    const identity = { reference: 'FA-2026-114', amount: '595000', documentDate: '2026-11-03' };
    const first = await deposit('scan 1', identity);
    assert.equal(first.status, 201, JSON.stringify(first.body).slice(0, 300));
    assert.equal(first.body.piece.amount, 595000);
    const again = await deposit('scan 2 (other file)', identity);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.details.reason, 'duplicatePiece');
    assert.equal((await deposit('scan 3', { ...identity, amount: '595001' })).status, 201, 'another amount: another document');
    assert.equal((await deposit('scan 4', { reference: 'FA-2026-114' })).status, 201, 'a reference alone proves nothing');
    assert.equal((await deposit('scan 5', { ...identity, duplicateReason: 'Duplicata demandé par la banque' })).status, 201);

    // C5: an entry flagged « justificatif requis » blocks the closing of its year.
    await prisma.finLedgerEntry.create({
      data: { businessId: c.org.id, journal: 'AC', number: 'AC-2025-0001', date: new Date('2025-06-10'), label: 'Achat fournitures', status: 'validated', source: 'manual', createdById: c.owner.id, lines: { create: [{ position: 1, account: '607', debit: 100000, credit: 0 }, { position: 2, account: '401', debit: 0, credit: 100000 }] } },
    });
    const blocking = async () => (await t.request('GET', '/fin/entreprise/cloture/2025', { user: c.owner, headers: c.as })).body.cloture.controle.blocking.map((b) => b.kind);
    assert.equal((await blocking()).includes('proofMissing'), false, 'nothing flagged, nothing blocked for it');
    const flag = (requis) => t.request('POST', firmPath(f.space, `/clients/${m.id}/justificatifs`), { user: f.manager, json: { number: 'AC-2025-0001', requis } });
    assert.equal((await flag(true)).status, 200);
    assert.equal((await blocking()).includes('proofMissing'), true);
    const pieceId = first.body.piece.id;
    const link = (number) => t.request('POST', firmPath(f.space, `/clients/${m.id}/justificatifs`), { user: f.manager, json: { pieceId, number } });
    assert.equal((await link('AC-2025-0001')).status, 409, 'only a validated piece justifies an entry');
    assert.equal((await t.request('PUT', firmPath(f.space, `/pieces/${pieceId}`), { user: f.manager, json: { decision: 'validated' } })).status, 200);
    assert.equal((await link('AC-9999-0000')).status, 404);
    const linked = await link('AC-2025-0001');
    assert.equal(linked.status, 200, JSON.stringify(linked.body).slice(0, 300));
    assert.equal(linked.body.ecriture.piecesValidees, 1);
    assert.equal((await blocking()).includes('proofMissing'), false, 'the validated piece lifts the block');
    assert.equal((await link(null)).status, 200);
    assert.equal((await blocking()).includes('proofMissing'), true, 'unlinked: blocked again');
  });

  test('C14 — the return follows the regime the firm confirmed; a G4 on an IFU is refused at the filing', async () => {
    const f = await firm();
    const c = await company(); // a PME: declared regime « reel »
    const m = await mandate(c, f);
    await prisma.finClosingFile.create({ data: { businessId: c.org.id, year: 2025, status: 'autorise', cycles: [], payments: [] } });
    const closing = async () => (await t.request('GET', '/fin/entreprise/cloture/2025', { user: c.owner, headers: c.as })).body.cloture;

    const before = await closing();
    assert.equal(before.declaration, 'G4');
    assert.equal(before.liasse.formulaire, 'G4');
    assert.ok(before.liasse.pieces.includes('tft') && before.liasse.conditionnelles.includes('era'));
    assert.ok(before.controle.warnings.some((w) => w.kind === 'regimeNotConfirmed'), 'a firm that never confirmed is told');

    // The firm confirms the IFU: the return, the liasse and the warning all follow.
    assert.equal((await t.request('PUT', firmPath(f.space, `/clients/${m.id}`), { user: f.manager, json: { confirmedRegime: 'ifu' } })).status, 200);
    const after = await closing();
    assert.equal(after.regime, 'ifu');
    assert.equal(after.declaration, 'G12bis');
    assert.equal(after.regimeDeclare, 'reel');
    assert.equal(after.regimeConfirme, 'ifu');
    assert.equal(after.liasse.sansG4, true);
    assert.ok(after.controle.warnings.some((w) => w.kind === 'regimeDiffers' && w.declared === 'reel' && w.confirmed === 'ifu'));

    const file = (declaration) => t.request('POST', '/fin/entreprise/cloture/2025/deposer', { user: c.owner, headers: c.as, json: { reference: 'DGI-2025-7', proof: 'Accusé Jibayatic n° 7', ...(declaration ? { declaration } : {}) } });
    const refused = await file('G4');
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error.details.reason, 'liasseNotForRegime');
    assert.deepEqual(refused.body.error.details.allowed, ['G12', 'G12bis']);
    assert.equal((await closing()).statut, 'autorise', 'a refused filing changes nothing');
    const ok = await file('G12');
    assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 300));
    assert.equal(ok.body.cloture.declaration, 'G12');
  });
});
