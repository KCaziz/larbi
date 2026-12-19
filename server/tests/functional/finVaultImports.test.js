import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { boot } from '../helpers/server.js';
import { fileForm, HOSTILE, PDF } from '../helpers/fixtures.js';

// ECR-0006 (the vault) and ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (imports), 2026-12-07.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function setUp(publicKey = 'PUB-05') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const as = (user) => (method, path, json, form) => t.request(method, `/fin/entreprise${path}`, { user, headers, json, form });
  const call = as(owner);
  const ok = async (method, path, json, form) => {
    const res = await call(method, path, json, form);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, businessId, as, call, ok };
}

const pdf = (name = 'piece.pdf') => fileForm(PDF, { name, type: 'application/pdf' });
const csvForm = (text, name = 'import.csv') => fileForm(Buffer.from(text, 'utf8'), { name, type: 'text/csv' });

describe('ECR-0006 — the document vault', () => {
  test('versions with fingerprints, expiry reminder, confidentiality, revocation, the invoices’ scans, export', async () => {
    const { ok, call, as, owner, businessId } = await setUp();
    assert.equal((await ok('GET', '/coffre')).vide, true, '« Coffre vide : déposer première pièce »');

    const kbis = (await ok('POST', '/coffre', { type: 'juridique', titre: 'Registre du commerce', date: inDays(-300), expireLe: inDays(10) })).document;
    await ok('POST', `/coffre/${kbis.id}/fichier`, undefined, pdf('rc.pdf'));
    await ok('POST', `/coffre/${kbis.id}/fichier`, undefined, pdf('rc-2026.pdf'));
    assert.equal((await call('POST', `/coffre/${kbis.id}/fichier`, undefined, fileForm(HOSTILE['ZIP renamed to .pdf'].bytes, { name: 'x.pdf', type: 'application/pdf' }))).status, 415, 'refused by content');
    let view = await ok('GET', '/coffre');
    const doc = view.documents.find((d) => d.id === kbis.id);
    assert.equal(doc.version, 2);
    assert.equal(doc.versions.length, 2);
    assert.match(doc.versions[0].empreinte, /^[0-9a-f]{64}$/);
    assert.equal(doc.expiration.etat, 'bientot');
    assert.equal(view.totaux.bientotExpires, 1);
    const reminders = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'vault_expiry' } });
    assert.equal(reminders.length, 1);
    await ok('GET', '/coffre');
    assert.equal(await t.prisma.finNotification.count({ where: { userId: owner.id, type: 'vault_expiry' } }), 1, 'reminded once');
    assert.equal((await call('GET', `/coffre/${kbis.id}/fichier`)).status, 200);

    // A confidential document does not exist for a collaborator.
    const secret = (await ok('POST', '/coffre', { type: 'banque', titre: 'Contrat de prêt', confidentiel: true })).document;
    const colleague = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: colleague.id, email: colleague.email, role: 'collaborator', status: 'active', acceptedAt: new Date() } });
    const asColleague = as(colleague);
    const seen = (await asColleague('GET', '/coffre')).body;
    assert.ok(!seen.documents.some((d) => d.id === secret.id));
    assert.equal((await asColleague('GET', `/coffre/${secret.id}/fichier`)).status, 404);
    assert.equal((await asColleague('POST', '/coffre', { type: 'autre', titre: 'x', confidentiel: true })).body.error.details.reason, 'confidentialNotAllowed');

    // The scan of a purchase appears, with the object it belongs to.
    const supplier = (await ok('POST', '/tiers', { kind: 'supplier', name: 'Aciérie' })).tiers;
    const purchase = (await ok('POST', '/documents', { docType: 'invoice', kind: 'purchase', contactId: supplier.id, number: 'A-9', label: 'Tôles', issuedAt: inDays(-5), amountExcl: 100_000, taxAmount: 0, currency: 'DZD' })).document;
    await ok('POST', `/documents/${purchase.id}/justificatif`, undefined, pdf('facture.pdf'));
    view = await ok('GET', '/coffre?type=facture');
    assert.equal(view.documents.length, 1);
    assert.equal(view.documents[0].origine, 'achat');
    assert.equal(view.documents[0].tiers.nom, 'Aciérie');

    await ok('POST', `/coffre/${kbis.id}/revoquer`, { motif: 'Remplacé par la nouvelle immatriculation' });
    assert.ok(!(await ok('GET', '/coffre')).documents.some((d) => d.id === kbis.id), 'revoked: not current');
    assert.equal((await ok('GET', '/coffre?revoques=true')).documents.find((d) => d.id === kbis.id).statut, 'revoque');
    assert.equal((await call('POST', `/coffre/${kbis.id}/fichier`, undefined, pdf())).status, 409);
    const csv = await call('GET', '/coffre/export');
    assert.equal(csv.status, 200);
    assert.match(csv.text, /Empreinte SHA-256/);
  });
});

