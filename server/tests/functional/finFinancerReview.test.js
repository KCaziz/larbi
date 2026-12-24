import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PDF } from '../helpers/fixtures.js';

// R57-3 — ECR-0134 (portefeuille, classer), ECR-0135 (annoter), ECR-0137 (scénarios fournis par l'entreprise), ECR-0285 (pipeline).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(sharedItems = ['profile', 'projects']) {
  const admin = await t.admin();
  const banker = await t.adult();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Banque Exemple', kind: 'financer' } })).body.espace;
  await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: banker.email } });
  const offer = (await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { partnerName: 'Banque Exemple', partnerType: 'bank', authorization: 'AGR-TEST-001', verifiedAt: new Date().toISOString(), title: 'Crédit', description: 'PME', spaceId: space.id } })).body.offre;
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06', wilaya: 'Alger' } });
  const businessId = created.body.entreprise.id;
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': businessId }, json });
  const made = await call('POST', '/partenaires/demandes', { offerId: offer.id, motive: 'Machine', sharedItems, consent: true });
  assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 300));
  const request = made.body.demande;
  const base = `/fin/partenaire/espaces/${space.id}`;
  const bank = (method, path, json) => t.request(method, `${base}${path}`, { user: banker, json });
  return { bank, call, request, businessId, banker, owner };
}

describe('ECR-0285 / ECR-0134 — pipeline et classement', () => {
  test('the pipeline counts complete files and late requests; a file is ranked, and the ranking can be removed', async () => {
    const { bank, request } = await setUp();
    let files = (await bank('GET', '/dossiers')).body;
    assert.equal(files.synthese.dossiers, 1);
    assert.equal(files.synthese.tauxComplets, 1, 'no request open: complete');
    assert.equal(files.synthese.nonClasses, 1);
    await bank('POST', `/dossiers/${request.id}/messages`, { kind: 'piece', body: 'Bilan 2025 ?', dueAt: '2020-01-01' });
    files = (await bank('GET', '/dossiers')).body;
    assert.equal(files.synthese.tauxComplets, 0);
    assert.equal(files.synthese.demandesEnRetard, 1);
    assert.equal((await bank('PUT', `/dossiers/${request.id}/classement`, { ranking: 'prioritaire' })).status, 200);
    files = (await bank('GET', '/dossiers')).body;
    assert.equal(files.dossiers[0].ranking, 'prioritaire');
    assert.equal(files.synthese.parClassement.prioritaire, 1);
    assert.equal((await bank('PUT', `/dossiers/${request.id}/classement`, { ranking: 'inconnu' })).status, 400);
    await bank('PUT', `/dossiers/${request.id}/classement`, { ranking: null });
    assert.equal((await bank('GET', '/dossiers')).body.synthese.nonClasses, 1);
  });
});

describe('ECR-0135 — annoter', () => {
  test('a note is kept on the financer side, in the file, and a stranger cannot write', async () => {
    const { bank, request } = await setUp();
    assert.equal((await bank('POST', `/dossiers/${request.id}/annotations`, { target: 'dashboard', body: 'Trésorerie à revoir' })).status, 201);
    const file = (await bank('GET', `/dossiers/${request.id}`)).body.dossier;
    assert.equal(file.annotations.length, 1);
    assert.equal(file.annotations[0].texte, 'Trésorerie à revoir');
    const stranger = await t.adult();
    const denied = await t.request('POST', `/fin/partenaire/espaces/${file.offer ? '' : ''}x/dossiers/${request.id}/annotations`, { user: stranger, json: { target: 'a', body: 'b' } });
    assert.ok([403, 404].includes(denied.status));
  });
});

describe('ECR-0137 — scénarios fournis par l\'entreprise', () => {
  test('the funding plans of the shared projects are laid side by side; an old plan is flagged; nothing without the project item', async () => {
    const { bank, request, businessId } = await setUp();
    let file = (await bank('GET', `/dossiers/${request.id}`)).body.dossier;
    assert.deepEqual(file.partage.scenarios, [], 'projects shared, none with a funding plan');
    const project = await t.prisma.finBusinessProject.create({ data: { businessId, name: 'Atelier Oran', nature: 'commerce', budget: 8_000_000, currency: 'DZD', initialWorkingCapital: 1_000_000 } });
    const old = new Date(Date.now() - 200 * 86_400_000);
    await t.prisma.finBusinessProjectFunding.create({ data: { projectId: project.id, kind: 'apport_dinars', label: 'Apport', amount: 5_000_000, currency: 'DZD', status: 'confirmed', createdById: 'x' } });
    await t.prisma.finBusinessProjectFunding.create({ data: { projectId: project.id, kind: 'credit', label: 'Crédit', amount: 3_000_000, currency: 'DZD', status: 'planned', annualCostRate: 0.07, durationMonths: 60, createdById: 'x' } });
    file = (await bank('GET', `/dossiers/${request.id}`)).body.dossier;
    const s = file.partage.scenarios[0];
    assert.equal(s.projet, 'Atelier Oran');
    assert.equal(s.besoin, 9_000_000);
    assert.equal(s.apport, 5_000_000);
    assert.equal(s.dette, 3_000_000);
    assert.equal(s.dureeMois, 60);
    assert.equal(s.manque, 4_000_000, 'only the confirmed apport is secured');
    assert.equal(s.obsolete, false);
    await t.prisma.finBusinessProject.update({ where: { id: project.id }, data: { updatedAt: old } });
    await t.prisma.finBusinessProjectFunding.updateMany({ where: { projectId: project.id }, data: { updatedAt: old } });
    file = (await bank('GET', `/dossiers/${request.id}`)).body.dossier;
    assert.equal(file.partage.scenarios[0].obsolete, true, 'not touched for over 90 days: outdated warning');
  });
});

