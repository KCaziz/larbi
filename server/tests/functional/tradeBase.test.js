import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// plan.txt lot L1 (2026-12-24): the common base of the international-trade file — T-001 (signatory), T-003 (bank details),
// T-005 (contract), T-007 (screening), TDB (domiciliation tax, CAL-004, CAL-008, CAL-009), RIS (CAL-010 to CAL-015), the board.
// Amounts in minor units.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const qualified = async (options = {}) => {
  const s = await tradeSetUp(t, options);
  const circuit = options.kind === 'export' ? 'RBE' : 'TLI';
  const res = await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit, ...(options.resale ? { resale: true } : {}) });
  assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
  return s;
};

describe('T-001 — a signatory whose powers have ended signs nothing', () => {
  test('expired or revoked: refused for the file, and the domiciliation waits for a valid one', async () => {
    const s = await qualified();
    const old = (await s.call('POST', '/signataires', { name: 'Ancien gérant', validTo: '2020-01-01' })).body.signataire;
    assert.equal(old.valide, false);
    assert.equal((await s.call('POST', `${s.base}/signataire`, { signatoryId: old.id })).body.error.details.reason, 'signatoryExpired');
    const current = (await s.call('POST', '/signataires', { name: 'Karim Benali', position: 'Gérant' })).body.signataire;
    assert.equal((await s.call('POST', `${s.base}/signataire`, { signatoryId: current.id })).status, 200);
    assert.ok(!(await s.call('GET', s.base)).body.prerequis.includes('signatory'));
    await s.call('POST', `/signataires/${current.id}/revocation`, {});
    assert.ok((await s.call('GET', s.base)).body.prerequis.includes('signatory'), 'a revoked signatory no longer counts');
  });
});

describe('T-003 — the bank details of a counterparty', () => {
  test('checked by another person with its proof; a change replaces them and the check starts over', async () => {
    const s = await qualified();
    const path = `/tiers/${s.contactId}/comptes-bancaires`;
    const first = (await s.call('POST', path, { accountNumber: 'ES91 2100 0418 4502 0005 1332', bankName: 'CaixaBank', swift: 'CAIXESBB' })).body.compte;
    assert.equal(first.compte, 'ES9121000418450200051332');
    assert.equal(first.statut, 'pending');
    const self = await s.call('POST', `${path}/${first.id}/verification`, { method: 'callback', proofDocId: await s.proof() });
    assert.equal(self.body.error.details.reason, 'fourEyes', 'who entered them does not check them');
    const manager = await s.colleague('finance_manager');
    assert.equal((await s.call('POST', `${path}/${first.id}/verification`, { method: 'callback', proofDocId: await s.proof() }, manager)).status, 200);
    assert.ok(!(await s.call('GET', s.base)).body.prerequis.includes('bankDetails'));

    const changed = (await s.call('POST', path, { accountNumber: 'FR7630006000011234567890189', bankName: 'Autre banque' })).body.compte;
    const list = (await s.call('GET', path)).body.comptes;
    assert.deepEqual(list.map((c) => c.statut), ['pending', 'replaced'], 'the former details are kept, replaced');
    assert.equal(list[0].id, changed.id);
    assert.ok((await s.call('GET', s.base)).body.prerequis.includes('bankDetails'), 'new details are not verified yet');
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { objectId: s.contactId } })).map((j) => j.action);
    assert.ok(actions.includes('bankDetails.changed'));
  });
});

