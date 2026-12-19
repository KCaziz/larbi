import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// complement 3 (2026-12-19): payroll and HR (employer file, employee file, HR
// dashboard), the accounting firms' spaces (roles, verified quality, scopes,
// missions and time, home) and the validation circuit of the yearly accounts
// (pre-control, cycles, two visas, fingerprint, filing, payment, archive).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const DA = (n) => n * 100;
const YEAR = 2026;

async function company(publicKey = 'PUB-06', name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  const as = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, as, org: created.body.entreprise, call };
}

async function firm(roles = ['manager', 'controller', 'member', 'expert', 'auditor']) {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Benali', kind: 'accounting' } })).body.espace;
  const people = { admin, space };
  for (const role of roles) {
    people[role] = await t.adult();
    const added = await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: people[role].email, role } });
    assert.equal(added.status, 201, JSON.stringify(added.body).slice(0, 200));
  }
  people.path = (rest = '') => `/fin/partenaire/espaces/${space.id}/cabinet${rest}`;
  people.as = (user, method, rest, json) => t.request(method, people.path(rest), { user, json });
  return people;
}

/** Two balanced validated entries of the year: capital in the bank, a sale. */
async function books(c) {
  await c.call('PUT', '/fiscalite/regime', { regime: 'reel' });
  const entries = [
    { journal: 'OD', date: `${YEAR}-01-10`, label: 'Apport', lines: [{ account: '512', debit: DA(100000) }, { account: '101', credit: DA(100000) }] },
    { journal: 'VT', date: `${YEAR}-03-15`, label: 'Vente', lines: [{ account: '411', debit: DA(30000) }, { account: '700', credit: DA(30000) }] },
  ];
  const ids = [];
  for (const e of entries) {
    const created = await c.call('POST', '/compta/ecritures', e);
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const id = created.body.ecriture.id;
    assert.equal((await c.call('POST', `/compta/ecritures/${id}/valider`)).status, 200);
    ids.push(id);
  }
  return ids;
}

async function allCycles(step) {
  for (const key of ['achats', 'ventes', 'stocks', 'immobilisations', 'tresorerie', 'paie', 'capitaux']) {
    const done = await step(key);
    assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
  }
}

