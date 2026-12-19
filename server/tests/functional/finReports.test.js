import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07): management reports.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-05' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const call = as(owner);
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  // Its invoices carry VAT: a micro-enterprise above the IFU threshold, under the real regime.
  await ok('PUT', '/fiscalite/regime', { regime: 'reel' });
  return { owner, businessId, as, call, ok };
}

async function someSales(ok) {
  const atlas = (await ok('POST', '/tiers', { kind: 'client', name: 'Atlas' })).tiers;
  const beton = (await ok('POST', '/tiers', { kind: 'client', name: 'Béton Plus' })).tiers;
  const late = (await ok('POST', '/documents', { kind: 'sale', contactId: atlas.id, label: 'Livraison', issuedAt: day(-40), dueAt: day(-35), amountExcl: 100_000, taxAmount: 19_000, currency: 'DZD' })).document;
  await ok('POST', `/documents/${late.id}/reglements`, { value: 50_000, receivedAt: day(-20), currency: 'DZD' });
  await ok('POST', '/documents', { kind: 'sale', contactId: beton.id, label: 'Chantier', issuedAt: day(-5), dueAt: day(25), amountExcl: 200_000, taxAmount: 0, currency: 'DZD' });
  return { atlas, beton };
}

describe('ECR-0149 / ECR-0150 — catalogue and builder', () => {
  test('aged receivables, sales by customer; only pre-approved columns; models saved; one currency', async () => {
    const { ok, call } = await setUp();
    const home = await ok('GET', '/rapports');
    assert.equal(home.catalogue.length, 6);
    assert.equal(home.aucunHistorique, true, '« Aucun historique : modèle vierge »');
    await someSales(ok);
    const period = { du: day(-60), au: day(0) };

    const aged = (await ok('POST', '/rapports/apercu', { ...period, rapport: 'creances' })).resultat;
    assert.deepEqual(aged.lignes.map((l) => [l.groupes[0], l.valeurs[0]]), [['nonEchu', 200_000], ['retard31_60', 69_000]]);
    assert.equal(aged.totaux[0], 269_000);

    const sales = (await ok('POST', '/rapports/apercu', { ...period, rapport: 'ventes' })).resultat;
    const atlasLine = sales.lignes.find((l) => l.groupes[0] === 'Atlas');
    assert.deepEqual(atlasLine.valeurs, [100_000, 50_000, 69_000, 1]);

    const bad = { source: 'documents', mesures: [{ champ: 'salaire', agregation: 'somme' }], groupements: ['mois'] };
    const control = await ok('POST', '/rapports/controle', { definition: bad });
    assert.equal(control.valide, false);
    assert.equal(control.problemes[0].raison, 'fieldNotAllowed');
    assert.equal((await call('POST', '/rapports/apercu', { ...period, definition: bad })).body.error.details.reason, 'fieldNotAllowed', '« Champ hors droit : refus »');

    const definition = { source: 'documents', mesures: [{ champ: 'montantTTC', agregation: 'moyenne' }, { champ: 'nombre', agregation: 'nombre' }], groupements: ['etat'], filtres: { sens: 'vente' } };
    const model = (await ok('POST', '/rapports/modeles', { nom: 'Panier moyen', definition })).modele;
    assert.equal((await call('POST', '/rapports/modeles', { nom: 'Panier moyen', definition })).body.error.details.reason, 'templateNameTaken');
    const byState = (await ok('POST', '/rapports/apercu', { ...period, modeleId: model.id })).resultat;
    assert.deepEqual(byState.lignes.map((l) => l.groupes[0]).sort(), ['impayee', 'partielle']);
    assert.equal((await call('POST', '/rapports/apercu', { ...period, rapport: 'ventes', devise: 'EUR' })).body.error.details.reason, 'currencyNotAvailable');
  });
});

describe('ECR-0151 — generated reports, shares, audit', () => {
  test('immutable numbered snapshots, CSV, a short link opened then cancelled (410), audit; readers do not generate', async () => {
    const { ok, call, as, businessId } = await setUp();
    await someSales(ok);
    const period = { du: day(-60), au: day(0) };
    const first = (await ok('POST', '/rapports/generes', { ...period, rapport: 'ventes', titre: 'Ventes par client' })).rapport;
    assert.equal(first.numero, 1);
    assert.equal(first.version, 1);
    await ok('POST', '/documents', { kind: 'sale', label: 'Comptant', issuedAt: day(-1), amountExcl: 1_000_000, taxAmount: 0, currency: 'DZD' });
    const second = (await ok('POST', '/rapports/generes', { ...period, rapport: 'ventes', titre: 'Ventes par client' })).rapport;
    assert.equal(second.version, 2);
    const again = (await ok('GET', `/rapports/generes/${first.id}`)).rapport;
    assert.deepEqual(again.resultat.totaux, first.resultat.totaux, 'a snapshot never changes');
    assert.notDeepEqual(second.resultat.totaux, first.resultat.totaux);
    const csv = await call('GET', `/rapports/generes/${first.id}/export`);
    assert.equal(csv.status, 200);
    assert.match(csv.text, /Reste dû/);

    const shared = await ok('POST', `/rapports/generes/${first.id}/partages`, { destinataire: 'Banque Atlas', joursValidite: 7 });
    assert.ok(shared.secret);
    assert.equal((await call('POST', `/rapports/generes/${first.id}/partages`, { destinataire: 'Banque Atlas', joursValidite: 60 })).status, 400, 'a short link: 30 days at most');
    const opened = await t.request('GET', `/rapports-partages/${shared.secret}`);
    assert.equal(opened.status, 200);
    assert.equal(opened.body.destinataire, 'Banque Atlas');
    assert.equal((await t.request('GET', `/rapports-partages/${shared.secret}/csv`)).status, 200);
    const audit = await ok('GET', `/rapports/generes/${first.id}/audit`);
    assert.deepEqual(audit.evenements.map((e) => e.action), ['generated', 'downloaded', 'shared', 'recipientOpened', 'recipientDownloaded']);

    await ok('POST', `/rapports/generes/${first.id}/partages/${shared.partage.id}/annuler`, {});
    assert.equal((await t.request('GET', `/rapports-partages/${shared.secret}`)).status, 410, '« Lien expiré : demander nouveau »');
    assert.equal((await call('POST', `/rapports/generes/${first.id}/partages/${shared.partage.id}/annuler`, {})).status, 409);
    const history = (await ok('GET', '/rapports/historique')).rapports;
    assert.equal(history.length, 2);
    assert.equal(history.find((r) => r.id === first.id).partages[0].statut, 'annule');

    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    assert.equal((await as(reader)('GET', '/rapports/historique')).status, 200);
    assert.equal((await as(reader)('POST', '/rapports/generes', { ...period, rapport: 'ventes' })).status, 403);
  });
});
