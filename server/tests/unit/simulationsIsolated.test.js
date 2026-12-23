import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// SRV-0060 « Simulations isolées : aucune mutation de factures/cash »: every simulation of the server computes and returns,
// it never writes. A write added to one of them later makes this test fail.

const SIMULATIONS = [
  ['src/services/finBusinessSimulators.js', 'runSimulator'],
  ['src/services/finBusinessTools.service.js', 'simulate'],
  ['src/services/finCockpits.service.js', 'simulatePurchase'],
  ['src/services/finInvestors.service.js', 'simulateRound'],
  ['src/services/finPayrollRun.service.js', 'simulatePayslip'],
  ['src/services/finRisk.service.js', 'simulateProjectFx'],
  ['src/services/finStartupModel.service.js', 'simulateIssue'],
  ['src/services/finTransition.service.js', 'simulateTransition'],
  ['src/services/finImportCash.service.js', null],
];

function bodyOf(source, name) {
  if (!name) return source;
  const start = source.search(new RegExp(`export (async )?function ${name}\\b`));
  assert.ok(start >= 0, `${name} exists`);
  const rest = source.slice(start + 10);
  const next = rest.search(/\nexport /);
  return next < 0 ? source.slice(start) : source.slice(start, start + 10 + next);
}

describe('SRV-0060 — simulations isolées', () => {
  for (const [file, name] of SIMULATIONS) {
    test(`${name ?? file} écrit rien en base`, () => {
      const body = bodyOf(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'), name);
      assert.deepEqual(body.match(/\.(create|createMany|update|updateMany|upsert|delete|deleteMany|\$executeRaw\w*)\(/g) ?? [], []);
      assert.equal(body.includes('journal('), false);
    });
  }
});