// R60-3 — ECR-0135 (comparer deux périodes), ECR-0136 (pièce du coffre jointe à une réponse), ECR-0137 (export du tableau).
const form = (bytes) => {
  const f = new FormData();
  f.append('file', new Blob([bytes], { type: 'application/pdf' }), 'bilan.pdf');
  return f;
};

describe('R60-3 — comparer, joindre une pièce, exporter', () => {
  test('two months are compared only when the dashboard is shared; a missing figure gives no gap', async () => {
    const { bank, request } = await setUp();
    const refused = await bank('GET', `/dossiers/${request.id}/comparaison?a=2026-10&b=2026-11`);
    assert.equal(refused.status, 403, 'the dashboard is not shared in this file');
    assert.equal(refused.body.error.details.reason, 'notShared');
    assert.equal((await bank('GET', `/dossiers/${request.id}/comparaison?a=2026-13&b=2026-11`)).status, 400);
  });

  test('with the dashboard shared, each figure of two months is laid side by side with its gap', async () => {
    const { bank, request } = await setUp(['profile', 'dashboard']);
    const cmp = await bank('GET', `/dossiers/${request.id}/comparaison?a=2026-10&b=2026-11`);
    assert.equal(cmp.status, 200, JSON.stringify(cmp.body).slice(0, 300));
    assert.deepEqual(cmp.body.periodes, { a: '2026-10', b: '2026-11' });
    assert.deepEqual(cmp.body.lignes.map((l) => l.cle), ['tresorerie', 'encaissements', 'creances', 'dettes', 'echu']);
    for (const l of cmp.body.lignes) {
      if (l.a === null || l.b === null) assert.equal(l.ecart, null, `${l.cle}: no gap without both figures`);
      else assert.equal(l.ecart, l.b - l.a);
    }
  });

  test('a vault document joined to an answer is read by the financer until it is revoked; a confidential one cannot be joined', async () => {
    const { bank, call, request, owner, businessId } = await setUp();
    const doc = (await call('POST', '/coffre', { type: 'fiscal', titre: 'Bilan 2025' })).body.document;
    const secret = (await call('POST', '/coffre', { type: 'fiscal', titre: 'Note interne', confidentiel: true })).body.document;
    const empty = (await call('POST', '/coffre', { type: 'fiscal', titre: 'Sans fichier' })).body.document;
    const up = await t.request('POST', `/fin/entreprise/coffre/${doc.id}/fichier`, { user: owner, headers: { 'X-Organisation': businessId }, form: form(PDF) });
    assert.equal(up.status, 201, JSON.stringify(up.body).slice(0, 200));
    const asked = (await bank('POST', `/dossiers/${request.id}/messages`, { kind: 'piece', body: 'Bilan 2025 ?' })).body.message;
    assert.equal((await call('POST', `/partenaires/demandes/${request.id}/messages`, { body: 'Voici', vaultDocId: empty.id })).body.error.details.reason, 'vaultDocNoFile');
    if (secret) assert.equal((await call('POST', `/partenaires/demandes/${request.id}/messages`, { body: 'Voici', vaultDocId: secret.id })).status, 404);
    const answered = await call('POST', `/partenaires/demandes/${request.id}/messages`, { body: 'Le bilan', replyToId: asked.id, vaultDocId: doc.id });
    assert.equal(answered.status, 201, JSON.stringify(answered.body).slice(0, 200));
    const msg = answered.body.message;
    const file = await bank('GET', `/dossiers/${request.id}/messages/${msg.id}/fichier`);
    assert.equal(file.status, 200);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await t.request('GET', `/fin/partenaire/espaces/x/dossiers/${request.id}/messages/${msg.id}/fichier`, { user: stranger })).status));
    await call('POST', `/coffre/${doc.id}/revoquer`, { motif: 'Remplacé par la version certifiée' });
    const gone = await bank('GET', `/dossiers/${request.id}/messages/${msg.id}/fichier`);
    assert.equal(gone.status, 404);
    assert.equal(gone.body.error.details.reason, 'documentWithdrawn');
  });

  test('the scenarios table is exported as CSV only with the projects shared', async () => {
    const { bank, request } = await setUp();
    const csv = await bank('GET', `/dossiers/${request.id}/scenarios/export`);
    assert.equal(csv.status, 200);
    assert.match(csv.text ?? (typeof csv.body === 'string' ? csv.body : ''), /projet;devise;besoin/);
  });
});
