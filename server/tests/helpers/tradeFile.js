import assert from 'node:assert/strict';

// plan.txt lots L0 and L1 (2026-12-24): an organisation with an international operation, and the steps that complete the
// common base of its file before the domiciliation (signatory, validated contract, verified bank details, screening, tax).
export async function tradeSetUp(t, { kind = 'import', name = 'Import Oran', country = 'ES' } = {}) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name, currency: 'DZD', publicKey: 'PUB-09' } });
  const businessId = created.body.entreprise.id;
  const as = { 'X-Organisation': businessId };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const contact = await call('POST', '/tiers', { kind: kind === 'export' ? 'client' : 'supplier', name: 'Industrias Valencia SL', country });
  assert.equal(contact.status, 201, JSON.stringify(contact.body).slice(0, 200));
  const contactId = contact.body.tiers.id;
  const op = (await call('POST', '/operations', { kind, label: 'Machines Valence', country, currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence', counterpartyId: contactId, plannedAt: new Date(Date.now() + 20 * 86_400_000).toISOString() })).body.operation;
  assert.ok(op, 'the operation exists');
  const proof = async (title = 'Avis de la banque') => (await t.prisma.finBusinessVaultDoc.create({ data: { businessId, docType: 'banque', title, createdById: owner.id } })).id;
  const colleague = async (role) => {
    const user = await t.adult();
    const invited = await t.request('POST', '/fin/entreprise/membres', { user: owner, headers: as, json: { email: user.email, role } });
    assert.equal(invited.status, 201, JSON.stringify(invited.body).slice(0, 200));
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user });
    return user;
  };
  const base = `/operations/${op.id}/dossier`;
  return { owner, call, op, base, proof, colleague, businessId, contactId };
}

/** Completes the common base: signatory, validated contract, verified bank details (an import), a clear screening, the tax paid (an import). */
export async function tradeReady(t, s, { amount = 1_000_000, fiscalRate = 150 } = {}) {
  const ok = (res, what) => assert.ok(res.status < 300, `${what}: ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  const signatory = await s.call('POST', '/signataires', { name: 'Karim Benali', position: 'Gérant', validTo: '2030-12-31' });
  ok(signatory, 'signatory');
  ok(await s.call('POST', `${s.base}/signataire`, { signatoryId: signatory.body.signataire.id }), 'signatory of the file');
  const contract = await s.call('POST', `${s.base}/contrats`, { reference: 'PF-2027-001', amount, currency: 'EUR', incoterm: 'FOB', incotermVersion: '2020', namedPlace: 'Port de Valence' });
  ok(contract, 'contract');
  ok(await s.call('POST', `${s.base}/contrats/${contract.body.contrat.id}/validation`, {}), 'contract validated');
  const file = (await s.call('GET', s.base)).body;
  const importing = file.operation.sens !== 'export';
  if (importing) {
    const clerk = await s.colleague('collaborator');
    const account = await s.call('POST', `/tiers/${s.contactId}/comptes-bancaires`, { accountNumber: 'ES9121000418450200051332', swift: 'CAIXESBB', bankName: 'CaixaBank', country: 'ES', currency: 'EUR' }, clerk);
    ok(account, 'bank details');
    ok(await s.call('POST', `/tiers/${s.contactId}/comptes-bancaires/${account.body.compte.id}/verification`, { method: 'callback', proofDocId: await s.proof('Rappel du fournisseur') }), 'bank details verified');
  }
  ok(await s.call('POST', `${s.base}/filtrages`, { party: 'counterparty', subject: 'Industrias Valencia SL', listVersion: 'Liste interne 2027-01', result: 'clear' }), 'screening');
  if (importing) {
    ok(await s.call('POST', `${s.base}/taxe`, { category: 'resale', fiscalRate, fiscalRateDate: '2027-01-02', fiscalRateSource: 'Cours fiscal DGI du 02/01/2027' }), 'tax computed');
    ok(await s.call('POST', `${s.base}/taxe/declaration`, { c25Ref: 'C25-0001' }), 'tax declared');
    const due = (await s.call('GET', s.base)).body.taxe.taxeDa;
    ok(await s.call('POST', `${s.base}/taxe/paiement`, { paidDa: due, receiptRef: 'Q-2027-77', receiptDocId: await s.proof('Quittance') }), 'tax paid');
  }
}

/** Lot L2: the bank stamps the domiciliation (its number and its notice). */
export async function tradeDomiciliate(t, s) {
  const ok = (res, what) => assert.ok(res.status < 300, `${what}: ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  ok(await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' }), 'domiciliation requested');
  ok(await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-16001-2027-0042', proofDocId: await s.proof('Visa de domiciliation') }), 'domiciliation stamped');
}
