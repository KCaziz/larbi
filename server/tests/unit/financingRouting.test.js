import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orientNeed } from '../../src/services/finFinancingGuide.service.js';

// CAL-0293 (2026-12-24): the duration, the guarantee and the own funds weigh in the routing, not only the need.
const base = { need: 'capex', amount: 5_000_000_00, months: 60, annualRate: 0.08, available: [] };

test('without a guarantee, the families that ask for one are ranked after the others, with the reason', () => {
  const view = orientNeed({ ...base, guaranteeAvailable: false });
  const loan = view.familles.find((f) => f.cle === 'investmentLoan');
  assert.deepEqual(loan.avertissements.includes('guaranteeUnavailable'), true);
  assert.equal(loan.adaptee, false);
  assert.notEqual(view.familles[0].cle, 'investmentLoan');
  assert.ok(view.routage.criteres.includes('guarantee'));
});

test('a short duration does not suit an investment loan; a long one does not suit the short-term credit', () => {
  const short = orientNeed({ ...base, months: 6 });
  assert.ok(short.familles.find((f) => f.cle === 'investmentLoan').avertissements.includes('durationShortForInvestment'));
  const long = orientNeed({ need: 'cashGap', amount: 1_000_000_00, months: 36, annualRate: 0.08, available: [] });
  assert.ok(long.familles.find((f) => f.cle === 'treasuryCredit').avertissements.includes('durationBeyondShortTerm'));
});

test('own funds that cover the amount come first; otherwise what is left to finance is said', () => {
  const covered = orientNeed({ ...base, ownFunds: 5_000_000_00 });
  assert.equal(covered.familles[0].cle, 'ownFundsOrPartner');
  assert.equal(covered.routage.couvertParApport, true);
  const partial = orientNeed({ ...base, ownFunds: 2_000_000_00 });
  assert.equal(partial.routage.resteAFinancer, 3_000_000_00);
  assert.ok(partial.routage.criteres.includes('amount'));
});
