import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// IND-0623 « Encaissements réels » — a receipt of a sale confirmed against a line of the bank statement.
// Default rules, point 31: same amount within 3 days, proposed by us, confirmed by a person, nothing entered in the books.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;
const year = new Date().getUTCFullYear();
const day = (md) => `${year}-${md}T00:00:00.000Z`;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const invoice = (await call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: day('03-01'), amountExcl: DA(40000), currency: 'DZD' })).body.document;
  const pay = async (value, md) => {
    const r = await call('POST', `/documents/${invoice.id}/reglements`, { value: DA(value), currency: 'DZD', receivedAt: day(md) });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.reglement ?? r.body.payment;
  };
  const statement = (rows) => call('POST', '/compta/banque/releve', { account: '512', content: `date;libelle;montant\n${rows.map(([md, label, amount]) => `${year}-${md};${label};${amount}`).join('\n')}\n` });
  const figure = async () => {
    const boards = (await call('GET', '/tableaux')).body.tableaux;
    const found = boards.flatMap((b) => b.indicateurs).filter((i) => i.cle === 'encaissements_rapproches');
    assert.ok(found.length > 0, 'the indicator is on a dashboard');
    return found[0].reponse;
  };
  return { owner, call, invoice, pay, statement, figure };
}

describe('IND-0623 — receipts confirmed by the bank statement', () => {
  test('without a statement the figure is not calculated, never 0 %', async () => {
    const { pay, figure, call } = await setUp();
    await pay(30000, '03-02');
    assert.equal((await figure()).resultat, null);
    const view = (await call('GET', '/compta/banque/encaissements?account=512')).body;
    assert.equal(view.propositions.length, 0);
    assert.equal(view.reglementsLibres.length, 1);
  });

  test('the pairs are proposed, a person confirms them, and the share follows: 30 000 of 40 000 = 75 %', async () => {
    const { pay, statement, figure, call } = await setUp();
    const first = await pay(30000, '03-02');
    const second = await pay(10000, '03-20');
    const imported = await statement([['03-03', 'Virement Atlas', 30000], ['03-21', 'Cheque 14', 10000], ['03-25', 'Autre depot', 5000], ['03-26', 'Frais', -200]]);
    assert.equal(imported.status, 200, JSON.stringify(imported.body));
    let view = (await call('GET', '/compta/banque/encaissements?account=512')).body;
    assert.equal(view.propositions.length, 2, 'the 5 000 line and the debit have no receipt');
    assert.ok(view.propositions.every((p) => p.ecartJours <= 3));
    assert.equal(view.lignes.length, 3, 'only money in is offered');
    assert.equal((await figure()).resultat, 0, 'a statement exists, nothing confirmed yet: 0, by a person');

    const lineOf = (receiptId) => view.propositions.find((p) => p.reglement === receiptId).ligne;
    const done = await call('PUT', `/compta/banque/lignes/${lineOf(first.id)}/encaissement`, { paymentId: first.id });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal((await figure()).resultat, 0.75);
    view = (await call('GET', '/compta/banque/encaissements?account=512')).body;
    assert.equal(view.resume.confirmes, 1);
    assert.equal(view.propositions.length, 1);

    // The same receipt cannot stand behind two lines; amounts must be equal; a line of 5 000 cannot confirm 10 000.
    const again = await call('PUT', `/compta/banque/lignes/${lineOf(second.id)}/encaissement`, { paymentId: first.id });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.details.reason, 'alreadyMatched');
    const small = view.lignes.find((l) => l.montant === DA(5000));
    const wrong = await call('PUT', `/compta/banque/lignes/${small.id}/encaissement`, { paymentId: second.id });
    assert.equal(wrong.status, 422);
    assert.equal(wrong.body.error.details.reason, 'amountDiffers');

    // Released, it counts again for nothing.
    assert.equal((await call('PUT', `/compta/banque/lignes/${view.confirmes[0].ligne}/encaissement`, { paymentId: null })).status, 200);
    assert.equal((await figure()).resultat, 0);
  });

  test('a stranger sees nothing and confirms nothing', async () => {
    const { pay, statement, call } = await setUp();
    const receipt = await pay(30000, '03-02');
    await statement([['03-03', 'Virement', 30000]]);
    const view = (await call('GET', '/compta/banque/encaissements?account=512')).body;
    const stranger = await t.adult();
    assert.equal((await call('GET', '/compta/banque/encaissements?account=512', undefined, stranger)).status, 404);
    assert.equal((await call('PUT', `/compta/banque/lignes/${view.propositions[0].ligne}/encaissement`, { paymentId: receipt.id }, stranger)).status, 404);
  });
});
