import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { allocateFixedCosts } from '../../src/services/finProfitability.service.js';

// R57-1 — ECR-0026 « Rentabilité par prestation » and ECR-0197 « Rentabilité horaire » (profession libérale).

let t;
let call;
let clientId;
const DA = (n) => n * 100;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();

before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet Dr', currency: 'DZD', publicKey: 'PUB-01' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  clientId = (await call('POST', '/tiers', { kind: 'client', name: 'Patient SARL' })).body.tiers.id;
});
after(() => t.close());

const sale = (lines, extra = {}) => call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: clientId, label: 'Vente', issuedAt: daysAgo(3), dueAt: daysAgo(-30), currency: 'DZD', lines, ...extra });

describe('ECR-0026 / ECR-0197 — rentabilité par prestation et horaire', () => {
  test('without a cost entered the margin is unavailable, not zero; with it the margin and the hourly figures follow', async () => {
    const made = await sale([{ label: 'Consultation', quantity: 10, unitPrice: DA(3_000) }, { label: 'Expertise', quantity: 2, unitPrice: DA(20_000) }]);
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    let board = (await call('GET', '/rentabilite')).body;
    const consultation = () => board.prestations.find((p) => p.prestation === 'Consultation');
    assert.equal(consultation().volume, 10);
    assert.equal(consultation().ca, DA(30_000));
    assert.equal(consultation().marge, null, 'no cost entered: margin unavailable');
    assert.equal(consultation().caParHeure, null, 'no time entered: no hourly figure');
    assert.equal(board.total.coutsComplets, false);
    assert.equal(board.total.marge, null);
    assert.equal(board.total.heuresPartielles, true);

    const saved = await call('PUT', '/rentabilite/prestations', { label: ' consultation ', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(4_000) });
    assert.equal(saved.status, 200);
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(consultation().coutDirect, DA(5_000));
    assert.equal(consultation().marge, DA(25_000));
    assert.equal(consultation().ratioMarge, 0.8333);
    assert.equal(consultation().heures, 5);
    assert.equal(consultation().caParHeure, DA(6_000));
    assert.equal(consultation().margeParHeure, DA(5_000));
    assert.equal(consultation().sousCible, false, '5 000 per hour is above the 4 000 target');

    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(6_000) });
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(consultation().sousCible, true, 'the declared target is not reached');
  });

  test('a negative margin is flagged; a credit note lowers the revenue in the same proportion', async () => {
    const made = await sale([{ label: 'Audit', quantity: 1, unitPrice: DA(10_000) }]);
    await call('PUT', '/rentabilite/prestations', { label: 'Audit', directCost: DA(12_000) });
    let board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.prestations[0].margeNegative, true);
    const note = await call('POST', `/documents/${made.body.document.id}/avoirs`, { issuedAt: daysAgo(0), amountExcl: DA(5_000) });
    assert.ok(note.status < 400, JSON.stringify(note.body).slice(0, 200));
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.prestations[0].ca, DA(5_000), 'half of the invoice is credited: half of the revenue');
  });

  test('a profile with no sale stays visible and can be removed; a stranger is refused', async () => {
    const saved = await call('PUT', '/rentabilite/prestations', { label: 'Plaidoirie', directCost: DA(100) });
    let board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.prestations.length, 0);
    assert.equal(board.sansVente[0].prestation, 'Plaidoirie');
    assert.equal((await call('DELETE', `/rentabilite/prestations/${saved.body.id}`)).status, 204);
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.sansVente.length, 0);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await call('GET', '/rentabilite', undefined, stranger)).status));
  });

  test('R60-1 — occupancy rate (CAL-0161) and minimum break-even rate (CAL-0105) come from declared figures only', async () => {
    await sale([{ label: 'Consultation', quantity: 10, unitPrice: DA(3_000) }]);
    let board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.horaire.tauxOccupation, null, 'no hours available declared: no occupancy');
    assert.equal(board.horaire.tarifMinimum, null);
    assert.equal(board.horaire.tarifMinimumRaison, 'noHours', 'no time entered for the service');
    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30 });
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.horaire.heuresFacturees, 5);
    assert.equal(board.horaire.tarifMinimumRaison, 'inputsMissing', 'fixed costs and target not declared: not computed, not zero');
    board = (await call('GET', `/rentabilite?availableHours=20&fixedCosts=${DA(4_000)}&targetContribution=${DA(6_000)}`)).body;
    assert.equal(board.horaire.tauxOccupation, 25);
    assert.equal(board.horaire.tarifMinimum, DA(3_000), '(5 000 + 4 000 + 6 000) / 5 h');
    assert.equal(board.horaire.tarifReel, DA(6_000));
    assert.equal(board.horaire.sousTarifMinimum, false);
    board = (await call('GET', `/rentabilite?fixedCosts=${DA(40_000)}&targetContribution=0`)).body;
    assert.equal(board.horaire.tarifMinimum, DA(9_000), '0 is a valid declared contribution');
    assert.equal(board.horaire.sousTarifMinimum, true);
    assert.equal(board.horaire.tauxOccupation, null);
    assert.equal((await call('GET', '/rentabilite?availableHours=-3')).status, 400);
  });
});

