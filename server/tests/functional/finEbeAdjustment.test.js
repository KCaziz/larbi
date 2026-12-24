import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// IND-0389 « EBITDA reconstitué » = EBE + restatements approved by another person. Default rules, point 28.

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
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const post = async (date, lines) => {
    const e = await call('POST', '/compta/ecritures', { journal: 'OD', date, label: 'Op', lines });
    assert.equal(e.status, 201, JSON.stringify(e.body));
    assert.equal((await call('POST', `/compta/ecritures/${e.body.ecriture.id}/valider`)).status, 200);
  };
  const addMember = async (role) => {
    const user = await t.adult();
    const invited = await call('POST', '/membres', { email: user.email, role });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user });
    return user;
  };
  return { owner, call, post, addMember };
}

const adjustment = (year, amount, extra = {}) => ({ year, label: 'Indemnité exceptionnelle', amount, justification: 'Non récurrente, versée une seule fois', ...extra });

describe('IND-0389 — the EBITDA reconstituted by the validated restatements', () => {
  test('without a validated entry the EBE is not computed, and the figure with it: never 0', async () => {
    const { call } = await setUp();
    const res = await call('GET', '/compta/retraitements-ebe?year=2026');
    assert.equal(res.status, 200);
    assert.equal(res.body.ebe, null);
    assert.equal(res.body.ebeReconstitue, null);
    assert.deepEqual(res.body.retraitements, []);
  });

  test('the only holder of the right to approve approves at once, and the line says nobody else saw it', async () => {
    const { call, post } = await setUp();
    await post('2026-03-10', [{ account: '512', debit: 1_000_000 }, { account: '706', credit: 1_000_000 }]);
    await post('2026-03-12', [{ account: '606', debit: 400_000 }, { account: '512', credit: 400_000 }]);
    const before = (await call('GET', '/compta/retraitements-ebe?year=2026')).body;
    assert.equal(before.ebe, 600_000);
    assert.equal(before.ebeReconstitue, 600_000);

    const made = await call('POST', '/compta/retraitements-ebe', adjustment(2026, 50_000));
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.equal(made.body.retraitement.status, 'approved');
    assert.equal(made.body.retraitement.selfApproved, true);
    const after = (await call('GET', '/compta/retraitements-ebe?year=2026')).body;
    assert.equal(after.totalApprouve, 50_000);
    assert.equal(after.ebeReconstitue, 650_000);
    // Another year is untouched.
    assert.equal((await call('GET', '/compta/retraitements-ebe?year=2025')).body.retraitements.length, 0);
  });

  test('with a second approver a restatement counts only once another person approves it; its author cannot', async () => {
    const { call, post, addMember } = await setUp();
    const manager = await addMember('finance_manager');
    await post('2026-03-10', [{ account: '512', debit: 1_000_000 }, { account: '706', credit: 1_000_000 }]);

    const made = await call('POST', '/compta/retraitements-ebe', adjustment(2026, -100_000));
    assert.equal(made.body.retraitement.status, 'proposed');
    const id = made.body.retraitement.id;
    let view = (await call('GET', '/compta/retraitements-ebe?year=2026')).body;
    assert.equal(view.enAttente, 1);
    assert.equal(view.ebeReconstitue, 1_000_000, 'a proposed restatement is not counted');

    const own = await call('POST', `/compta/retraitements-ebe/${id}/decision`, { decision: 'approve' });
    assert.equal(own.status, 403);
    assert.equal(own.body.error.details.reason, 'sameAuthor');

    const done = await call('POST', `/compta/retraitements-ebe/${id}/decision`, { decision: 'approve' }, manager);
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.retraitement.selfApproved, false);
    view = (await call('GET', '/compta/retraitements-ebe?year=2026')).body;
    assert.equal(view.totalApprouve, -100_000);
    assert.equal(view.ebeReconstitue, 900_000);
    assert.equal((await call('POST', `/compta/retraitements-ebe/${id}/decision`, { decision: 'reject' }, manager)).status, 409, 'decided once');

    const refused = await call('POST', '/compta/retraitements-ebe', adjustment(2026, 30_000, { label: 'Autre' }));
    assert.equal((await call('POST', `/compta/retraitements-ebe/${refused.body.retraitement.id}/decision`, { decision: 'reject' }, manager)).body.retraitement.status, 'rejected');
    assert.equal((await call('GET', '/compta/retraitements-ebe?year=2026')).body.ebeReconstitue, 900_000, 'a refused restatement is not counted');
  });

  test('a null amount, a missing reason and a person without the right on the books are refused', async () => {
    const { call, addMember } = await setUp();
    assert.equal((await call('POST', '/compta/retraitements-ebe', adjustment(2026, 0))).status, 400);
    assert.equal((await call('POST', '/compta/retraitements-ebe', { ...adjustment(2026, 10), justification: '' })).status, 400);
    const collaborator = await addMember('collaborator');
    assert.equal((await call('POST', '/compta/retraitements-ebe', adjustment(2026, 10), collaborator)).status, 403);
    const stranger = await t.adult();
    assert.equal((await call('GET', '/compta/retraitements-ebe?year=2026', undefined, stranger)).status, 404);
  });

  test('the dashboard of a PME shows the reconstituted EBITDA next to the EBE', async () => {
    const { call, post } = await setUp();
    const year = new Date().getUTCFullYear();
    await post(`${year}-01-10`, [{ account: '512', debit: 800_000 }, { account: '706', credit: 800_000 }]);
    await call('POST', '/compta/retraitements-ebe', adjustment(year, 25_000));
    const boards = (await call('GET', '/tableaux')).body.tableaux;
    const board = boards.find((b) => b.id === 'TDB-076');
    const plain = board.indicateurs.find((i) => i.cle === 'ebe');
    const rebuilt = board.indicateurs.find((i) => i.cle === 'ebe_reconstitue');
    assert.equal(plain.reponse.resultat, 800_000);
    assert.equal(rebuilt.reponse.resultat, 825_000);
    assert.equal(rebuilt.reponse.entrees_snapshot.retraitements_approuves, 1);
  });
});
