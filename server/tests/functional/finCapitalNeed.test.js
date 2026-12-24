import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R57-4 — ECR-0067 « Besoins de capitaux » (startup): jalons financés, dette contre fonds propres, rappel de la date de cash-out.

let t;
let call;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup Alger', currency: 'DZD', publicKey: 'PUB-04' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
});
after(() => t.close());

const DA = (n) => n * 100;
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
const day = (n) => inDays(n).slice(0, 10);

describe('ECR-0067 — besoins de capitaux', () => {
  test('a negative amount is refused', async () => {
    const res = await call('GET', '/besoin-financement?croissance=-500');
    assert.equal(res.status, 422);
  });

  test('without a plan: no cash-out, milestones with no verdict, no comparison', async () => {
    await call('POST', '/validation/jalons', { label: 'Premier client payant', dueDate: day(30) });
    const body = (await call('GET', '/besoin-financement')).body;
    assert.equal(body.cashOut, null);
    assert.equal(body.jalons.total, 1);
    assert.equal(body.jalons.lignes[0].finance, null, 'no plan: not known');
    assert.equal(body.comparaison, null);
  });

  test('a cash plan going under zero gives the cash-out date, a reminder, the milestones covered or not, and the comparison', async () => {
    await call('POST', '/tresorerie/soldes', { observedAt: day(0), amount: DA(100_000) });
    const bought = await call('POST', '/documents', { docType: 'invoice', kind: 'purchase', number: 'FOUR-1', label: 'Serveurs', issuedAt: inDays(-1), dueAt: inDays(14), currency: 'DZD', lines: [{ label: 'Serveurs', quantity: 1, unitPrice: DA(500_000) }] });
    assert.equal(bought.status, 201, JSON.stringify(bought.body).slice(0, 200));
    await call('POST', '/validation/jalons', { label: 'Prototype', dueDate: day(3) });
    await call('POST', '/validation/jalons', { label: 'Lancement', dueDate: day(60) });
    const q = `?croissance=${DA(1_000_000)}&mois=36&taux=0.07&valorisation=${DA(20_000_000)}`;
    const body = (await call('GET', `/besoin-financement${q}`)).body;
    assert.ok(body.cashOut, 'the plan goes under zero');
    assert.equal(body.cashOut.rappel, true, 'within the reminder window');
    assert.ok(body.cashOut.jours <= body.cashOut.seuilJours);
    const byLabel = Object.fromEntries(body.jalons.lignes.map((j) => [j.libelle, j.finance]));
    assert.equal(byLabel.Prototype, true, 'due before the cash runs out');
    assert.equal(byLabel.Lancement, false, 'due after');
    assert.equal(body.jalons.finances, 1);
    assert.ok(body.comparaison.dette.mensualite > 0);
    assert.equal(body.comparaison.dette.total, Math.round(body.comparaison.dette.mensualite * 36));
    assert.equal(body.comparaison.fondsPropres.valorisationFournie, true);
    const asked = body.totalAMobiliser;
    assert.equal(body.comparaison.fondsPropres.dilution, Math.round((asked / (DA(20_000_000) + asked)) * 10000) / 10000);
    // No valuation given: the dilution is never guessed.
    const noValuation = (await call('GET', `/besoin-financement?croissance=${DA(1_000_000)}&mois=36&taux=0.07`)).body;
    assert.equal(noValuation.comparaison.fondsPropres.dilution, null);
  });
});

describe('TST-00063 — the tension date under the prudent scenario', () => {
  test('customers paying 30 days late bring the first tension forward', async () => {
    await call('POST', '/tresorerie/soldes', { observedAt: day(0), amount: DA(100_000) });
    const sale = await call('POST', '/documents', { docType: 'invoice', kind: 'sale', number: 'FAC-1', label: 'Licence', issuedAt: inDays(-1), dueAt: inDays(5), currency: 'DZD', lines: [{ label: 'Licence', quantity: 1, unitPrice: DA(500_000) }] });
    assert.equal(sale.status, 201, JSON.stringify(sale.body).slice(0, 200));
    const bought = await call('POST', '/documents', { docType: 'invoice', kind: 'purchase', number: 'FOUR-2', label: 'Serveurs', issuedAt: inDays(-1), dueAt: inDays(20), currency: 'DZD', lines: [{ label: 'Serveurs', quantity: 1, unitPrice: DA(550_000) }] });
    assert.equal(bought.status, 201, JSON.stringify(bought.body).slice(0, 200));
    const body = (await call('GET', '/besoin-financement')).body;
    assert.ok(body.scenarioPrudent, 'the prudent scenario is computed with a plan');
    assert.equal(body.scenarioPrudent.retardClientsJours, 30);
    assert.ok(body.scenarioPrudent.cashOut, 'late customers put the plan under zero');
    assert.ok(body.scenarioPrudent.pointBas < (body.pointBas ?? 0) || body.cashOut === null, 'the prudent low point is lower');
    if (body.cashOut) assert.ok(body.scenarioPrudent.avanceJours >= 0);
    else assert.equal(body.scenarioPrudent.avanceJours, null);
  });

  test('without a plan there is no prudent scenario', async () => {
    assert.equal((await call('GET', '/besoin-financement')).body.scenarioPrudent, null);
  });
});