describe('MES-0044 — tarif minimum d’équilibre d’une prestation sur le devis', () => {
  test('(coût direct + frais indirects + contribution) ÷ unités ; sans valeur saisie ou sans coût direct : non calculé, jamais 0', async () => {
    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500) });
    await call('PUT', '/rentabilite/prestations', { label: 'Audit' });
    const ask = (body) => call('POST', '/rentabilite/tarif-minimum', body);
    const ok = await ask({ prestations: [' consultation ', 'Audit', 'Inconnue'], fraisIndirects: DA(30_000), contributionCible: DA(20_000), unites: 100 });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const [consult, audit, unknown] = ok.body.prestations;
    assert.equal(consult.tarifMinimum, Math.round((DA(500) + DA(30_000) + DA(20_000)) / 100));
    assert.deepEqual([audit.tarifMinimum, audit.raison], [null, 'costMissing']);
    assert.deepEqual([unknown.tarifMinimum, unknown.raison], [null, 'noProfile']);
    const missing = await ask({ prestations: ['Consultation'], fraisIndirects: DA(30_000) });
    assert.deepEqual([missing.body.prestations[0].tarifMinimum, missing.body.prestations[0].raison], [null, 'inputsMissing']);
    assert.equal((await ask({ prestations: [] })).status, 400);
  });
});