describe('ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 — imports', () => {
  test('CSV of third parties: columns proposed, tested line by line, applied, re-import creates nothing; history', async () => {
    const { ok, call } = await setUp();
    assert.equal((await call('GET', '/imports/modeles/tiers')).status, 200);
    const text = 'Raison sociale;Type;Email;Téléphone\n"Atlas; Distribution";client;atlas@exemple.dz;0550000000\nBéton Plus;fournisseur;;\nInconnu;partenaire;;\nAtlas; Distribution;client;;\n';
    const read = await ok('POST', '/imports/lire?type=tiers', undefined, csvForm(text));
    assert.equal(read.fichier.format, 'csv');
    assert.equal(read.correspondance.nom, 0);
    assert.equal(read.correspondance.type, 1);
    assert.equal(read.lignes[0][0], 'Atlas; Distribution', 'quotes respected');
    const body = { type: 'tiers', correspondance: read.correspondance, lignes: read.lignes };
    const report = (await ok('POST', '/imports/verifier', body)).rapport;
    assert.equal(report.acceptees, 2);
    assert.equal(report.rejetees, 2);
    assert.deepEqual(report.rejets.map((r) => [r.ligne, r.champ]), [[4, 'type'], [5, 'type']]);
    assert.equal(await t.prisma.finBusinessContact.count(), 0, 'testing writes nothing');

    const fichier = { nom: 'tiers.csv', empreinte: read.fichier.empreinte, format: 'csv' };
    assert.equal((await call('POST', '/imports', { ...body, fichier })).body.error.details.reason, 'importInvalid');
    const done = await ok('POST', '/imports', { ...body, fichier, seulementAcceptees: true });
    assert.equal(done.import.statut, 'partiel');
    assert.equal(done.rapport.creees, 2);
    assert.equal((await call('POST', '/imports', { ...body, fichier, seulementAcceptees: true })).body.error.details.reason, 'nothingToImport');
    const clean = { type: 'tiers', correspondance: read.correspondance, lignes: read.lignes.slice(0, 2) };
    assert.equal((await call('POST', '/imports', { ...clean, fichier })).body.error.details.reason, 'nothingToImport', 'already there: nothing twice');

    const again = await ok('POST', '/imports/lire?type=tiers', undefined, csvForm(text));
    assert.equal(again.dejaImporte.type, 'tiers');
    const view = await ok('GET', '/imports');
    const tiers = view.types.find((x) => x.type === 'tiers');
    assert.equal(tiers.dernier.statut, 'partiel');
    assert.equal(tiers.latenceJours, 0);
    assert.equal(view.historique.length, 1);
  });

  test('under the IFU, an imported sale with VAT is refused at the check, not only at the import', async () => {
    const { ok } = await setUp('PUB-05');
    const read = await ok('POST', '/imports/lire?type=factures', undefined, csvForm('Sens;N° facture;Date;Libellé;Montant HT;TVA\nvente;F-9;15/01/2026;Janvier;1000;190\nvente;F-10;16/01/2026;Février;500;0\n'));
    const report = (await ok('POST', '/imports/verifier', { type: 'factures', correspondance: read.correspondance, lignes: read.lignes })).rapport;
    assert.equal(report.acceptees, 1);
    assert.deepEqual(report.rejets.map((r) => r.raison), ['noVatUnderIfu']);
  });

  test('Excel invoices: amounts, dates, currency, a new third party created; entries must balance; rights by type', async () => {
    const { ok, call } = await setUp();
    // Its sales carry VAT: under the real regime (under the IFU they could not).
    await ok('PUT', '/fiscalite/regime', { regime: 'reel' });
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Factures');
    sheet.addRow(['Sens', 'N° facture', 'Date', 'Échéance', 'Client', 'Libellé', 'Montant HT', 'TVA', 'Devise']);
    sheet.addRow(['vente', 'F-1', new Date(Date.UTC(2026, 0, 15)), '14/02/2026', 'Atlas', 'Janvier', '1 000,50', '190,10', 'DZD']);
    sheet.addRow(['achat', 'A-1', '2026-01-20', '', 'Béton Plus', 'Ciment', 2500, '', '']);
    sheet.addRow(['vente', 'F-2', '2026-01-31', '', 'Atlas', 'Export', '100', '0', 'EUR']);
    sheet.addRow(['vente', 'F-3', '31/02/2026', '', '', 'Erreur', '100', '', '']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const read = await ok('POST', '/imports/lire?type=factures', undefined, fileForm(buffer, { name: 'factures.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    assert.equal(read.fichier.format, 'xlsx');
    assert.equal(read.correspondance.montantHT, 6);
    const body = { type: 'factures', correspondance: read.correspondance, lignes: read.lignes };
    const report = (await ok('POST', '/imports/verifier', body)).rapport;
    assert.equal(report.acceptees, 2);
    assert.deepEqual(report.rejets.map((r) => [r.ligne, r.raison]), [[4, 'currency'], [5, 'date']]);
    assert.equal(report.totaux.montantHT, 100_050 + 250_000);
    assert.equal(report.aCreer.tiers, 2);
    const done = await ok('POST', '/imports', { ...body, fichier: { nom: 'factures.xlsx', empreinte: read.fichier.empreinte, format: 'xlsx' }, seulementAcceptees: true });
    assert.equal(done.rapport.creees, 2);
    assert.equal(done.rapport.tiersCrees, 2);
    const sale = await t.prisma.finBusinessDocument.findFirst({ where: { number: 'F-1' }, include: { contact: true } });
    assert.equal(sale.amountExcl, 100_050);
    assert.equal(sale.taxAmount, 19_010);
    assert.equal(sale.contact.name, 'Atlas');
    assert.equal(sale.dueAt.toISOString().slice(0, 10), '2026-02-14');

    // Accounting entries: an unbalanced piece is refused, nothing is half imported. R42 (2026-12-10): the
    // double-entry books (ECR-0243 to ECR-0249) are the Startup's, the PME's and the PMI's — a micro-enterprise
    // does not import entries.
    const entries = 'journal;piece;date;compte;libelle;debit;credit\nVT;1;2026-01-15;411;Vente;119;0\nVT;1;2026-01-15;701;Vente;0;100\n';
    assert.equal((await call('POST', '/imports/lire?type=ecritures', undefined, csvForm(entries))).body.error.details.reason, 'importTypeNotAllowed');
    const pme = await setUp('PUB-06');
    const er = await pme.ok('POST', '/imports/lire?type=ecritures', undefined, csvForm(entries));
    const eb = { type: 'ecritures', correspondance: er.correspondance, lignes: er.lignes };
    const check = (await pme.ok('POST', '/imports/verifier', eb)).rapport;
    assert.equal(check.rejets[0].raison, 'unbalanced');
    assert.equal((await pme.call('POST', '/imports', { ...eb, fichier: { nom: 'e.csv', empreinte: er.fichier.empreinte, format: 'csv' }, seulementAcceptees: true })).body.error.details.reason, 'importInvalid');

    // A public without stock does not import items.
    const startup = await setUp('PUB-03');
    assert.equal((await startup.call('POST', '/imports/verifier', { type: 'articles', correspondance: { nom: 0, unite: 1 }, lignes: [['a', 'u']] })).body.error.details.reason, 'importTypeNotAllowed');
    assert.equal((await call('POST', '/imports/lire', undefined, fileForm(Buffer.from([0, 1, 2, 3, 4, 5]), { name: 'x.csv', type: 'text/csv' }))).status, 415);
  });
});
