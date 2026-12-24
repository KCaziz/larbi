import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt REC (R61-5, 2026-12-22): the search finds the closings of the months, the generated reports and the
// obligations of the projects; each kind only for the roles that read it, and by its module.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe('more kinds in the search of the organisation', () => {
  test('a month closed, a report and a project obligation are found; a sales role sees neither the closing nor the report', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
    const call = as(owner);

    assert.equal((await call('POST', '/compta/periodes/2026-10/cloturer', {})).status, 200);
    const report = await call('POST', '/rapports/generes', { du: day(-60), au: day(0), rapport: 'ventes', titre: 'Synthèse Zénith' });
    assert.ok(report.status < 400, JSON.stringify(report.body).slice(0, 200));
    const project = (await call('POST', '/projets', { name: 'Atelier neuf', nature: 'industrie', budget: 100, currency: 'DZD' })).body.projet;
    await call('POST', `/projets/${project.id}/obligations`, { ruleKey: 'cnas-das', period: '2027', trigger: 'embauche', label: 'Déclaration annuelle des salaires', dueAt: '2028-01-30' });

    const find = async (q, extra = '', who = call) => (await who('GET', `/recherche?q=${encodeURIComponent(q)}${extra}`)).body;
    const closing = (await find('2026-10', '&type=ledgerPeriod')).resultats;
    assert.equal(closing.length, 1);
    assert.equal(closing[0].subtitle, 'closed');
    assert.ok((await find('Zénith')).resultats.some((r) => r.type === 'report'));
    assert.ok((await find('zenith', '&module=reports')).resultats.every((r) => r.type === 'report'), 'the module keeps its kinds');
    const obligation = (await find('annuelle des salaires')).resultats.find((r) => r.type === 'projectObligation');
    assert.ok(obligation, 'the obligation of the project');
    assert.equal(obligation.subtitle, 'Atelier neuf|open');

    const storekeeper = await t.adult();
    const invited = await call('POST', '/membres', { email: storekeeper.email, role: 'storekeeper' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: storekeeper });
    const seen = (await find('2026-10', '', as(storekeeper))).resultats ?? [];
    assert.ok(!seen.some((r) => ['ledgerPeriod', 'report'].includes(r.type)), 'a role without the accounting or the reports sees neither');
    assert.equal((await call('GET', '/recherche?q=paie&type=payrollRun')).status, 200, 'the payroll runs are a known kind');
  });

  test('a crowdfunding campaign is found by its name or its platform (REC-029, 196, 197)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Pousse', currency: 'DZD', publicKey: 'PUB-03' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const made = await call('POST', '/campagnes', { name: 'Serre connectée', instrument: 'don', target: 500000, currency: 'DZD', platformName: 'Plateforme Atlas' });
    assert.ok(made.status < 400, JSON.stringify(made.body).slice(0, 200));
    const byName = (await call('GET', `/recherche?q=${encodeURIComponent('serre connectee')}`)).body.resultats;
    assert.ok(byName.some((r) => r.type === 'campaign' && r.subtitle === 'don|preparing'), JSON.stringify(byName).slice(0, 300));
    const byPlatform = (await call('GET', '/recherche?q=atlas&module=financing')).body.resultats;
    assert.ok(byPlatform.some((r) => r.type === 'campaign'));
  });
  test('an import operation is found by its counterparty, currency, tariff code or origin (REC-192, 194, 195)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Négoce', currency: 'DZD', publicKey: 'PUB-07' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const supplier = (await call('POST', '/tiers', { kind: 'supplier', name: 'Anatolia Tekstil' })).body.tiers;
    assert.ok(supplier?.id, 'supplier');
    const op = await call('POST', '/operations', { kind: 'import', label: 'Tee-shirts', country: 'AE', originCountry: 'TR', agreement: 'aucun', tariffCode: '6109.10', currency: 'USD', counterpartyId: supplier.id });
    assert.ok(op.status < 400, JSON.stringify(op.body).slice(0, 200));
    const find = async (q) => (await call('GET', `/recherche?q=${encodeURIComponent(q)}&type=operation`)).body.resultats;
    for (const q of ['anatolia', 'USD', '6109.10', 'TR']) assert.equal((await find(q)).length, 1, q);
  });
  test('the expenses and the funding lines of a project are found (REC-036, 052, 068, 084, 154)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Bâtisseur', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const project = (await call('POST', '/projets', { name: 'Entrepôt', nature: 'construction', budget: 1_000_000, currency: 'DZD' })).body.projet;
    const spent = await call('POST', `/projets/${project.id}/depenses`, { label: 'Charpente métallique', supplier: 'Acier Sétif', amount: 200_000, currency: 'DZD', spentAt: day(-3), proofRef: 'FAC-881' });
    assert.ok(spent.status < 400, JSON.stringify(spent.body).slice(0, 200));
    const funded = await call('POST', `/projets/${project.id}/financements`, { kind: 'credit', label: 'Prêt équipement BADR', amount: 500_000, currency: 'DZD', status: 'planned' });
    assert.ok(funded.status < 400, JSON.stringify(funded.body).slice(0, 200));
    const find = async (q) => (await call('GET', `/recherche?q=${encodeURIComponent(q)}&module=projects`)).body.resultats;
    assert.ok((await find('charpente')).some((r) => r.type === 'projectExpense' && r.subtitle.startsWith('Entrepôt|')));
    assert.ok((await find('acier setif')).some((r) => r.type === 'projectExpense'), 'by supplier for a manager');
    assert.ok((await find('BADR')).some((r) => r.type === 'projectFunding'));
  });
  // R60-60 (REC-043, 045, 037, 038 and their twins): the forecast budget lines, the HSE register, the actions of a risk and
  // the owner of a task are found.
  test('budget lines, HSE items, risk actions and task owners of a project are found (R60-60)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Chantier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const project = (await call('POST', '/projets', { name: 'Atelier neuf', nature: 'construction', budget: 1_000_000, currency: 'DZD' })).body.projet;
    const plan = await call('PUT', `/projets/${project.id}/budget-suivi`, { lines: [{ id: 'l1', label: 'Pont roulant', lot: 'Gros œuvre', period: '2027-03', nature: 'capex', currency: 'DZD', amount: 350_000 }] });
    assert.ok(plan.status < 400, JSON.stringify(plan.body).slice(0, 300));
    const hse = await call('POST', `/projets/${project.id}/hse`, { kind: 'inspection', label: 'Contrôle extincteurs', category: 'incendie', heldAt: day(-1) });
    assert.ok(hse.status < 400, JSON.stringify(hse.body).slice(0, 300));
    const risk = await call('POST', '/risques-projets', { scope: 'Atelier neuf', projectId: project.id, title: 'Retard du fournisseur', category: 'delai', impact: 3, probability: 2, ownerName: 'Nadia' });
    assert.ok(risk.status < 400, JSON.stringify(risk.body).slice(0, 300));
    const riskId = risk.body.risque?.id ?? risk.body.risk?.id ?? risk.body.id;
    const action = await call('POST', `/risques-projets/${riskId}/actions`, { label: 'Relancer le transitaire', ownerName: 'Karim Ouali' });
    assert.ok(action.status < 400, JSON.stringify(action.body).slice(0, 300));
    const find = async (q, module = 'projects') => (await call('GET', `/recherche?q=${encodeURIComponent(q)}&module=${module}`)).body.resultats;
    const line = (await find('pont roulant')).find((r) => r.type === 'projectBudgetLine');
    assert.ok(line, 'the budget line is found');
    assert.equal(line.montant, 350_000);
    assert.equal(line.statut, null, 'the nature is a context, not a status');
    assert.ok((await find('gros oeuvre')).some((r) => r.type === 'projectBudgetLine'), 'by its lot, « œ » typed « oe »');
    assert.ok((await find('extincteurs')).some((r) => r.type === 'projectHse' && r.statut === 'open'));
    const act = (await find('transitaire')).find((r) => r.type === 'riskAction');
    assert.ok(act, 'the action of the risk is found');
    assert.equal(act.statut, 'a_faire');
    assert.ok((await find('karim ouali')).some((r) => r.type === 'riskAction'), 'by its owner');
  });

  // R60-60 (REC-129, REC-008): the reminders sent, and the actions of the plan by the member they are given to.
  test('reminders are found by client or note; actions by their owner (R60-60)', async () => {
    const owner = await t.adult({ name: 'Leïla Bensaïd' });
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Relances', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const client = (await call('POST', '/tiers', { kind: 'client', name: 'Sonelgaz Distribution' })).body.tiers;
    const doc = await call('POST', '/documents', { kind: 'sale', label: 'Maintenance', issuedAt: day(-40), dueAt: day(-10), amountExcl: 100_000, taxAmount: 0, currency: 'DZD', number: 'F-77', contactId: client.id });
    assert.ok(doc.status < 400, JSON.stringify(doc.body).slice(0, 200));
    const sent = await call('POST', `/documents/${doc.body.document.id}/relances`, { channel: 'telephone', note: 'Promesse de virement vendredi' });
    assert.ok(sent.status < 400, JSON.stringify(sent.body).slice(0, 200));
    const find = async (q, module) => (await call('GET', `/recherche?q=${encodeURIComponent(q)}${module ? `&module=${module}` : ''}`)).body.resultats;
    const reminder = (await find('virement', 'finance')).find((r) => r.type === 'reminder');
    assert.ok(reminder, 'the reminder is found by its note');
    assert.equal(reminder.title, 'F-77');
    assert.equal(reminder.statut, 'telephone');
    assert.ok((await find('sonelgaz', 'finance')).some((r) => r.type === 'reminder'), 'by its client');
    const action = await call('POST', '/plan-actions', { title: 'Déposer la G50', ownerUserId: owner.id });
    assert.ok(action.status < 400, JSON.stringify(action.body).slice(0, 200));
    assert.ok((await find('bensaid', 'actions')).some((r) => r.type === 'action'), 'by the member it is given to');
  });

  test('the HR search finds posts, trainings and open positions, never a name (REC-147 to 152)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier RH', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const staff = await call('POST', '/personnel', { fullName: 'Yasmina Kherbouche', position: 'Soudeuse qualifiée', department: 'Atelier', contract: 'cdi', startedAt: '2025-03-01' });
    assert.ok(staff.status < 400, JSON.stringify(staff.body).slice(0, 200));
    assert.ok((await call('POST', '/rh/formations', { title: 'Habilitation électrique', provider: 'CFPA Blida', plannedAt: day(10) })).status < 400);
    assert.ok((await call('POST', '/rh/postes', { title: 'Magasinier', contract: 'cdd', openedAt: day(0) })).status < 400);
    const find = async (q) => (await call('GET', `/recherche?q=${encodeURIComponent(q)}&module=hr`)).body.resultats;
    assert.equal((await find('soudeuse'))[0]?.type, 'position');
    assert.equal((await find('habilitation'))[0]?.type, 'training');
    assert.equal((await find('magasinier'))[0]?.type, 'vacancy');
    assert.equal((await find('Kherbouche')).length, 0, 'no name is searched');
  });
});
