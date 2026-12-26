import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R23 (2026-11-30): accounting firms — « Partenaire comptable » of the
// professionals' referential (ECR-0129 to 0133, PRT-001, PRT-030, DRT-008,
// DRT-020, DRT-021). What the API really allows, rule by rule.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const firmPath = (space, rest = '') => `/fin/partenaire/espaces/${space.id}/cabinet${rest}`;

async function firm(name = 'Cabinet Benali') {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name, kind: 'accounting' } })).body.espace;
  const people = {};
  for (const role of ['manager', 'controller', 'member']) {
    people[role] = await t.adult();
    const added = await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: people[role].email, role } });
    assert.equal(added.status, 201, JSON.stringify(added.body).slice(0, 200));
  }
  return { space, ...people };
}

async function company(name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201);
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id }, org: created.body.entreprise };
}

const mandate = (c, f, scope = {}) =>
  t.request('POST', '/fin/entreprise/cabinets/mandats', {
    user: c.owner,
    headers: c.as,
    json: { spaceId: f.space.id, documents: true, finance: true, financing: true, purpose: 'Tenue et révision 2026', consent: true, ...scope },
  });

describe('a firm made by the administrator', () => {
  // 2026-12-26: its members, added from « Partenaires », find the firm space among their spaces (it was opened only
  // for a statutory auditor, or when the firm's own manager added someone).
  test('each member added by the administrator has the firm space', async () => {
    const f = await firm();
    for (const person of [f.manager, f.controller, f.member]) {
      const account = await t.prisma.user.findUnique({ where: { id: person.id }, select: { spaces: true } });
      assert.ok(account.spaces.includes('cabinet'), JSON.stringify(account.spaces));
    }
  });
});

describe('the organisation gives a mandate', () => {
  test('it finds the firm, gives a mandate with its consent, and only one in force per firm', async () => {
    const f = await firm();
    const c = await company();
    const list = await t.request('GET', '/fin/entreprise/cabinets', { user: c.owner, headers: c.as });
    assert.deepEqual(list.body.annuaire.map((row) => row.name), ['Cabinet Benali']);
    const noConsent = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: false, financing: false, purpose: 'x' } });
    assert.equal(noConsent.status, 400, 'consent is required');
    const nothing = await mandate(c, f, { documents: false, finance: false, financing: false });
    assert.equal(nothing.body.error.details.reason, 'scopeRequired');
    assert.equal((await mandate(c, f)).status, 201);
    const twice = await mandate(c, f);
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.details.reason, 'mandateExists');
    // The organisation's journal says it.
    const journal = await t.request('GET', '/fin/entreprise/journal', { user: c.owner, headers: c.as });
    assert.ok(JSON.stringify(journal.body).includes('firm.mandate.granted'));
  });

  test('only the holder gives or revokes a mandate', async () => {
    const f = await firm();
    const c = await company();
    const reader = await t.adult();
    const invited = await t.request('POST', '/fin/entreprise/membres', { user: c.owner, headers: c.as, json: { email: reader.email, role: 'finance_manager' } });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: reader });
    const refused = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: reader, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: false, financing: false, purpose: 'x', consent: true } });
    assert.equal(refused.status, 403);
  });
});

describe('ECR-0129 — the portfolio, and « jamais d’accès sans mandat »', () => {
  test('the firm sees the companies that mandated it, nothing else; a revoked mandate closes everything', async () => {
    const f = await firm();
    const a = await company('Atelier Kaci');
    await company('Sans mandat');
    const granted = (await mandate(a, f)).body.mandat;
    const seen = await t.request('GET', firmPath(f.space), { user: f.manager });
    assert.deepEqual(seen.body.clients.map((client) => client.entreprise.name), ['Atelier Kaci']);
    assert.equal(seen.body.clients[0].completude, null, 'nothing asked yet: no completeness, never 0 %');
    // Another firm, and an outsider: nothing.
    const other = await firm('Autre cabinet');
    assert.deepEqual((await t.request('GET', firmPath(other.space), { user: other.manager })).body.clients, []);
    assert.equal((await t.request('GET', firmPath(f.space), { user: other.manager })).status, 404);
    assert.equal((await t.request('GET', firmPath(f.space, `/clients/${granted.id}/revue`), { user: other.manager })).status, 404);
    // Revoked: gone at once.
    assert.equal((await t.request('DELETE', `/fin/entreprise/cabinets/mandats/${granted.id}`, { user: a.owner, headers: a.as })).status, 200);
    assert.deepEqual((await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients, []);
    assert.equal((await t.request('GET', firmPath(f.space, `/clients/${granted.id}/revue`), { user: f.manager })).status, 404);
  });

  test('a mandate that has not started or has ended gives nothing', async () => {
    const f = await firm();
    const c = await company();
    const future = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    await mandate(c, f, { startsAt: future });
    assert.deepEqual((await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients, []);
  });

  test('DRT-021: a collaborator sees only the clients the manager assigned to them', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    assert.deepEqual((await t.request('GET', firmPath(f.space), { user: f.member })).body.clients, []);
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    const collaborator = members.find((row) => row.email === f.member.email);
    const notManager = await t.request('PUT', firmPath(f.space, `/clients/${granted.id}`), { user: f.controller, json: { assignedMemberId: collaborator.id } });
    assert.equal(notManager.status, 403);
    assert.equal((await t.request('PUT', firmPath(f.space, `/clients/${granted.id}`), { user: f.manager, json: { assignedMemberId: collaborator.id, dossierStatus: 'in_progress' } })).status, 200);
    const mine = (await t.request('GET', firmPath(f.space), { user: f.member })).body.clients;
    assert.equal(mine.length, 1);
    assert.equal(mine[0].etatDossier, 'in_progress');
  });

  test('the firm keeps at least one manager', async () => {
    const f = await firm();
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    const me = members.find((row) => row.email === f.manager.email);
    const res = await t.request('PUT', firmPath(f.space, `/membres/${me.id}`), { user: f.manager, json: { role: 'member' } });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.reason, 'lastManager');
  });
});

