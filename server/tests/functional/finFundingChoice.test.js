import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 2026-12-21 — test.txt D3, CMP-062 « Apport vs crédit vs subvention »: a comparison is a calculation of the server,
// stores nothing, and is for a member of an organisation only.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const DA = (n) => Math.round(n * 100);

async function organisation() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Atelier Kaci', currency: 'DZD', publicKey: 'PUB-06' } });
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id } };
}

describe('the funding comparator (CMP-062)', () => {
  test('three sources over the same horizon; the loan gives the client’s instalment; nothing is stored', async () => {
    const o = await organisation();
    const body = { amount: DA(1_000_000), months: 60, own: { opportunityRate: 0.03 }, loan: { annualRate: 0.06 }, grant: { grantShare: 0.5, delayMonths: 6 } };
    const res = await t.request('POST', '/fin/entreprise/comparateurs/financement', { user: o.owner, headers: o.as, json: body });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.calculable, true);
    assert.deepEqual(res.body.options.map((x) => x.option), ['apport', 'credit', 'subvention']);
    assert.equal(res.body.options[1].cash.mensualite, 1_933_280);
    assert.equal(res.body.horizonMois, 60);
    assert.equal(res.body.offreFerme, false);
    // The catalogue lists it as a comparator of its own.
    const catalogue = await t.request('GET', '/fin/entreprise/simulateurs', { user: o.owner, headers: o.as });
    assert.equal(catalogue.body.comparateurs.some((c) => c.code === 'fundingChoice' && c.custom), true);
  });

  test('a negative sum, an unknown field or a rate beyond 500 % is refused; a stranger has no access', async () => {
    const o = await organisation();
    const post = (json, user = o.owner, headers = o.as) => t.request('POST', '/fin/entreprise/comparateurs/financement', { user, headers, json });
    assert.equal((await post({ amount: -1, months: 12 })).status, 400);
    assert.equal((await post({ amount: DA(1000), months: 12, extra: 1 })).status, 400);
    assert.equal((await post({ amount: DA(1000), months: 12, loan: { annualRate: 9 } })).status, 400);
    assert.equal((await post({ amount: DA(1000), months: 12, grant: { grantShare: 1.5 } })).status, 400);
    const stranger = await t.adult();
    assert.ok((await post({ amount: DA(1000), months: 12 }, stranger)).status >= 400, 'a person outside the organisation cannot use it');
  });
});

describe('the transfer comparator (CMP-089)', () => {
  const channel = { label: 'Banque A', kind: 'bank', feeFixed: DA(25), feeRate: 0.005, rate: 147, rateDate: '2026-12-20', rateSource: 'Tarif', delayDays: 3 };
  const body = { amount: DA(1000), sendCurrency: 'EUR', receiveCurrency: 'DZD', transferDate: '2026-12-21', channels: [channel] };

  test('the net amount comes from the server and nothing is stored; the catalogue lists it', async () => {
    const o = await organisation();
    const res = await t.request('POST', '/fin/entreprise/comparateurs/transferts', { user: o.owner, headers: o.as, json: body });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.canaux[0].netRecuTheorique, DA(142_590));
    assert.equal(res.body.transfereDesFonds, false);
    const catalogue = await t.request('GET', '/fin/entreprise/simulateurs', { user: o.owner, headers: o.as });
    assert.equal(catalogue.body.comparateurs.some((c) => c.code === 'transferChannels' && c.custom), true);
  });

  test('the same currency twice, a bad date, six channels or an unknown field are refused; a stranger has no access', async () => {
    const o = await organisation();
    const post = (json, user = o.owner, headers = o.as) => t.request('POST', '/fin/entreprise/comparateurs/transferts', { user, headers, json });
    assert.equal((await post({ ...body, receiveCurrency: 'EUR' })).status, 400);
    assert.equal((await post({ ...body, transferDate: '21/12/2026' })).status, 400);
    assert.equal((await post({ ...body, channels: Array.from({ length: 6 }, () => channel) })).status, 400);
    assert.equal((await post({ ...body, channels: [{ ...channel, secret: 1 }] })).status, 400);
    assert.equal((await post({ ...body, channels: [] })).status, 400);
    assert.ok((await post(body, await t.adult())).status >= 400);
  });
});