describe('point 14 — achats rattachés aux prestations', () => {
  test('une ligne d’achat rattachée remplace le coût saisi pour la période ; détachée, la saisie revient', async () => {
    await sale([{ label: 'Pose', quantity: 4, unitPrice: DA(10_000) }]);
    const profile = (await call('PUT', '/rentabilite/prestations', { label: 'Pose', directCost: DA(1_000) })).body;
    const supplierId = (await call('POST', '/tiers', { kind: 'supplier', name: 'Fournisseur A' })).body.tiers.id;
    const bought = await call('POST', '/documents', { docType: 'invoice', kind: 'purchase', number: 'FA-77', contactId: supplierId, label: 'Matériel', issuedAt: daysAgo(2), dueAt: daysAgo(-30), currency: 'DZD', lines: [{ label: 'Câbles', quantity: 1, unitPrice: DA(6_000) }, { label: 'Fournitures bureau', quantity: 1, unitPrice: DA(2_000) }] });
    assert.equal(bought.status, 201, JSON.stringify(bought.body).slice(0, 300));
    const pose = async () => (await call('GET', '/rentabilite')).body.prestations.find((p) => p.prestation === 'Pose');
    assert.deepEqual([(await pose()).coutDirect, (await pose()).sourceCout], [DA(4_000), 'saisie'], 'not attached: 4 × the cost entered');

    const lines = (await call('GET', '/rentabilite/achats')).body.lignes;
    assert.equal(lines.length, 2);
    const cables = lines.find((l) => l.libelle === 'Câbles');
    assert.equal(cables.prestationId, null);
    const attached = await call('PUT', `/rentabilite/achats/${cables.id}`, { serviceProfileId: profile.id });
    assert.equal(attached.status, 200);
    assert.deepEqual([(await pose()).coutDirect, (await pose()).sourceCout, (await pose()).marge], [DA(6_000), 'achats', DA(34_000)], 'the attached purchase is the cost');
    assert.equal((await call('GET', '/rentabilite/achats')).body.lignes.find((l) => l.id === cables.id).prestationId, profile.id);

    await call('PUT', `/rentabilite/achats/${cables.id}`, { serviceProfileId: null });
    assert.equal((await pose()).sourceCout, 'saisie', 'detached: back to the cost entered');
    assert.equal((await call('PUT', `/rentabilite/achats/${cables.id}`, { serviceProfileId: '00000000-0000-4000-8000-000000000000' })).body.error.details.reason, 'serviceNotFound');
    assert.equal((await call('PUT', '/rentabilite/achats/00000000-0000-4000-8000-000000000000', { serviceProfileId: profile.id })).body.error.details.reason, 'lineNotFound');
  });
});

describe('R60-46 — la rentabilité ouverte à la micro-entreprise (MES-0305, 0321)', () => {
  test('une micro-entreprise déclare un produit et obtient son tarif minimum d’équilibre', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Boulangerie', currency: 'DZD', publicKey: 'PUB-05' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const micro = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    assert.equal((await micro('PUT', '/rentabilite/prestations', { label: 'Pain complet', directCost: DA(40) })).status < 400, true);
    const res = await micro('POST', '/rentabilite/tarif-minimum', { prestations: ['Pain complet'], fraisIndirects: DA(10_000), contributionCible: DA(5_000), unites: 1_000 });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.prestations[0].tarifMinimum, Math.round((DA(40) + DA(10_000) + DA(5_000)) / 1_000));
    assert.equal((await micro('GET', '/rentabilite')).status, 200);
  });
});

describe('TST-00085 / TST-00140 — the fee grid and the catalogue of services are versioned', () => {
  test('a change keeps the previous values with their date; a save that changes nothing makes no version; a stranger sees nothing', async () => {
    const first = await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(4_000) });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const id = first.body.id;
    let h = (await call('GET', `/rentabilite/prestations/${id}/historique`)).body;
    assert.deepEqual([h.versions.length, h.versions[0].version, h.versions[0].current], [1, 1, true], 'a new service is version 1, no earlier one');

    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(4_000) });
    h = (await call('GET', `/rentabilite/prestations/${id}/historique`)).body;
    assert.equal(h.versions.length, 1, 'the same values: no new version');

    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(6_000) });
    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(700), minutesPerUnit: 30, targetHourly: DA(6_000) });
    h = (await call('GET', `/rentabilite/prestations/${id}/historique`)).body;
    assert.deepEqual(h.versions.map((v) => v.version), [3, 2, 1], 'newest first');
    assert.deepEqual([h.versions[0].values.directCost, h.versions[0].values.targetHourly], [DA(700), DA(6_000)]);
    assert.deepEqual([h.versions[1].values.directCost, h.versions[1].values.targetHourly], [DA(500), DA(6_000)], 'version 2 is what the last change replaced');
    assert.deepEqual([h.versions[2].values.directCost, h.versions[2].values.targetHourly], [DA(500), DA(4_000)]);
    assert.ok(h.versions[1].at && h.versions[1].by, 'each earlier version has its date and its author');

    const stranger = await t.adult();
    assert.equal((await t.request('GET', `/fin/entreprise/rentabilite/prestations/${id}/historique`, { user: stranger, headers: { 'X-Organisation': 'unknown' } })).status >= 400, true);
    assert.equal((await call('GET', '/rentabilite/prestations/00000000-0000-0000-0000-000000000000/historique')).body.error.details.reason, 'serviceNotFound');
  });
});

