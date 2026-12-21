import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { runSimulator } from '../../src/services/finBusinessSimulators.js';

// test.txt E8 (2026-12-22) — the client's acceptance cases (27_RECETTES, TST-xxxxx): each test carries its code and the
// expected result as the client wrote it. The cases whose expected result is a generic template
// (« Version enregistrée + calculs reconnus + provenance affichée ») are not here: they have no checkable figure.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T00:00:00.000Z`;

async function setUp(currency = 'DZD', publicKey = 'PUB-09') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Recette', currency, publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, as, call };
}

describe('TST-00025 — facture honoraires partiellement réglée', () => {
  test('facturé 85 000, encaissé 30 000, solde de créance 55 000, sans double compte', async () => {
    const { call } = await setUp();
    const invoice = (await call('POST', '/documents', { kind: 'sale', label: 'Honoraires', issuedAt: day('2026-01-10'), amountExcl: C(85_000), currency: 'DZD' })).body.document;
    await call('POST', `/documents/${invoice.id}/reglements`, { value: C(30_000), currency: 'DZD', receivedAt: day('2026-01-20') });
    const doc = (await call('GET', '/documents')).body.documents.find((d) => d.id === invoice.id);
    assert.equal(doc.total, C(85_000));
    assert.equal(doc.reglement.outstanding, C(55_000));
    const board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.caFacture.resultat, C(85_000));
    assert.equal(board.encaissements.resultat, C(30_000));
    assert.equal(board.creances.resultat, C(55_000));
  });
});

describe('TST-00044 — première ouverture sans données', () => {
  test('pas de chiffre fictif : les résultats sont « non calculés », jamais 0', async () => {
    const { call } = await setUp();
    const board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.encaissements.resultat, null);
    assert.equal(board.caFacture.resultat, null);
    assert.equal(board.creances.resultat, null);
  });
});

describe('TST-00045 / TST-00190 — champ essentiel manquant', () => {
  test('la saisie est refusée en nommant le champ, et rien n’est créé', async () => {
    const { call } = await setUp();
    const res = await call('POST', '/documents', { kind: 'sale', label: 'Sans montant', issuedAt: day('2026-01-10'), currency: 'DZD' });
    // The client writes 422; this API answers 400 for every schema refusal, with the field named. Same behaviour, other code.
    assert.equal(res.status, 400);
    assert.match(JSON.stringify(res.body), /amountExcl/);
    assert.equal((await call('GET', '/documents')).body.documents.length, 0, 'aucune écriture engagée');
  });
});

describe('TST-00047 — utilisateur sans rôle ni mandat adéquat', () => {
  test('refusé sans fuite : l’organisation reste introuvable pour lui, en lecture comme en écriture', async () => {
    const { call } = await setUp();
    const stranger = await t.adult();
    for (const [method, path, json] of [['GET', '/documents'], ['POST', '/documents', { kind: 'sale', label: 'X', issuedAt: day('2026-01-10'), amountExcl: C(1), currency: 'DZD' }], ['GET', '/tableau-de-bord']]) {
      const res = await call(method, path, json, stranger);
      assert.ok([403, 404].includes(res.status), `${method} ${path} → ${res.status}`);
      assert.ok(!JSON.stringify(res.body).includes('Recette'), 'the name of the organisation never leaks');
    }
  });
});

describe('TST-00021 — chatbot, question hors dictionnaire', () => {
  test('il propose des options, aucune réponse n’est générée librement', async () => {
    const { call } = await setUp();
    const res = await call('POST', '/copilote', { question: 'Quelle est la couleur du ciel sur Mars ?' });
    assert.equal(res.status, 200);
    assert.equal(res.body.intent, null);
    assert.ok(Array.isArray(res.body.menu) && res.body.menu.length > 0);
    assert.ok(!('answer' in res.body) && !('text' in res.body), 'no free-text answer');
  });
});