describe('the project modes comparator (CMP-088)', () => {
  const scenario = { label: 'Par lots', mode: 'direct', provider: 'Entreprises locales', quoteAmount: DA(15_000_000), quoteCurrency: 'DZD', quoteRef: 'D-1', quoteDate: '2025-12-01', supervisionRate: 0.05, contingencyRate: 0.1, durationMonths: 12 };
  const body = { currency: 'DZD', budget: DA(18_000_000), startDate: '2026-01-01', checkMonth: 6, scenarios: [scenario] };
  const url = '/fin/entreprise/comparateurs/modes-realisation';

  test('the total cost comes from the server and nothing is stored; the catalogue lists it', async () => {
    const o = await organisation();
    const res = await t.request('POST', url, { user: o.owner, headers: o.as, json: body });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.scenarios[0].cout.total, DA(17_250_000));
    assert.equal(res.body.conseil, false);
    const catalogue = await t.request('GET', '/fin/entreprise/simulateurs', { user: o.owner, headers: o.as });
    assert.equal(catalogue.body.comparateurs.some((c) => c.code === 'projectModes' && c.custom), true);
  });

  test('no scenario, five scenarios, an unknown mode, a bad date or an unknown field are refused; a stranger has no access', async () => {
    const o = await organisation();
    const post = (json, user = o.owner, headers = o.as) => t.request('POST', url, { user, headers, json });
    assert.equal((await post({ ...body, scenarios: [] })).status, 400);
    assert.equal((await post({ ...body, scenarios: Array.from({ length: 5 }, () => scenario) })).status, 400);
    assert.equal((await post({ ...body, scenarios: [{ ...scenario, mode: 'magic' }] })).status, 400);
    assert.equal((await post({ ...body, startDate: '01/01/2026' })).status, 400);
    assert.equal((await post({ ...body, scenarios: [{ ...scenario, secret: 1 }] })).status, 400);
    const stranger = await organisation();
    assert.notEqual((await post(body, stranger.owner, o.as)).status, 200);
  });
});

describe('the orientation and the public schemes comparators (ECR-0018, ECR-0184)', () => {
  const orientUrl = '/fin/entreprise/comparateurs/orientation';
  const schemesUrl = '/fin/entreprise/comparateurs/dispositifs';
  const scheme = { label: 'A', organism: 'angem', source: 'Guichet', sourceDate: '2026-12-01', ceiling: DA(1_000_000) };

  test('the orientation answers from the server, the questionnaire comes back without a need, and the catalogue lists both', async () => {
    const o = await organisation();
    const ok = await t.request('POST', orientUrl, { user: o.owner, headers: o.as, json: { need: 'capex', amount: DA(5_000_000), months: 60, annualRate: 0.06 } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 200));
    assert.equal(ok.body.familles.find((f) => f.cle === 'investmentLoan').cout.mensualite, DA(96_664.01));
    const none = await t.request('POST', orientUrl, { user: o.owner, headers: o.as, json: {} });
    assert.equal(none.body.calculable, false);
    assert.equal(none.body.questions.length, 4);
    const catalogue = await t.request('GET', '/fin/entreprise/simulateurs', { user: o.owner, headers: o.as });
    for (const code of ['needOrientation', 'publicSchemes']) assert.equal(catalogue.body.comparateurs.some((c) => c.code === code && c.custom), true, code);
  });

  test('refusals: unknown need or document, four schemes, a bad date, an unknown field; a stranger has no access', async () => {
    const o = await organisation();
    const orient = (json, user = o.owner, headers = o.as) => t.request('POST', orientUrl, { user, headers, json });
    const schemes = (json, user = o.owner, headers = o.as) => t.request('POST', schemesUrl, { user, headers, json });
    assert.equal((await orient({ need: 'magic' })).status, 400);
    assert.equal((await orient({ need: 'capex', available: ['secret'] })).status, 400);
    assert.equal((await orient({ need: 'capex', extra: 1 })).status, 400);
    const body = { amount: DA(2_000_000), months: 36, today: '2026-12-21', schemes: [scheme] };
    assert.equal((await schemes(body)).status, 200);
    assert.equal((await schemes({ ...body, schemes: [scheme, scheme, scheme, scheme] })).status, 400);
    assert.equal((await schemes({ ...body, today: '21/12/2026' })).status, 400);
    assert.equal((await schemes({ ...body, schemes: [{ ...scheme, organism: 'mafia' }] })).status, 400);
    const stranger = await organisation();
    assert.notEqual((await schemes(body, stranger.owner, o.as)).status, 200);
    assert.notEqual((await orient({ need: 'capex' }, stranger.owner, o.as)).status, 200);
  });
});

describe('the conventional / Islamic comparator (CMP-017 / CMP-061)', () => {
  const url = '/fin/entreprise/comparateurs/conventionnel-islamique';
  const body = { amount: DA(1_000_000), months: 60, contribution: DA(200_000), murabaha: { margin: DA(120_000) } };

  test('the contractual price comes from the server and nothing is stored; the catalogue lists it', async () => {
    const o = await organisation();
    const res = await t.request('POST', url, { user: o.owner, headers: o.as, json: body });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.options.murabaha.prixContractuel, DA(920_000));
    assert.equal(res.body.offreFerme, false);
    const catalogue = await t.request('GET', '/fin/entreprise/simulateurs', { user: o.owner, headers: o.as });
    assert.equal(catalogue.body.comparateurs.some((c) => c.code === 'islamicCompare' && c.custom), true);
  });

  test('a missing amount, a negative margin or an unknown field are refused; a stranger has no access', async () => {
    const o = await organisation();
    const post = (json, user = o.owner, headers = o.as) => t.request('POST', url, { user, headers, json });
    assert.equal((await post({ months: 60 })).status, 400);
    assert.equal((await post({ ...body, murabaha: { margin: -1 } })).status, 400);
    assert.equal((await post({ ...body, secret: 1 })).status, 400);
    const stranger = await organisation();
    assert.notEqual((await post(body, stranger.owner, o.as)).status, 200);
  });
});