describe('Point 19 — fixed costs shared between the services', () => {
  test('by revenue (default) or by direct cost; the shares add up to the fixed costs; nothing is shared without its base', () => {
    const two = [{ ca: 300, coutDirect: 100 }, { ca: 700, coutDirect: 300 }];
    assert.deepEqual(allocateFixedCosts(two, 1000).parts, [300, 700]);
    assert.deepEqual(allocateFixedCosts(two, 1000, 'coutDirect').parts, [250, 750]);
    // The last units go to the largest remainders: 100 over three equal bases = 34 + 33 + 33, never 99 or 101.
    const three = allocateFixedCosts([{ ca: 1 }, { ca: 1 }, { ca: 1 }], 100).parts;
    assert.deepEqual(three, [34, 33, 33]);
    assert.equal(three.reduce((sum, p) => sum + p, 0), 100);
    // 0 is a valid declaration of fixed costs; an absent one is not.
    assert.deepEqual(allocateFixedCosts(two, 0).parts, [0, 0]);
    assert.equal(allocateFixedCosts(two, undefined).raison, 'noFixedCosts');
    assert.equal(allocateFixedCosts([{ ca: 10, coutDirect: null }, { ca: 20, coutDirect: 5 }], 100, 'coutDirect').raison, 'costsMissing');
    assert.equal(allocateFixedCosts([], 100).raison, 'noService');
    assert.equal(allocateFixedCosts([{ ca: 0 }], 100).raison, 'noBase');
  });

  test('on the screen figures: the shares per service, the result after fixed costs, and the reason when it cannot be shared', async () => {
    await sale([{ label: 'Consultation', quantity: 10, unitPrice: DA(3_000) }, { label: 'Expertise', quantity: 2, unitPrice: DA(20_000) }]);
    let board = (await call('GET', '/rentabilite')).body;
    assert.deepEqual([board.repartition.raison, board.repartition.fraisFixes], ['noFixedCosts', null]);
    assert.equal(board.prestations[0].fraisFixes, null);

    board = (await call('GET', `/rentabilite?fixedCosts=${DA(7_000)}`)).body;
    const by = (name) => board.prestations.find((p) => p.prestation === name);
    assert.equal(board.repartition.cle, 'ca');
    assert.equal(by('Consultation').fraisFixes, DA(3_000));
    assert.equal(by('Expertise').fraisFixes, DA(4_000));
    assert.equal(by('Consultation').resultatApresFraisFixes, null, 'no direct cost: no result, not the share alone');
    assert.equal(by('Consultation').coutComplet, null, 'no direct cost: no full cost');

    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500) });
    board = (await call('GET', `/rentabilite?fixedCosts=${DA(7_000)}`)).body;
    assert.equal(by('Consultation').resultatApresFraisFixes, DA(30_000) - DA(5_000) - DA(3_000));
    // « Coût total chargé »: the direct cost plus the share of fixed costs.
    assert.equal(by('Consultation').coutComplet, DA(5_000) + DA(3_000));
    assert.equal(by('Expertise').coutComplet ?? null, by('Expertise').coutDirect === null ? null : by('Expertise').coutDirect + DA(4_000));

    // By direct cost, a service without one cannot be a base: said with the reason, no share.
    board = (await call('GET', `/rentabilite?fixedCosts=${DA(7_000)}&allocationKey=coutDirect`)).body;
    assert.equal(board.repartition.raison, 'costsMissing');
    assert.equal(board.prestations.every((p) => p.fraisFixes === null), true);
    assert.equal((await call('GET', '/rentabilite?allocationKey=nothing')).status, 400);
  });
});
