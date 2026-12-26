import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier on the documents of a credit (DOC,
// T-141, T-142, T-146 to T-157) and the incidents (INC, T-166, T-167, T-169, T-170, T-174, T-175) that had no test.
// The content of a document (a name, a currency, an original or a copy, an issuer) is examined by the bank: the file
// records that examination — dated, with its reserves, its reference and its proof — and draws nothing from a
// discrepant set. Contract 10 000 EUR = 1 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const ready = async (circuit, kind = 'import') => {
  const s = await tradeSetUp(t, { kind, name: `Dossier ${circuit}` });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit })).status, 200);
  await tradeReady(t, s);
  await tradeDomiciliate(t, s);
  return s;
};
const file = async (s) => (await s.call('GET', s.base)).body;
const at = (s) => (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
// A credit issued with its bank act.
const credit = async (s, json) => {
  const go = at(s);
  const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31', presentationDays: 21, ...json })).body.instrument;
  await go(`instruments/${lc.id}/demande`);
  return (await go(`instruments/${lc.id}/emission`, { externalRef: `MT700-${lc.id.slice(0, 5)}`, docId: await s.proof('MT700') })).body.instrument;
};

describe('DOC — the documents presented under a credit', () => {
  test('T-141, T-147: drawings stay within the credit and its tolerance', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, { tolerancePct: 0.05, partialAllowed: true });
    assert.equal(lc.plafond, 1_050_000, '10 000 EUR + 5 %');
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-10', amount: 600_000 })).body.instrument.presentations[0];
    await go(`presentations/${p.id}/decision`, { decision: 'compliant', externalRef: 'HON-1', docId: await s.proof() });
    // 6 000 + 4 600 = 10 600 EUR for a ceiling of 10 500.
    const over = await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-15', presentedAt: '2027-06-20', amount: 460_000 });
    assert.equal(reason(over), 'overDrawn', 'T-141, T-147: no drawing beyond the ceiling');
    assert.equal(over.body.error.details.disponible, 450_000);
  });

  test('T-142, T-149: shipped on day 0, the credit expires on day 18 — a presentation on day 19 is late', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, { expiresAt: '2027-06-19' });
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-20', amount: 1_000_000 })).body.instrument.presentations[0];
    assert.deepEqual([p.limite, p.tardive], ['2027-06-19', true], 'the earlier of the expiry and 21 days after the shipment');
  });

  test('T-154: a partial shipment is refused when the credit forbids it', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, { partialAllowed: false });
    await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-05', amount: 400_000 });
    assert.equal(reason(await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-10', presentedAt: '2027-06-12', amount: 600_000 })), 'partialNotAllowed');
  });

  test('T-146, T-148, T-150 to T-153: a discrepant set is recorded with its reserves and draws nothing', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, { partialAllowed: true });
    const reserves = [
      'T-146 : référence du crédit et bénéficiaire divergents',
      'T-148 : jeu présenté à une banque non désignée',
      'T-150 : facture en USD pour un crédit en EUR',
      'T-151 : copie du connaissement au lieu de l’original exigé',
      'T-152 : assurance dans une autre devise',
      'T-153 : certificat émis par un organisme non habilité',
    ];
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-08', amount: 1_000_000, documents: ['DOC-F001', 'DOC-F003', 'DOC-F005', 'DOC-F006', 'DOC-F007', 'DOC-F008'] })).body.instrument.presentations[0];
    assert.equal(reason(await go(`presentations/${p.id}/decision`, { decision: 'discrepant', externalRef: 'MT734-D', docId: await s.proof() })), 'reservesRequired');
    const v = (await go(`presentations/${p.id}/decision`, { decision: 'discrepant', externalRef: 'MT734-D', docId: await s.proof('MT734'), reserves })).body.instrument;
    const done = v.presentations[0];
    assert.deepEqual([done.decision, done.reference, done.reserves.length, done.reserves.every((r) => r.statut === 'open')], ['discrepant', 'MT734-D', 6, true]);
    assert.ok(done.decideLe, 'dated');
    assert.equal(v.utilise, 0, 'a discrepant set draws nothing');
    assert.ok((await file(s)).incidents.some((i) => i.code === 'INC-F005' && i.statut === 'open'));
  });

  test('T-156: lifting a reserve is the bank’s decision, with its reference and its notice', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, {});
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-08', amount: 1_000_000 })).body.instrument.presentations[0];
    const v = (await go(`presentations/${p.id}/decision`, { decision: 'discrepant', externalRef: 'MT734-1', docId: await s.proof(), reserves: ['Facture non signée'] })).body.instrument;
    const r = v.presentations[0].reserves[0];
    assert.equal((await go(`reserves/${r.id}/decision`, { decision: 'lifted' })).status, 400, 'the buyer alone asking is no lifting');
    assert.equal((await file(s)).engagements.instruments[0].presentations[0].reserves[0].statut, 'open');
    assert.equal((await go(`reserves/${r.id}/decision`, { decision: 'lifted', externalRef: 'MT752-1', docId: await s.proof('Levée') })).status, 200);
    assert.equal(reason(await go(`reserves/${r.id}/decision`, { decision: 'lifted', externalRef: 'MT752-1', docId: await s.proof() })), 'reserveDecided');
  });

  test('T-155: the documents are examined under the version they were presented on; the history stays', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, { partialAllowed: true });
    const first = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-05', amount: 300_000 })).body.instrument.presentations[0];
    let v = (await go(`instruments/${lc.id}/avenants`, { changes: { expiresAt: '2027-09-30' }, externalRef: 'MT707-V2' })).body.instrument;
    v = (await go(`avenants/${v.versions[0].id}/decision`, { decision: 'accepted', externalRef: 'ACC-V2', docId: await s.proof() })).body.instrument;
    const second = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-08-01', presentedAt: '2027-08-05', amount: 300_000 })).body.instrument.presentations.find((x) => x.id !== first.id);
    assert.equal(first.version, 1);
    assert.equal(second.version, v.version);
    assert.ok(second.version > first.version);
    assert.equal((await file(s)).engagements.instruments[0].versions.length, 1, 'the amendment is kept beside the text it changed');
  });

  test('T-157: a deferred credit used but not paid is no settlement', async () => {
    const s = await ready('CDI');
    const go = at(s);
    const lc = await credit(s, { mode: 'deferred' });
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-08', amount: 1_000_000 })).body.instrument.presentations[0];
    const v = (await go(`presentations/${p.id}/decision`, { decision: 'compliant', externalRef: 'HON-D', docId: await s.proof() })).body.instrument;
    assert.equal(v.utilise, 1_000_000, 'used');
    const f = await file(s);
    assert.equal(f.argent.soldes.regle, 0, 'not paid');
    assert.ok(f.cloture.blocages.commitmentsFollowed.includes(`instrument:${lc.id}`), 'the commitment still runs');
  });
});

