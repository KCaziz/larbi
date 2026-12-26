import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the 24 cases GTY-F001 to GTY-F024 (T-176 to T-199) of the sheet « Recette » of the trade cahier.
// For each of the eight types of guarantee, three steps — before the issue (or the receipt), the follow-up of its
// validity, the closing — and each time the same scenario: the proof missing first (refused), then given (taken).
// A distinct guarantee per type, the branch in or out, a reduction or an extension only on its act, no release while a
// call is pending, and a counter-guarantee closed with the local act it backs (two acts).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const ready = async () => {
  const s = await tradeSetUp(t, { kind: 'export', name: 'Dossier garanties' });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit: 'RBE' })).status, 200);
  await tradeReady(t, s);
  return s;
};

// [type, first case number, direction]: the cahier lists them in this order, three cases each.
const TYPES = [
  ['bid', 176, 'issued'],
  ['advance', 179, 'received'],
  ['performance', 182, 'issued'],
  ['retention', 185, 'received'],
  ['payment', 188, 'issued'],
  ['customs_tax', 191, 'issued'],
  ['standby', 194, 'received'],
  ['counter', 197, 'received'],
];

describe('GTY — each type of guarantee, before its issue, in its validity, at its closing', () => {
  for (const [type, first, direction] of TYPES) {
    test(`${type} (T-${first}, T-${first + 1}, T-${first + 2})`, async () => {
      const s = await ready();
      const go = (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
      // A counter-guarantee backs a local act of its own.
      let local = null;
      if (type === 'counter') local = (await go('garanties', { direction: 'issued', type: 'performance', beneficiary: 'Client', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31' })).body.garantie;
      const g = (await go('garanties', { direction, type, beneficiary: 'Bénéficiaire', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31', ...(local ? { counterOfId: local.id } : {}) })).body.garantie;
      assert.deepEqual([g.type, g.sens, g.statut], [type, direction, 'draft'], `T-${first}: a distinct guarantee of its type and branch`);
      await go(`garanties/${g.id}/demande`);

      // T-first: before the issue — no act without the bank's reference and its proof.
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'issue' })).status, 400, `T-${first}: proof missing`);
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'issue', externalRef: `MT760-${type}`, docId: await s.proof('MT760') })).body.garantie.statut, 'issued', `T-${first}: proof given`);
      if (local) {
        await go(`garanties/${local.id}/demande`);
        await go(`garanties/${local.id}/actes`, { kind: 'issue', externalRef: 'LOC-1', docId: await s.proof() });
        assert.equal((await s.call('GET', s.base)).body.engagements.concordances.length, 1, `T-${first}: the two texts are compared`);
      }

      // T-first+1: the validity — an extension and a reduction only on their act.
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'extend', newExpiry: '2028-03-31' })).status, 400, `T-${first + 1}: proof missing`);
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'extend', newExpiry: '2028-03-31', externalRef: `MT767-${type}`, docId: await s.proof() })).body.garantie.expiration, '2028-03-31', `T-${first + 1}`);
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'reduce', amountDelta: 20_000, externalRef: `MT767-R-${type}`, docId: await s.proof() })).body.garantie.encours, 80_000);

      // T-first+2: the closing — never while a call is pending, then on its proof.
      const call = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 10_000, docId: await s.proof('Appel') })).body.garantie.appels[0];
      assert.equal(reason(await go(`garanties/${g.id}/actes`, { kind: 'release', externalRef: 'ML', docId: await s.proof() })), 'callPending', `T-${first + 2}: a call is pending`);
      await go(`appels/${call.id}/decision`, { decision: 'rejected', externalRef: 'REJ', docId: await s.proof() });
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'release' })).status, 400, `T-${first + 2}: proof missing`);
      assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'release', externalRef: `ML-${type}`, docId: await s.proof('Mainlevée') })).body.garantie.statut, 'released', `T-${first + 2}: proof given`);
      if (local) {
        await go(`garanties/${local.id}/actes`, { kind: 'release', externalRef: 'ML-LOC', docId: await s.proof('Mainlevée') });
        const all = (await s.call('GET', s.base)).body.engagements.garanties;
        assert.ok(all.every((x) => x.statut === 'released'), `T-${first + 2}: both acts extinguished`);
      }
    });
  }
});