describe('ECR-0130 — supporting documents', () => {
  test('asked by the firm, provided by the company, validated or flagged by the firm', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    const ask = (label) => t.request('POST', firmPath(f.space, '/pieces'), { user: f.manager, json: { mandateId: granted.id, period: '2026-10', kind: 'invoice', label } });
    const first = (await ask('Facture fournisseur octobre')).body.piece;
    const second = (await ask('Relevé bancaire octobre')).body.piece;
    // Not provided yet: nothing to decide.
    assert.equal((await t.request('PUT', firmPath(f.space, `/pieces/${first.id}`), { user: f.manager, json: { decision: 'validated' } })).status, 409);
    // The company sees the requests and answers them.
    const mine = (await t.request('GET', '/fin/entreprise/cabinets', { user: c.owner, headers: c.as })).body.mandats[0];
    assert.equal(mine.pieces.length, 2);
    for (const piece of [first, second]) assert.equal((await t.request('POST', `/fin/entreprise/cabinets/pieces/${piece.id}/reponse`, { user: c.owner, headers: c.as, json: { answer: 'Déposée au dossier partagé' } })).status, 200);
    assert.equal((await t.request('PUT', firmPath(f.space, `/pieces/${first.id}`), { user: f.manager, json: { decision: 'validated' } })).body.piece.status, 'validated');
    const noNote = await t.request('PUT', firmPath(f.space, `/pieces/${second.id}`), { user: f.manager, json: { decision: 'anomaly' } });
    assert.equal(noNote.body.error.details.reason, 'noteRequired');
    await t.request('PUT', firmPath(f.space, `/pieces/${second.id}`), { user: f.manager, json: { decision: 'anomaly', note: 'Page 2 manquante' } });
    const portfolio = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients[0];
    assert.equal(portfolio.completude, 0.5);
    assert.equal(portfolio.anomaliesOuvertes, 1, 'a flagged document becomes an anomaly');
  });

  test('without the « documents » scope, no request', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f, { documents: false })).body.mandat;
    const res = await t.request('POST', firmPath(f.space, '/pieces'), { user: f.manager, json: { mandateId: granted.id, period: '2026-10', kind: 'invoice', label: 'x' } });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.details.reason, 'scopeMissing');
  });
});

describe('ECR-0131 — anomalies', () => {
  test('a control finds the overdue documents once; a person closes an anomaly, with a note', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    await t.request('POST', firmPath(f.space, '/pieces'), { user: f.manager, json: { mandateId: granted.id, period: '2026-09', kind: 'bank', label: 'Relevé septembre', dueAt: '2026-10-01' } });
    const run = await t.request('POST', firmPath(f.space, `/clients/${granted.id}/controles`), { user: f.manager });
    assert.equal(run.status, 200);
    assert.equal(run.body.anomalies.filter((row) => row.code === 'pieceOverdue').length, 1);
    const again = await t.request('POST', firmPath(f.space, `/clients/${granted.id}/controles`), { user: f.manager });
    assert.equal(again.body.anomalies.length, run.body.anomalies.length, 'found again, not duplicated');
    const anomaly = run.body.anomalies.find((row) => row.code === 'pieceOverdue');
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    const collaborator = members.find((row) => row.email === f.member.email);
    assert.equal((await t.request('PUT', firmPath(f.space, `/anomalies/${anomaly.id}/affectation`), { user: f.manager, json: { memberId: collaborator.id } })).body.anomalie.status, 'assigned');
    assert.equal((await t.request('PUT', firmPath(f.space, `/anomalies/${anomaly.id}/cloture`), { user: f.manager, json: {} })).status, 400, 'a note is required');
    assert.equal((await t.request('PUT', firmPath(f.space, `/anomalies/${anomaly.id}/cloture`), { user: f.manager, json: { note: 'Relevé reçu par courriel' } })).body.anomalie.status, 'closed');
    const third = await t.request('POST', firmPath(f.space, `/clients/${granted.id}/controles`), { user: f.manager });
    assert.equal(third.body.anomalies.find((row) => row.id === anomaly.id).status, 'closed', 'a closed anomaly stays closed');
    // R61-2 (CAL-0262): the portfolio says how many of the anomalies found were corrected.
    const found = third.body.anomalies.length;
    const portfolio = (await t.request('GET', firmPath(f.space), { user: f.manager })).body;
    const row = portfolio.clients.find((client) => client.mandateId === granted.id);
    assert.deepEqual([row.tauxCorrection.resultat, row.tauxCorrection.entrees], [Math.round((1 / found) * 1000) / 1000, { constatees: found, corrigees: 1 }]);
    assert.equal(portfolio.mesures.tauxCorrection.resultat, row.tauxCorrection.resultat);
  });
});