describe('INC — each incident is assigned, followed up, decided with its proof and closed by another person', () => {
  const KINDS = [
    ['shipped_before_visa', 'INC-F002', 166],
    ['tax_gap', 'INC-F003', 167],
    ['lc_reserves', 'INC-F005', 169],
    ['collection_unpaid', 'INC-F006', 170],
    ['guarantee_called', 'INC-F010', 174],
    ['contract_cancelled', 'INC-F011', 175],
  ];
  for (const [kind, code, number] of KINDS) {
    test(`${code} ${kind} (T-${number})`, async () => {
      const s = await ready('TLI');
      const go = at(s);
      const manager = await s.colleague('finance_manager');
      const opened = (await go('incidents', { kind, description: `Cas T-${number}`, ownerId: s.owner.id, dueAt: '2027-03-01', severity: 'high' })).body.incident;
      assert.deepEqual([opened.code, opened.statut, opened.responsable, opened.echeance], [code, 'open', s.owner.id, '2027-03-01'], 'assigned, with its follow-up date');
      assert.equal((await file(s)).cloture.conditions.commitmentsFollowed, false, 'an open incident blocks the closing');
      assert.notEqual((await s.call('POST', `${s.base}/incidents/${opened.id}/cloture`, {}, manager)).status, 200, 'no closing before its documented outcome');
      assert.ok([400, 422].includes((await go(`incidents/${opened.id}/regularisation`, { decision: 'Décision de la banque' })).status), 'the decision comes with its proof');
      await go(`incidents/${opened.id}/regularisation`, { decision: `Issue documentée du cas T-${number}`, externalRef: `DEC-${number}`, docId: await s.proof('Décision') });
      assert.equal(reason(await go(`incidents/${opened.id}/cloture`, {})), 'fourEyes');
      const closed = (await s.call('POST', `${s.base}/incidents/${opened.id}/cloture`, {}, manager)).body.incident;
      assert.equal(closed.statut, 'closed');
      const kept = (await file(s)).incidents.find((i) => i.id === opened.id);
      assert.deepEqual([kept.decision, kept.reference, Boolean(kept.preuve)], [`Issue documentée du cas T-${number}`, `DEC-${number}`, true], 'the history is kept');
    });
  }
});