describe('payroll and HR — employer file, employee file, dashboard', () => {
  test('the employer file lists what is missing, and saves with its version', async () => {
    const ae = await company('PUB-05', 'TPE Kaci');
    const file = (await ae.call('GET', '/rh/employeur')).body;
    assert.equal(file.verifierDroitEmployer, false, 'only AE and micro-importers check their right to employ');
    assert.deepEqual(file.manquants, ['cnasNumber', 'cnasAgency', 'cnasSince', 'affiliationProof', 'managerStatus']);
    assert.equal(file.declarationSociale.periodicite, 'trimestrielle', 'below 10 employees');
    assert.equal(file.declarationSociale.jours, 30, "30 days after the period (the client, 2026-12-16)");
    const saved = await ae.call('PUT', '/rh/employeur', { version: 0, cnasNumber: '16-123456', cnasAgency: 'Alger', cnasSince: '2026-01-05', affiliationProof: 'ATT-1', managerStatus: 'casnos' });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
    assert.equal(saved.body.complet, true);
    assert.equal((await ae.call('PUT', '/rh/employeur', { version: 0, convention: 'x' })).status, 409, 'stale version');
  });

  test('the employee file raises alerts; the bank details belong to payroll; the dashboard aggregates', async () => {
    const c = await company();
    const hr = await t.adult();
    const invited = await c.call('POST', '/membres', { email: hr.email, role: 'hr_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: hr });
    const created = await c.call('POST', '/personnel', { fullName: 'Amel B.', position: 'Comptable', contract: 'cdd', startedAt: '2026-02-01', dossier: { site: 'Alger', costCentre: 'ADM' } });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const list = (await c.call('GET', '/personnel')).body.salaries;
    assert.deepEqual(list[0].alertes.sort(), ['affiliation', 'cddTerms', 'integration']);
    assert.equal(list[0].dossier.site, 'Alger');
    const employee = list[0];
    const rib = await c.call('PUT', `/personnel/${employee.id}`, { dossier: { rib: '00799999000123456789' } }, hr);
    assert.equal(rib.status, 200, 'the HR manager holds payroll');
    const fixed = await c.call('PUT', `/personnel/${employee.id}`, { dossier: { cddReason: 'Surcroît', cddEndsAt: '2026-12-31', affiliatedAt: '2026-02-03', affiliationProof: 'ACC-9', medicalAt: '2026-02-02', safetyTrainingAt: '2026-02-02', equipmentAt: '2026-02-02', rulesAt: '2026-02-02' } }, hr);
    assert.equal(fixed.status, 200, JSON.stringify(fixed.body).slice(0, 300));
    const after = (await c.call('GET', '/personnel')).body.salaries[0];
    assert.deepEqual(after.alertes, []);
    assert.equal(after.dossier.site, 'Alger', 'a partial file keeps the other fields');
    const board = (await c.call('GET', '/rh/tableau-de-bord?site=Alger')).body;
    assert.deepEqual(board.sites, ['Alger']);
    assert.equal(board.montantsVisibles, true);
    assert.ok(board.echeances.some((e) => e.code === 'G50'));
    assert.ok(board.echeances.some((e) => e.code === 'DAC'));
  });
});

describe('the accounting firm — roles, verified quality, scopes, missions', () => {
  test('a quality is declared then verified by the platform; the auditor reads only', async () => {
    const f = await firm();
    assert.equal((await f.as(f.expert, 'PUT', '/qualite', { quality: 'expert_comptable', ref: 'OEC-1234' })).status, 200);
    const pending = (await t.request('GET', '/admin/partenaires/qualites', { user: f.admin })).body.qualites;
    const mine = pending.find((q) => q.reference === 'OEC-1234');
    assert.ok(mine);
    assert.equal((await t.request('POST', `/admin/partenaires/qualites/${mine.id}`, { user: f.admin, json: { approve: true } })).status, 200);
    const me = (await f.as(f.expert, 'GET', '')).body.portefeuille?.moi ?? (await f.as(f.expert, 'GET', '')).body.moi;
    assert.equal(me.qualiteVerifiee, true);
    const c = await company();
    const granted = await c.call('POST', '/cabinets/mandats', { spaceId: f.space.id, documents: true, finance: true, financing: false, payroll: true, filing: false, purpose: 'Tenue 2026', consent: true });
    assert.equal(granted.status, 201);
    assert.equal(granted.body.mandat.payroll, true);
    const mandateId = granted.body.mandat.id;
    // The auditor cannot write (not assigned, so not even visible; a read-only role anyway).
    assert.equal((await f.as(f.auditor, 'POST', '/missions', { mandateId, kind: 'tenue', title: 'x', feeMode: 'forfait', feeAmount: DA(1000) })).status, 403);
  });

  test('a mission records time validated by its lead, never by the author; fees by time', async () => {
    const f = await firm();
    const c = await company();
    const mandateId = (await c.call('POST', '/cabinets/mandats', { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue 2026', consent: true })).body.mandat.id;
    const portfolio = (await f.as(f.manager, 'GET', '')).body;
    const members = (portfolio.portefeuille ?? portfolio).membres;
    const controllerId = members.find((m) => m.role === 'controller').id;
    assert.equal((await f.as(f.manager, 'PUT', `/clients/${mandateId}`, { assignedMemberId: members.find((m) => m.role === 'member').id })).status, 200);
    const audit = await f.as(f.manager, 'POST', '/missions', { mandateId, kind: 'audit', title: 'Audit', feeMode: 'forfait', feeAmount: DA(1000), leadMemberId: controllerId });
    assert.equal(audit.body.error.details.reason, 'auditorRequired', 'an audit is led by a verified statutory auditor');
    const created = await f.as(f.manager, 'POST', '/missions', { mandateId, kind: 'tenue', title: 'Tenue 2026', feeMode: 'temps', hourlyRate: DA(2000), leadMemberId: controllerId, tasks: [{ title: 'Saisie T1', dueAt: '2026-04-15', plannedHours: 10 }] });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const missionId = created.body.mission.id;
    const time = await f.as(f.member, 'POST', `/missions/${missionId}/temps`, { day: new Date().toISOString().slice(0, 10), hours: 3, activity: 'Saisie des achats' });
    assert.equal(time.status, 201, JSON.stringify(time.body).slice(0, 300));
    assert.equal((await f.as(f.member, 'POST', `/missions/${missionId}/temps/${time.body.temps.id}/valider`)).status, 403, 'not the lead');
    assert.equal((await f.as(f.controller, 'POST', `/missions/${missionId}/temps/${time.body.temps.id}/valider`)).status, 200);
    const mission = (await f.as(f.manager, 'GET', `/missions?mandateId=${mandateId}`)).body.missions[0];
    assert.equal(mission.heures.validees, 3);
    assert.equal(mission.honoraires, DA(6000), '3 h × 2 000 DA');
    assert.equal((await f.as(f.manager, 'PUT', `/missions/${missionId}`, { status: 'closed' })).body.error.details.reason, 'closingNoteRequired');
    const home = (await f.as(f.manager, 'GET', '')).body;
    const accueil = (home.portefeuille ?? home).accueil;
    assert.ok(accueil.charge.some((row) => row.validees === 3));
  });
});

describe('the validation circuit of the accounts', () => {
  test('without a firm: pre-control, cycles, holder approval (no visa), filing with proof, partial payment, archive', async () => {
    const c = await company();
    const empty = (await c.call('GET', `/cloture/${YEAR}`)).body.cloture;
    assert.ok(empty.controle.blocking.some((b) => b.kind === 'noEntries'));
    assert.equal((await c.call('POST', `/cloture/${YEAR}/soumettre`, { version: 0 })).body.error.details.reason, 'precontrolBlocking');
    await books(c);
    const ready = (await c.call('GET', `/cloture/${YEAR}`)).body.cloture;
    assert.deepEqual(ready.controle.blocking, []);
    assert.equal(ready.mode, 'autonome');
    assert.equal(ready.declaration, 'G4');
    const submitted = await c.call('POST', `/cloture/${YEAR}/soumettre`, { version: 0 });
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body).slice(0, 300));
    assert.equal((await c.call('POST', `/cloture/${YEAR}/approuver`, { version: submitted.body.cloture.version })).body.error.details.reason, 'cyclesOpen');
    let version = submitted.body.cloture.version;
    await allCycles(async (key) => {
      const r = await c.call('POST', `/cloture/${YEAR}/cycle`, { key, state: 'fait', conclusion: 'Revu, rien à signaler', responsable: 'Titulaire' });
      version = r.body.cloture?.version ?? version;
      return r;
    });
    const approved = await c.call('POST', `/cloture/${YEAR}/approuver`, { version });
    assert.equal(approved.status, 200, JSON.stringify(approved.body).slice(0, 300));
    assert.equal(approved.body.cloture.statut, 'autorise');
    assert.equal(approved.body.cloture.visa1, null, 'no professional visa is simulated');
    const v = approved.body.cloture.version;
    assert.equal((await c.call('POST', `/cloture/${YEAR}/deposer`, { version: v, reference: 'JIB-1' })).body.error.details.reason, 'filingProofRequired');
    const filed = await c.call('POST', `/cloture/${YEAR}/deposer`, { version: v, reference: 'JIB-1', proof: 'AR-2026-1' });
    assert.equal(filed.status, 200);
    assert.equal(filed.body.cloture.depose, true);
    const paid = await c.call('POST', `/cloture/${YEAR}/payer`, { version: filed.body.cloture.version, amount: DA(500) });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.cloture.paiement.paye, DA(500));
    const archived = await c.call('POST', `/cloture/${YEAR}/archiver`, { version: paid.body.cloture.version });
    assert.equal(archived.body.cloture.statut, 'archive');
    assert.ok(archived.body.cloture.historique.length >= 10);
  });

  test('with a firm: visa 1 by a reviewer (not the preparer), visa 2 by a verified expert, a changed entry voids the visas', async () => {
    const f = await firm();
    const c = await company();
    const mandateId = (await c.call('POST', '/cabinets/mandats', { spaceId: f.space.id, documents: true, finance: true, financing: false, filing: true, purpose: 'Révision 2026', consent: true })).body.mandat.id;
    const [, saleId] = await books(c);
    const base = `/clients/${mandateId}/cloture/${YEAR}`;
    const members = ((await f.as(f.manager, 'GET', '')).body.portefeuille ?? (await f.as(f.manager, 'GET', '')).body).membres;
    assert.equal((await f.as(f.manager, 'PUT', `/clients/${mandateId}`, { assignedMemberId: members.find((m) => m.role === 'member').id })).status, 200);
    // The controller prepares and submits: it cannot give visa 1 on its own work.
    const submitted = await f.as(f.controller, 'POST', `${base}/soumettre`, {});
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body).slice(0, 300));
    await allCycles((key) => f.as(f.member, 'POST', `${base}/cycle`, { key, state: 'fait', conclusion: 'Revu' }));
    assert.equal((await f.as(f.controller, 'POST', `${base}/visa1`, {})).body.error.details.reason, 'secondPersonRequired');
    assert.equal((await f.as(f.member, 'POST', `${base}/visa1`, {})).status, 403, 'a collaborator gives no visa');
    assert.ok([403, 404].includes((await f.as(f.auditor, 'POST', `${base}/visa1`, {})).status), 'the auditor gives no visa');
    const v1 = await f.as(f.manager, 'POST', `${base}/visa1`, { comment: 'Revue faite' });
    assert.equal(v1.status, 200, JSON.stringify(v1.body).slice(0, 300));
    // Visa 2: an expert whose quality is not verified is refused.
    assert.equal((await f.as(f.expert, 'POST', `${base}/visa2`, {})).body.error.details.reason, 'expertRequired');
    await f.as(f.expert, 'PUT', '/qualite', { quality: 'expert_comptable', ref: 'OEC-77' });
    const pending = (await t.request('GET', '/admin/partenaires/qualites', { user: f.admin })).body.qualites.find((q) => q.reference === 'OEC-77');
    await t.request('POST', `/admin/partenaires/qualites/${pending.id}`, { user: f.admin, json: { approve: true } });
    // The holder cannot approve before visa 2.
    assert.equal((await c.call('POST', `/cloture/${YEAR}/approuver`, {})).body.error.details.reason, 'visasRequired');
    const v2 = await f.as(f.expert, 'POST', `${base}/visa2`, {});
    assert.equal(v2.status, 200, JSON.stringify(v2.body).slice(0, 300));
    assert.equal(v2.body.cloture.statut, 'visa2');
    // A validated entry is reversed after the visas: the fingerprint changes, the visas are void.
    const reversal = await c.call('POST', `/compta/ecritures/${saleId}/contrepasser`);
    assert.ok(reversal.status < 300, JSON.stringify(reversal.body).slice(0, 200));
    assert.equal((await c.call('POST', `/compta/ecritures/${reversal.body.ecriture.id}/valider`)).status, 200);
    const back = (await c.call('GET', `/cloture/${YEAR}`)).body.cloture;
    assert.equal(back.statut, 'revue');
    assert.equal(back.visa1, null);
    assert.equal(back.visa2, null);
    assert.ok(back.historique.some((h) => h.action === 'visas_annules'));
  });

  test('the return follows the regime: an IFU never gets a G4', async () => {
    const c = await company('PUB-06', 'Petite SARL');
    assert.equal((await c.call('PUT', '/fiscalite/regime', { regime: 'ifu' })).status, 200);
    const file = (await c.call('GET', `/cloture/${YEAR}`)).body.cloture;
    assert.equal(file.declaration, 'G12bis');
  });
});