describe('T-005 — the contract in versions', () => {
  test('a validated version is frozen; an amendment is the next version and supersedes it, the old one still readable (T-124); the lines add up', async () => {
    const s = await qualified();
    const wrong = await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1', amount: 1_000_000, currency: 'EUR', lines: [{ label: 'Machine', quantity: 2, unitPrice: 400_000 }] });
    assert.equal(wrong.body.error.details.reason, 'linesMismatch');
    const v1 = (await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1', amount: 1_000_000, currency: 'EUR', incoterm: 'CIF', namedPlace: 'Port d’Oran', lines: [{ label: 'Machine', tariffCode: '8462.21', quantity: 2, unitPrice: 500_000 }] })).body.contrat;
    assert.equal((await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1b', amount: 5, currency: 'EUR' })).body.error.details.reason, 'draftExists');
    const clerk = await s.colleague('collaborator');
    assert.equal((await s.call('POST', `${s.base}/contrats/${v1.id}/validation`, {}, clerk)).status, 403, 'a collaborator does not validate');
    assert.equal((await s.call('POST', `${s.base}/contrats/${v1.id}/validation`, {})).status, 200);
    assert.equal((await s.call('PUT', `${s.base}/contrats/${v1.id}`, { amount: 2_000_000 })).body.error.details.reason, 'contractFrozen');
    const op = await t.prisma.finBusinessOperation.findUnique({ where: { id: s.op.id } });
    assert.equal(op.incoterm, 'CIF', 'the operation follows its validated contract');

    const v2 = (await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1 avenant 1', amount: 1_200_000, currency: 'EUR' })).body.contrat;
    assert.equal(v2.version, 2);
    await s.call('POST', `${s.base}/contrats/${v2.id}/validation`, {});
    assert.deepEqual((await s.call('GET', s.base)).body.contrats.map((c) => `${c.version}:${c.statut}`), ['2:validated', '1:superseded']);
  });
});

describe('T-007 — the screenings', () => {
  test('a listed country gives a review, decided by another person of the compliance function with its reason', async () => {
    await t.prisma.tradeCountry.upsert({ where: { iso: 'ZZ' }, update: { fatf: 'grey' }, create: { iso: 'ZZ', fatf: 'grey', verifiedAt: new Date('2027-01-01') } });
    const s = await qualified({ country: 'ZZ' });
    const made = (await s.call('POST', `${s.base}/filtrages/pays`, {})).body.filtrages;
    assert.equal(made.length, 1);
    assert.equal(made[0].resultat, 'review', 'never a conclusion from the country alone');
    assert.equal(made[0].fondement, 'fatf:grey');
    assert.ok((await s.call('GET', s.base)).body.prerequis.includes('screeningOpen'));
    const self = await s.call('POST', `${s.base}/filtrages/${made[0].id}/decision`, { decision: 'cleared', reason: 'Vérifié' });
    assert.equal(self.body.error.details.reason, 'fourEyes');
    const officer = await s.colleague('collaborator');
    assert.equal((await s.call('POST', `${s.base}/filtrages/${made[0].id}/decision`, { decision: 'cleared', reason: 'x' }, officer)).status, 403);
    await s.call('POST', `${s.base}/membres`, { userId: officer.id, function: 'compliance' });
    const decided = await s.call('POST', `${s.base}/filtrages/${made[0].id}/decision`, { decision: 'cleared', reason: 'Contrepartie connue, banque de premier rang, prix cohérents' }, officer);
    assert.equal(decided.status, 200, JSON.stringify(decided.body).slice(0, 200));
    const prereq = (await s.call('GET', s.base)).body.prerequis;
    assert.ok(!prereq.includes('screeningOpen') && !prereq.includes('screening'));
    await t.prisma.tradeCountry.delete({ where: { iso: 'ZZ' } });
  });
});

describe('TDB — the domiciliation tax of an import', () => {
  test('CAL-004: the floor applies, as a simulation while the rule is not confirmed; a receipt short of it is a gap', async () => {
    const s = await qualified();
    assert.equal((await s.call('POST', `${s.base}/taxe`, { category: 'resale', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI' })).body.error.details.reason, 'contractRequired');
    const v1 = (await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1', amount: 1_000_000, currency: 'EUR' })).body.contrat;
    await s.call('POST', `${s.base}/contrats/${v1.id}/validation`, {});
    const tax = (await s.call('POST', `${s.base}/taxe`, { category: 'resale', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'Cours fiscal DGI' })).body.taxe;
    assert.equal(tax.baseDa, 150_000_000, '10 000 EUR at 150 DA');
    assert.equal(tax.taux, 0.005);
    assert.equal(tax.taxeDa, 2_000_000, 'the floor of 20 000 DA (CAL-004)');
    assert.equal(tax.simulation, true, 'REG-04 is not confirmed yet');

    assert.equal((await s.call('POST', `${s.base}/taxe/paiement`, { paidDa: 2_000_000, receiptRef: 'Q-1', receiptDocId: await s.proof() })).body.error.details.reason, 'taxNotDeclared');
    await s.call('POST', `${s.base}/taxe/declaration`, { c25Ref: 'C25-77' });
    const short = (await s.call('POST', `${s.base}/taxe/paiement`, { paidDa: 1_500_000, receiptRef: 'Q-1', receiptDocId: await s.proof('Quittance') })).body.taxe;
    assert.equal(short.ecartDa, 500_000, 'CAL-008: the gap, to handle');
    let file = (await s.call('GET', s.base)).body;
    assert.equal(file.axes.find((a) => a.axe === 'tax').etat, 'gap');
    await s.call('POST', `${s.base}/taxe/paiement`, { paidDa: 500_000, receiptRef: 'Q-2', receiptDocId: await s.proof('Quittance 2') });
    file = (await s.call('GET', s.base)).body;
    assert.equal(file.axes.find((a) => a.axe === 'tax').etat, 'paid');
    assert.equal(file.taxe.ecartDa, 0);

    // CAL-005 / CAL-009: an amendment changes the base; only the difference is shown, never a refund.
    const v2 = (await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1 avenant', amount: 6_000_000, currency: 'EUR' })).body.contrat;
    await s.call('POST', `${s.base}/contrats/${v2.id}/validation`, {});
    file = (await s.call('GET', s.base)).body;
    assert.equal(file.taxe.taxeDa, 4_500_000, '900 000 DA at 0,5 %');
    assert.equal(file.taxe.ecartDa, 2_500_000);
    assert.equal(file.axes.find((a) => a.axe === 'tax').etat, 'gap');
  });

  test('an exemption needs its decision and its proof; an export has no tax', async () => {
    const s = await qualified();
    const v1 = (await s.call('POST', `${s.base}/contrats`, { reference: 'PF-1', amount: 1_000_000, currency: 'EUR' })).body.contrat;
    await s.call('POST', `${s.base}/contrats/${v1.id}/validation`, {});
    const bare = await s.call('POST', `${s.base}/taxe`, { category: 'exempt', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI', exemptionReason: 'Équipement exonéré' });
    assert.equal(bare.body.error.details.reason, 'proofRequired');
    const exempt = await s.call('POST', `${s.base}/taxe`, { category: 'exempt', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI', exemptionReason: 'Équipement exonéré', exemptionRef: 'DGI-EX-12', exemptionDocId: await s.proof('Décision DGI') });
    assert.equal(exempt.body.taxe.taxeDa, 0);
    assert.equal((await s.call('GET', s.base)).body.axes.find((a) => a.axe === 'tax').etat, 'exempt');

    const e = await qualified({ kind: 'export', name: 'Export Sétif' });
    assert.equal((await e.call('POST', `${e.base}/taxe`, { category: 'resale', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI' })).body.error.details.reason, 'taxNotApplicable');
    assert.equal((await e.call('GET', e.base)).body.taxe, undefined);
  });
});

describe('RIS — the financial standing, and the board', () => {
  test('CAL-013, RIS-F003 (T-134): over the own funds is a review, never an approval; within otherwise; a resale import waits for its check', async () => {
    const s = await qualified({ resale: true });
    await tradeReady(t, s);
    assert.deepEqual((await s.call('GET', s.base)).body.prerequis, ['capacity']);
    const over = (await s.call('POST', `${s.base}/capacite`, { checkedAt: '2027-01-05', netAssets: 25_000_000, capital: 10_000_000, ownFunds: 20_000_000, outstanding: [{ bank: 'BNA', amountDa: 13_000_000, at: '2027-01-05' }], requestDa: 8_000_000 })).body.capacite;
    assert.equal(over.resultat, 'review');
    assert.equal(over.constats.depassement, 1_000_000);
    assert.equal(over.constats.utilisation, 1.05);
    const within = (await s.call('POST', `${s.base}/capacite`, { checkedAt: '2027-01-05', netAssets: 25_000_000, capital: 10_000_000, ownFunds: 20_000_000, outstanding: [{ bank: 'BNA', amountDa: 5_000_000, at: '2027-01-05' }], requestDa: 8_000_000 })).body.capacite;
    assert.equal(within.resultat, 'within');
    const nil = (await s.call('POST', `${s.base}/capacite`, { checkedAt: '2027-01-05', netAssets: 0, capital: 0, ownFunds: 0, outstanding: [], requestDa: 1 })).body.capacite;
    assert.equal(nil.constats.utilisation, null, 'CAL-015: n.a.');
    assert.deepEqual((await s.call('GET', s.base)).body.prerequis, [], 'the common base is complete');
    assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' })).status, 200);
    const stamped = await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: '16001 2027 1 00045', proofDocId: await s.proof('Visa') });
    assert.equal(stamped.status, 200);
    assert.equal((await s.call('GET', s.base)).body.domiciliation.numero, '16001 2027 1 00045', 'the number is the bank’s, as received');

    const board = (await s.call('GET', '/dossiers-commerce')).body;
    assert.equal(board.dossiers.length, 1);
    assert.deepEqual(board.engagements, [{ sens: 'import', devise: 'EUR', montant: 1_000_000 }], 'per currency, never added across');
    assert.equal(board.domicilies, 1);
  });
});
