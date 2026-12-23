import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { correctionRate, entryGap, ledgerMeasures } from '../../src/services/finLedgerMeasures.service.js';

// R61-2 (2026-12-22) — the accounting measures (MES), worked by hand.

const line = (account, debit, credit) => ({ account, debit, credit });
const entries = [
  // A validated sale: 411 at 119 000 = 706 at 100 000 + 4457 at 19 000.
  { id: 'e1', status: 'validated', source: 'manual', sourceKey: null, lines: [line('411', 119_000, 0), line('706', 0, 100_000), line('4457', 0, 19_000)] },
  // Two automatic entries from two events.
  { id: 'e2', status: 'validated', source: 'auto', sourceKey: 'pay:1', lines: [line('512', 50_000, 0), line('411', 0, 50_000)] },
  { id: 'e3', status: 'validated', source: 'auto', sourceKey: 'pay:2', lines: [line('512', 20_000, 0), line('411', 0, 20_000)] },
  // A draft off by 500: does not count in the books, counts as unbalanced.
  { id: 'e4', status: 'draft', source: 'manual', sourceKey: null, lines: [line('606', 10_500, 0), line('401', 0, 10_000)] },
];

describe('R61-2 — accounting measures worked by hand', () => {
  test('gap of one entry (CAL-0211): 10 500 − 10 000 = 500; a balanced entry is 0', () => {
    assert.equal(entryGap(entries[3].lines, 'DZD').resultat, 500);
    assert.equal(entryGap(entries[0].lines, 'DZD').resultat, 0);
    assert.equal(entryGap(entries[0].lines, 'DZD').unite, 'DZD');
  });

  test('the validated books balance (CAL-0256); the unbalanced draft is counted apart', () => {
    const m = ledgerMeasures({ entries, currency: 'DZD' });
    assert.equal(m.equilibre.resultat, 0);
    assert.equal(m.equilibre.entrees.ecritures, 3);
    assert.equal(m.ecrituresDesequilibrees, 1);
  });

  test('automatic entries (CAL-0259): 2 entries, balanced, no event twice', () => {
    const m = ledgerMeasures({ entries, currency: 'DZD' }).automatiques;
    assert.deepEqual([m.resultat, m.entrees.ecritures, m.entrees.doublons], [0, 2, 0]);
  });

  test('mapping coverage (CAL-0255): 3 of 4 imported accounts mapped = 0,75', () => {
    const mappings = [{ account: '411' }, { account: '512' }, { account: '706' }, { account: null }];
    assert.equal(ledgerMeasures({ entries, mappings, currency: 'DZD' }).couverture.resultat, 0.75);
  });

  test('reconciliation gap (CAL-0215): the latest check, statement 70 500 − books 70 000 = 500', () => {
    const checks = [
      { account: '512', checkedAt: new Date('2026-11-30'), statementBalance: 60_000, bookBalance: 60_000 },
      { account: '512', checkedAt: new Date('2026-12-15'), statementBalance: 70_500, bookBalance: 70_000 },
    ];
    const m = ledgerMeasures({ entries, checks, currency: 'DZD' }).rapprochement;
    assert.deepEqual([m.resultat, m.entrees.date], [500, '2026-12-15']);
  });

  test('nothing recorded: not computed, with a reason, never 0', () => {
    const m = ledgerMeasures({ currency: 'DZD' });
    assert.deepEqual(
      [m.equilibre, m.automatiques, m.couverture, m.rapprochement].map((x) => [x.resultat, x.raison]),
      [
        [null, 'noEntry'],
        [null, 'noAutoEntry'],
        [null, 'noImport'],
        [null, 'noCheck'],
      ],
    );
  });

  test('correction rate (CAL-0262): 3 closed of 4 found = 0,75; none found is not computed', () => {
    const found = [{ status: 'closed' }, { status: 'closed' }, { status: 'closed' }, { status: 'open' }];
    assert.equal(correctionRate(found).resultat, 0.75);
    assert.deepEqual(correctionRate(found).entrees, { constatees: 4, corrigees: 3 });
    assert.deepEqual([correctionRate([]).resultat, correctionRate([]).raison], [null, 'noAnomaly']);
  });
});

// MES-0465 (R60-59): the overall check of the balance — balance gap, balance-sheet gap, depreciation, provisions.
describe('MES-0465 — contrôle d’ensemble de la balance', () => {
  test('balanced books with fixed assets and no depreciation: « to check »; with a depreciation: in order', async () => {
    const { balanceCheck, statements, trialBalance } = await import('../../src/services/finLedgerView.js');
    const entry = (date, lines) => ({ date, lines: lines.map(([account, debit, credit]) => ({ account, debit, credit })) });
    const entries = [
      entry('2026-03-01', [['218', 500_000, 0], ['512', 0, 500_000]]),
      entry('2026-03-10', [['512', 300_000, 0], ['706', 0, 300_000]]),
    ];
    const run = (list) => {
      const balance = trialBalance(list, {});
      return balanceCheck(balance, statements(balance), list, {});
    };
    const first = run(entries);
    assert.equal(first.etat, 'aVerifier');
    assert.deepEqual(first.controles.map((c) => [c.cle, c.etat]), [['balance', 'ok'], ['bilan', 'ok'], ['amortissements', 'aVerifier'], ['provisions', 'sansMouvement']]);
    const second = run([...entries, entry('2026-12-31', [['681', 100_000, 0], ['2818', 0, 100_000]])]);
    assert.equal(second.etat, 'ok');
    assert.equal(second.controles.find((c) => c.cle === 'amortissements').etat, 'ok');
    // A gap in the balance itself (an unbalanced line set): « ecart » with the amount.
    const broken = run([entry('2026-03-01', [['512', 1000, 0], ['706', 0, 900]])]);
    assert.equal(broken.etat, 'ecart');
    assert.deepEqual(broken.controles[0], { cle: 'balance', valeur: 100, etat: 'ecart' });
    assert.equal(run([]).etat, 'sansObjet', 'nothing validated: nothing to say');
  });
});