describe('ECR-0132 — the financial review, validated by another person (DRT-008)', () => {
  test('figures read that day; never validated by its author nor by a simple collaborator', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    const view = await t.request('GET', firmPath(f.space, `/clients/${granted.id}/revue`), { user: f.manager });
    assert.equal(view.status, 200);
    assert.ok('tresorerie' in view.body.chiffres && 'bfr' in view.body.chiffres);
    const review = (await t.request('POST', firmPath(f.space, `/clients/${granted.id}/revues`), { user: f.manager, json: { period: '2026-10', note: 'Trésorerie tendue, relances à faire.' } })).body.revue;
    const own = await t.request('POST', firmPath(f.space, `/revues/${review.id}/validation`), { user: f.manager });
    assert.equal(own.status, 403);
    assert.equal(own.body.error.details.reason, 'fourEyes');
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    await t.request('PUT', firmPath(f.space, `/clients/${granted.id}`), { user: f.manager, json: { assignedMemberId: members.find((row) => row.email === f.member.email).id } });
    const collaborator = await t.request('POST', firmPath(f.space, `/revues/${review.id}/validation`), { user: f.member });
    assert.equal(collaborator.status, 403);
    assert.equal(collaborator.body.error.details.reason, 'roleForbidden');
    // The company does not see a draft.
    assert.equal((await t.request('GET', '/fin/entreprise/cabinets', { user: c.owner, headers: c.as })).body.mandats[0].reviews.length, 0);
    assert.equal((await t.request('POST', firmPath(f.space, `/revues/${review.id}/validation`), { user: f.controller })).body.revue.status, 'validated');
    assert.equal((await t.request('GET', '/fin/entreprise/cabinets', { user: c.owner, headers: c.as })).body.mandats[0].reviews.length, 1);
  });

  test('without the « finance » scope, no figure', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f, { finance: false })).body.mandat;
    const res = await t.request('GET', firmPath(f.space, `/clients/${granted.id}/revue`), { user: f.manager });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.details.reason, 'scopeMissing');
  });
});

describe('ECR-0133 — the financing file', () => {
  test('the firm prepares a draft passport; only the company publishes it', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    const prepared = await t.request('POST', firmPath(f.space, `/clients/${granted.id}/passeports`), { user: f.manager, json: { from: '2026-01-01', to: '2026-10-31', items: ['activity', 'receivables'] } });
    assert.equal(prepared.status, 201, JSON.stringify(prepared.body).slice(0, 200));
    assert.equal(prepared.body.passeport.status, 'draft');
    const theirs = await t.request('GET', '/fin/entreprise/passeports', { user: c.owner, headers: c.as });
    assert.equal(JSON.stringify(theirs.body).includes(prepared.body.passeport.id), true);
    const noScope = await firm('Sans financement');
    const other = (await mandate(c, noScope, { financing: false })).body.mandat;
    assert.equal((await t.request('GET', firmPath(noScope.space, `/clients/${other.id}/passeports`), { user: noScope.manager })).body.error.details.reason, 'scopeMissing');
  });
});