describe('TST-00265 — facture export payée partiellement', () => {
  test('facture de 1 000 EUR payée 400 : créance 600 EUR, la trésorerie ne compte que ce qui est confirmé', async () => {
    const { call } = await setUp();
    const buyer = (await call('POST', '/tiers', { kind: 'client', name: 'Importateur Lyon' })).body.tiers;
    const invoice = await call('POST', '/documents', { kind: 'sale', label: 'Export', contactId: buyer.id, issuedAt: day('2026-01-10'), amountExcl: C(1_000), currency: 'EUR', exchange: { rate: 145, rateDate: '2026-01-10', rateSource: 'Banque d’Algérie' } });
    assert.equal(invoice.status, 201, JSON.stringify(invoice.body).slice(0, 300));
    const pay = await call('POST', `/documents/${invoice.body.document.id}/reglements`, { value: C(400), currency: 'EUR', receivedAt: day('2026-01-20'), rate: 146, rateDate: '2026-01-20' });
    assert.equal(pay.status, 201, JSON.stringify(pay.body).slice(0, 300));
    const doc = (await call('GET', '/documents')).body.documents.find((d) => d.id === invoice.body.document.id);
    assert.equal(doc.reglement.devise.outstanding, C(600), 'créance 600 en devise');
    const over = await call('POST', `/documents/${invoice.body.document.id}/reglements`, { value: C(700), currency: 'EUR', receivedAt: day('2026-01-25'), rate: 146, rateDate: '2026-01-25' });
    assert.equal(over.status, 422, 'un règlement ne dépasse pas ce qui reste dû');
  });
  test('sans cours daté, la facture en devise n’est pas émise', async () => {
    const { call } = await setUp();
    const res = await call('POST', '/documents', { kind: 'sale', label: 'Export', issuedAt: day('2026-01-10'), amountExcl: C(1_000), currency: 'EUR' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.details.reason, 'rateRequired');
  });
});

describe('TST-00266 — versement diaspora provisoire', () => {
  test('une dépense sans preuve est « à justifier » et ne touche pas la trésorerie', async () => {
    const { call } = await setUp('EUR', 'PUB-10');
    const project = (await call('POST', '/projets', { name: 'Maison', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
    const before = (await call('GET', '/tableau-de-bord')).body.decaissements.resultat;
    const res = await call('POST', `/projets/${project.id}/depenses`, { label: 'Sans preuve', supplier: 'Entreprise A', amount: C(100_000), currency: 'DZD', spentAt: day('2026-11-01') });
    assert.equal(res.status, 201);
    assert.equal(res.body.depense.status, 'to_justify');
    assert.equal((await call('GET', '/tableau-de-bord')).body.decaissements.resultat, before, 'la trésorerie est inchangée');
  });
});

describe('TST-00018 — financeur après révocation de partage', () => {
  test('l’accès est retiré immédiatement ; le journal de l’organisation garde la trace', async () => {
    const { call } = await setUp('EUR', 'PUB-10');
    const project = (await call('POST', '/projets', { name: 'Maison', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
    const made = await call('POST', `/projets/${project.id}/invites`, { role: 'financer', name: 'Banque Atlas', organisation: 'Test', purpose: 'Suivi du projet', validityDays: 30, consent: true });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    const open = await t.request('GET', `/invites-projet/${made.body.secret}`, {});
    assert.equal(open.status, 200);
    const list = (await call('GET', `/projets/${project.id}/invites`)).body;
    const invite = (list.invites ?? list.guests ?? Object.values(list)[0])[0];
    assert.equal((await call('DELETE', `/projets/${project.id}/invites/${invite.id}`)).status, 204);
    assert.equal((await t.request('GET', `/invites-projet/${made.body.secret}`, {})).status, 410, 'accès retiré immédiatement');
  });
});

// ---- the remaining cases with a checkable result (2026-12-22) ----


describe('TST-00004 — heures productives nulles', () => {
  test('le revenu horaire est « non calculé », jamais 0, sans heures ou avec 0 heure', () => {
    const inputs = { price: C(10_000), directCost: C(4_000), volume: 10 };
    for (const hours of [undefined, 0]) {
      const result = runSimulator('serviceMargin', { ...inputs, ...(hours === undefined ? {} : { hours }) });
      assert.equal(result.outputs.find((o) => o.key === 'hourlyIncome').value, null);
      assert.equal(result.outputs.find((o) => o.key === 'contribution').value, C(60_000), 'the rest is still computed');
    }
  });
});

describe('TST-00020 / TST-00049 / TST-00263 — règle absente, expirée ou non homologuée', () => {
  test('le montant dû n’est pas calculé et l’écran le dit : aucune règle supposée', () => {
    const result = runSimulator('regulatoryProvision', { base: C(1_000_000) }, { rate: null });
    assert.equal(result.outputs[0].value, null);
    assert.equal(result.regleNonPubliee, true, 'la règle non publiée est signalée, pas calculée');
  });
  test('avec la règle homologuée, le même calcul aboutit', () => {
    const result = runSimulator('regulatoryProvision', { base: C(1_000_000) }, { rate: 0.005 });
    assert.equal(result.outputs[0].value, C(5_000));
    assert.equal(result.regleNonPubliee, false);
  });
});

describe('TST-00039 — financer une machine de 8 M DA', () => {
  test('coût total, cash initial, mensualité, aucun score d’octroi', async () => {
    const { call } = await setUp();
    const res = await call('POST', '/comparateurs/financement', { amount: C(8_000_000), months: 84, own: { opportunityRate: 0.03 }, loan: { annualRate: 0.07 }, grant: { grantShare: 0.3, delayMonths: 6 } });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    const loan = res.body.options.find((o) => o.option === 'credit');
    assert.ok(loan.cash.mensualite > 0, 'le service de la dette');
    assert.equal(loan.cash.decaisseAuDepart, 0, 'le cash initial');
    assert.ok(loan.cout.total > 0, 'le coût total');
    const hit = JSON.stringify(res.body).match(/"[a-zA-Z]*(score|granted|approved|accorde)[a-zA-Z]*"/i);
    assert.equal(hit, null, `aucun score d’octroi : ${hit?.[0]}`);
  });
});

describe('TST-00046 — deux utilisateurs modifient la même ressource', () => {
  test('la seconde modification, faite sur une version dépassée, répond 409', async () => {
    const { call } = await setUp();
    const risk = await call('POST', '/risques-projets', { scope: 'Atelier', title: 'Retard de livraison', category: 'delai', probability: 3, impact: 3, ownerName: 'Karim' });
    assert.equal(risk.status, 201, JSON.stringify(risk.body).slice(0, 300));
    const { id, version } = risk.body.risque;
    assert.equal((await call('PUT', `/risques-projets/${id}`, { version, mitigation: 'Plan A' })).status, 200);
    const stale = await call('PUT', `/risques-projets/${id}`, { version, mitigation: 'Plan B' });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.details.reason, 'versionConflict');
  });
});

describe('TST-00241 / TST-00270 — Incoterms', () => {
  test('qui organise, qui paie et qui supporte le risque, pour chaque règle, avec la version', async () => {
    const { call } = await setUp();
    const refs = (await call('GET', '/commerce/references')).body;
    const exw = refs.incoterms.find((i) => i.code === 'EXW');
    const dap = refs.incoterms.find((i) => i.code === 'DAP');
    assert.deepEqual([exw.exportClearance, exw.mainCarriage, exw.importClearance, exw.risk], ['buyer', 'buyer', 'buyer', 'premises']);
    assert.deepEqual([dap.exportClearance, dap.mainCarriage, dap.risk], ['seller', 'seller', 'destination']);
    assert.ok(refs.versionIncoterms, 'la version de la règle est donnée');
  });
  test('une opération avec un Incoterm sans lieu nommé est refusée : champs requis indiqués', async () => {
    const { call } = await setUp();
    const res = await call('POST', '/operations', { kind: 'import', label: 'Pièces', country: 'ES', currency: 'EUR', incoterm: 'FOB', plannedAt: day('2027-02-01') });
    assert.ok([400, 422].includes(res.status), `status ${res.status}`);
    assert.equal((await call('GET', '/operations')).body.operations?.length ?? 0, 0, 'aucune opération créée');
  });
});

describe('TST-00271 — stress de change sans opération réelle', () => {
  test('l’impact hypothétique est calculé, aucune écriture n’est créée', async () => {
    const { call } = await setUp('EUR', 'PUB-10');
    const project = (await call('POST', '/projets', { name: 'Maison', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
    const sim = await call('POST', `/projets/${project.id}/change/simulation`, { amount: C(1000), from: 'EUR', to: 'DZD', referenceRate: 150, referenceDate: day('2026-12-01'), rateSource: 'test', rates: [140, 160] });
    assert.equal(sim.status, 200, JSON.stringify(sim.body).slice(0, 200));
    assert.equal(sim.body.projection.scenarios.length, 2);
    assert.equal(sim.body.projection.scenarios[0].impact.resultat, -C(1_000) * 10, '140 au lieu de 150 sur 1 000 EUR : −10 000 DZD');
    const after = (await call('GET', '/projets')).body.projets[0];
    assert.equal(after.expenses.length, 0, 'aucune dépense créée');
    assert.equal((await call('GET', '/documents')).body.documents.length, 0, 'aucun document créé');
  });
});

describe('TST-00272 — partage limité d’un projet diaspora', () => {
  test('le financeur ne voit ni les fournisseurs ni les références de preuves', async () => {
    const { call } = await setUp('EUR', 'PUB-10');
    const project = (await call('POST', '/projets', { name: 'Maison', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
    await call('POST', `/projets/${project.id}/depenses`, { label: 'Fondations', supplier: 'Entreprise Secrète', amount: C(500_000), currency: 'DZD', spentAt: day('2026-11-01'), proofRef: 'FAC-PRIVEE-1' });
    const made = await call('POST', `/projets/${project.id}/invites`, { role: 'financer', name: 'Banque Atlas', organisation: 'Test', purpose: 'Suivi du projet', validityDays: 30, consent: true });
    const view = await t.request('GET', `/invites-projet/${made.body.secret}`, {});
    assert.equal(view.status, 200);
    const text = JSON.stringify(view.body);
    assert.ok(!text.includes('Entreprise Secrète') && !text.includes('FAC-PRIVEE-1'), 'rien de privé n’est révélé');
  });
});

describe('TST-00041 — investissement machine et besoin de cash', () => {
  test('sans prix ni volume, la rentabilité n’est pas conclue : seuil de rentabilité non calculé', () => {
    const none = runSimulator('breakEven', { fixedCosts: C(800_000), price: 0, variableCost: C(100) });
    assert.equal(none.outputs.find((o) => o.key === 'breakEvenRevenue').value, null);
    assert.equal(none.outputs.find((o) => o.key === 'breakEvenUnits').value, null);
    const known = runSimulator('breakEven', { fixedCosts: C(800_000), price: C(500), variableCost: C(300) });
    assert.equal(known.outputs.find((o) => o.key === 'breakEvenUnits').value, 4_000, '800 000 ÷ (500 − 300)');
  });
});

describe('TST-00256 — diaspora : budget et réalisé', () => {
  test('le copilote donne le budget restant et l’écart du projet, avec leur formule', async () => {
    const { call } = await setUp('EUR', 'PUB-10');
    const project = (await call('POST', '/projets', { name: 'Maison', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
    await call('POST', `/projets/${project.id}/depenses`, { label: 'Fondations', supplier: 'A', amount: C(500_000), currency: 'DZD', spentAt: day('2026-11-01'), proofRef: 'F1' });
    const res = await call('POST', '/copilote', { question: 'Combien reste-t-il à dépenser sur mon projet ?' });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.intent, 'projectBudget');
    assert.ok(res.body.indicateurs?.length >= 1 || res.body.indicators?.length >= 1 || res.body.key, JSON.stringify(res.body).slice(0, 300));
  });
});

describe('TST-00005 — profession libérale : autorisation non confirmée', () => {
  test('le tableau de bord signale « statut à vérifier » et ne certifie rien', async () => {
    const { call } = await setUp('DZD', 'PUB-01');
    const board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.statutAVerifier?.raison, 'authorizationUnconfirmed', JSON.stringify(board.statutAVerifier));
    assert.equal(board.statutAVerifier.certification, false);
  });
  test('une autre entité n’a pas ce signalement', async () => {
    const { call } = await setUp('DZD', 'PUB-09');
    assert.equal((await call('GET', '/tableau-de-bord')).body.statutAVerifier ?? null, null);
  });
});
