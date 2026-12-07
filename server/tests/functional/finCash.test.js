import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0073 (2026-12-07): tenir la caisse (Micro-entreprises).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-05') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, call, ok };
}

describe('ECR-0073 — the cash register', () => {
  test('gap = counted − (opening + in − out); explained to close; closed: only a reversal; next opening proposed', async () => {
    const { ok, call } = await setUp();
    const day = (await ok('POST', '/caisse/jours', { jour: '2026-12-07', soldeOuverture: 1_000_000 })).jour;
    assert.equal((await call('POST', '/caisse/jours', { jour: '2026-12-08', soldeOuverture: 0 })).body.error.details.reason, 'cashDayOpen');
    await ok('POST', `/caisse/jours/${day.id}/operations`, { sens: 'entree', montant: 500_000, libelle: 'Ventes comptoir' });
    const after = (await ok('POST', `/caisse/jours/${day.id}/operations`, { sens: 'sortie', montant: 200_000, libelle: 'Fournitures' })).jour;
    assert.equal(after.theorique, 1_300_000);

    const noNote = await call('POST', `/caisse/jours/${day.id}/cloturer`, { soldeCompte: 1_250_000, version: after.version });
    assert.equal(noNote.body.error.details.reason, 'gapNoteRequired');
    const closed = (await ok('POST', `/caisse/jours/${day.id}/cloturer`, { soldeCompte: 1_250_000, explication: 'Monnaie rendue en trop', version: after.version })).jour;
    assert.equal(closed.ecart, -50_000);
    assert.equal(closed.aExaminer, false, 'under the 1 000 DA tolerance');

    assert.equal((await call('POST', `/caisse/jours/${day.id}/operations`, { sens: 'entree', montant: 1, libelle: 'Oubli' })).body.error.details.reason, 'cashDayClosed');
    const supplies = closed.journal.find((e) => e.libelle === 'Fournitures');
    assert.equal((await call('POST', `/caisse/jours/${day.id}/operations`, { corrige: supplies.id })).body.error.details.reason, 'reasonRequired');
    const corrected = (await ok('POST', `/caisse/jours/${day.id}/operations`, { corrige: supplies.id, motif: 'Payées par carte, pas en espèces' })).jour;
    assert.equal(corrected.theorique, 1_500_000);
    assert.equal(corrected.ecart, -250_000);
    assert.equal((await call('POST', `/caisse/jours/${day.id}/operations`, { corrige: supplies.id, motif: 'Encore' })).body.error.details.reason, 'alreadyReversed');

    const board = await ok('GET', '/caisse');
    assert.equal(board.jourOuvert, null);
    assert.equal(board.ouvertureProposee, 1_250_000);
    assert.equal(board.ecarts.length, 1);
  });

  test('a gap above the tolerance notifies the owner', async () => {
    const { ok, owner } = await setUp();
    const day = (await ok('POST', '/caisse/jours', { jour: '2026-12-07', soldeOuverture: 0 })).jour;
    const closed = (await ok('POST', `/caisse/jours/${day.id}/cloturer`, { soldeCompte: 500_000, explication: 'Vente non saisie', version: day.version })).jour;
    assert.equal(closed.aExaminer, true);
    const notes = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'cash_gap' } });
    assert.equal(notes.length, 1);
  });

  test('the cash register belongs to the Micro-entreprise', async () => {
    const pme = await setUp('PUB-06');
    const refused = await pme.call('GET', '/caisse');
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'moduleNotForPublic');
  });
});