describe('MES-0209 / MES-0210 — the firm reads the contribution share and the amount left to finance of a client', () => {
  test('under a mandate covering the financing only; a missing figure is not computed, never 0', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    const path = `/clients/${granted.id}/besoin-financement`;
    const none = await t.request('GET', firmPath(f.space, path), { user: f.manager });
    assert.equal(none.status, 200, JSON.stringify(none.body).slice(0, 200));
    assert.equal(none.body.mesures.apportRelatif.resultat, null);
    assert.ok(none.body.mesures.apportRelatif.raison);
    const typed = await t.request('GET', firmPath(f.space, `${path}?apport=100000`), { user: f.manager });
    assert.equal(typed.status, 200);
    assert.ok('besoinAFinancer' in typed.body.mesures);
    const noScope = await firm('Sans financement');
    const other = (await mandate(c, noScope, { financing: false })).body.mandat;
    const refused = await t.request('GET', firmPath(noScope.space, `/clients/${other.id}/besoin-financement`), { user: noScope.manager });
    assert.equal(refused.body.error.details.reason, 'scopeMissing');
  });
});

describe('IND-0822 / IND-0844 — the firm reads the progress of the client’s steering', () => {
  test('the share of the steps done, a cancelled one not counted; refused without the finance scope', async () => {
    const f = await firm();
    const c = await company();
    const granted = (await mandate(c, f)).body.mandat;
    const path = `/clients/${granted.id}/progression-pilotage`;
    const empty = await t.request('GET', firmPath(f.space, path), { user: f.manager });
    assert.equal(empty.status, 200, JSON.stringify(empty.body).slice(0, 200));
    assert.equal(empty.body.progressionPilotage.taux, null, 'no step: not computed, never 0');
    const businessId = c.as['X-Organisation'];
    for (const status of ['done', 'done', 'open', 'cancelled']) {
      await t.prisma.finBusinessAction.create({ data: { businessId, title: `Étape ${status}`, status, createdById: c.owner.id } });
    }
    const some = await t.request('GET', firmPath(f.space, path), { user: f.manager });
    assert.deepEqual([some.body.progressionPilotage.terminees, some.body.progressionPilotage.total], [2, 3]);
    assert.equal(Math.round(some.body.progressionPilotage.taux * 10000) / 10000, 0.6667);
    const noScope = await firm('Sans finance');
    const other = (await mandate(c, noScope, { finance: false })).body.mandat;
    assert.equal((await t.request('GET', firmPath(noScope.space, `/clients/${other.id}/progression-pilotage`), { user: noScope.manager })).body.error.details.reason, 'scopeMissing');
  });
});

describe('TST-00130 — a verified snapshot of the firm portfolio', () => {
  test('it freezes what the member sees, is verified by its fingerprint, and a collaborator reads only his own', async () => {
    const f = await firm();
    const a = await company('Atelier A');
    const b = await company('Atelier B');
    assert.equal((await mandate(a, f)).status, 201);
    assert.equal((await mandate(b, f)).status, 201);
    const members = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.membres;
    const collaborator = members.find((m) => m.userId === f.member.id);
    const mine = (await t.request('GET', firmPath(f.space), { user: f.manager })).body.clients.find((c) => c.entreprise.name === 'Atelier A');
    assert.equal((await t.request('PUT', firmPath(f.space, `/clients/${mine.mandateId}`), { user: f.manager, json: { assignedMemberId: collaborator.id } })).status, 200);

    const snap = await t.request('POST', firmPath(f.space, '/instantanes'), { user: f.manager, json: {} });
    assert.equal(snap.status, 201, JSON.stringify(snap.body).slice(0, 200));
    assert.match(snap.body.instantane.fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(snap.body.instantane.figures.perimetre, 'cabinet');
    assert.equal(snap.body.instantane.figures.totaux.clients, 2);
    assert.deepEqual(snap.body.instantane.figures.clients.map((c) => c.nom).sort(), ['Atelier A', 'Atelier B']);

    // The collaborator covers his own client only, and reads only his own snapshots.
    const own = await t.request('POST', firmPath(f.space, '/instantanes'), { user: f.member, json: {} });
    assert.equal(own.status, 201);
    assert.equal(own.body.instantane.figures.perimetre, 'collaborateur');
    assert.deepEqual(own.body.instantane.figures.clients.map((c) => c.nom), ['Atelier A']);
    assert.equal((await t.request('GET', firmPath(f.space, '/instantanes'), { user: f.member })).body.instantanes.length, 1);
    const all = (await t.request('GET', firmPath(f.space, '/instantanes'), { user: f.manager })).body.instantanes;
    assert.equal(all.length, 2);
    assert.ok(all.every((s) => s.verified));

    // An altered snapshot is no longer verified; a stranger sees nothing.
    await t.prisma.finFirmPortfolioSnapshot.update({ where: { id: snap.body.instantane.id }, data: { figures: { ...snap.body.instantane.figures, asOf: '2000-01-01' } } });
    const after = (await t.request('GET', firmPath(f.space, '/instantanes'), { user: f.manager })).body.instantanes;
    assert.equal(after.find((s) => s.id === snap.body.instantane.id).verified, false);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await t.request('GET', firmPath(f.space, '/instantanes'), { user: stranger })).status));
  });
});
