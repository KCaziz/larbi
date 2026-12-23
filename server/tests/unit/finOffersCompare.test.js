import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { compareOffers, offerCompatibility } from '../../src/services/finOffersCompare.service.js';

// MES-0605 (R60-59): total cost + constraints + compatibility, transparent — each offer checked against the limits the
// person sets; a value the offer does not give is « not checkable », never assumed to fit.
const offer = (label, extra) => ({ label, source: 'Grille tarifaire', sourceDate: '2026-12-01', ...extra });
const now = new Date('2026-12-23T10:00:00Z');

describe('MES-0605 — compatibility of the offers with the person’s limits', () => {
  test('met, exceeded or not checkable, constraint by constraint; the compatible offers listed', () => {
    const r = compareOffers(
      {
        kind: 'software',
        currency: 'DZD',
        horizonMonths: 12,
        constraints: { maxPerMonth: 1_000_000, maxCommitmentMonths: 12 },
        offers: [
          // 600 000 set-up + 500 000 × 12 = 6 600 000, i.e. 550 000 a month; 12 months: fits.
          offer('A', { setupCost: 600_000, monthlyCost: 500_000, commitmentMonths: 12 }),
          // 1 200 000 a month: over the limit.
          offer('B', { monthlyCost: 1_200_000, commitmentMonths: 6 }),
          // No commitment given: not checkable.
          offer('C', { monthlyCost: 300_000 }),
        ],
      },
      now,
    );
    const states = r.offres.map((o) => o.compatibilite.etat);
    assert.deepEqual(states, ['compatible', 'incompatible', 'nonVerifiable']);
    assert.equal(r.offres[0].cout.parMois, 550_000);
    assert.deepEqual(r.offres[1].compatibilite.controles.find((c) => c.cle === 'maxPerMonth'), { cle: 'maxPerMonth', limite: 1_000_000, valeur: 1_200_000, etat: 'depassee' });
    assert.equal(r.offres[2].compatibilite.controles.find((c) => c.cle === 'maxCommitmentMonths').etat, 'nonVerifiable');
    assert.deepEqual(r.compatibles, [0]);
  });

  test('no limit set: nothing is said about compatibility', () => {
    const r = compareOffers({ kind: 'software', currency: 'DZD', horizonMonths: 12, offers: [offer('A', { monthlyCost: 1 }), offer('B', { monthlyCost: 2 })] }, now);
    assert.equal(r.compatibles, null);
    assert.equal(r.offres[0].compatibilite, null);
    assert.equal(offerCompatibility({ cout: { parMois: null, setup: 0 }, engagementMois: null }, { maxPerMonth: 5 }).etat, 'nonVerifiable', 'a total not computed is never « within »');
  });
});
