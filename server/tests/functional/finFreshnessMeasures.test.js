import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-4 (2026-12-22): freshness of the data sources, age of the source of a rule, progress of the tax calendar and of
// the auto-entrepreneur's formalities, bank gap of the sources screen.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const today = new Date().toISOString().slice(0, 10);
const PRO = { 'X-Espace': 'professionnel' };

async function company(publicKey, wilaya = '16 — Alger') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: `Entreprise ${publicKey}`, currency: 'DZD', publicKey, wilaya } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  return { owner, headers, call: (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json }) };
}

describe('R61-4 — freshness and progress on the screens', () => {
  test('sources: nothing collected is not 0 days; a typed document is 0 days old; the bank row carries the latest gap', async () => {
    const { call, owner, headers } = await company('PUB-06');
    const empty = (await call('GET', '/sources')).body;
    assert.deepEqual([empty.saisie.age.resultat, empty.saisie.age.raison], [null, 'neverCollected']);
    const bank = empty.sources.find((s) => s.cle === 'releve_banque');
    assert.deepEqual([bank.age.resultat, bank.rapprochement.resultat, bank.rapprochement.raison], [null, null, 'noCheck']);

    const doc = await call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: today, dueAt: today, amountExcl: 10_000, taxAmount: 0, currency: 'DZD' });
    assert.equal(doc.status, 201, JSON.stringify(doc.body));
    assert.equal((await call('GET', '/sources')).body.saisie.age.resultat, 0);

    // A bank line makes the bank row dated; the gap of the latest check is the statement minus the books.
    const entry = await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-10-10', label: 'Vente', lines: [{ account: '512', debit: 100000 }, { account: '706', credit: 100000 }] });
    await call('POST', `/compta/ecritures/${entry.body.ecriture.id}/valider`);
    await call('POST', '/compta/rapprochements', { account: '512', checkedAt: '2026-10-31', statementBalance: 100500 });
    const row = (await call('GET', '/sources')).body.sources.find((s) => s.cle === 'releve_banque');
    assert.deepEqual([row.rapprochement.resultat, row.rapprochement.entrees.compte], [500, '512']);
    assert.ok(owner && headers);
  });

  test('the source of a published rule says how long ago it was checked, and when it is out of date', async () => {
    const author = await t.admin();
    const pme = await company('PUB-06');
    const source = await t.request('POST', '/admin/veille/sources', { user: author, json: { name: 'Journal officiel', authority: 'JORADP', url: 'https://www.joradp.dz', frequencyDays: 30 } });
    assert.equal(source.status, 201, JSON.stringify(source.body));
    const sourceId = source.body.source?.id ?? source.body.id;
    assert.ok(sourceId, JSON.stringify(source.body));
    await t.prisma.finRegSource.update({ where: { id: sourceId }, data: { lastCheckedAt: new Date(Date.now() - 60 * 86_400_000) } });

    const rule = await t.request('POST', '/admin/veille/regles', {
      user: author,
      json: { reference: 'LF 2027', article: 'Art. 1', title: 'Règle datée', summary: 'Une règle publiée pour mesurer l’âge de sa source.', theme: 'fiscal', sourceId, sourceUrl: 'https://www.joradp.dz/lf', publishedOn: today, effectiveFrom: today, publics: ['PUB-06'], wilayas: [] },
    });
    assert.equal(rule.status, 201, JSON.stringify(rule.body));
    const id = rule.body.rule.id;
    await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: { comment: 'ok' } });
    assert.equal((await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author })).status, 200);

    const seen = (await t.request('GET', '/fin/entreprise/veille', { user: pme.owner, headers: pme.headers })).body.rules[0];
    assert.deepEqual([seen.source.age.resultat, seen.source.age.perimee, seen.source.age.unite], [60, true, 'jours']);
    const admin = (await t.request('GET', `/admin/veille/regles/${id}`, { user: author })).body.rule;
    assert.equal(admin.source.age.resultat, 60);

    // Checked again today: 0 day, up to date.
    await t.request('POST', `/admin/veille/sources/${sourceId}/verification`, { user: author });
    const fresh = (await t.request('GET', '/fin/entreprise/veille', { user: pme.owner, headers: pme.headers })).body.rules[0];
    assert.deepEqual([fresh.source.age.resultat, fresh.source.age.perimee], [0, false]);
  });

  test('tax calendar: declarations filed over declarations due; an organisation with nothing due is not 0 %', async () => {
    const { call } = await company('PUB-06');
    const c = (await call('GET', `/fiscalite?year=${new Date().getUTCFullYear()}`)).body;
    assert.equal(c.progression.formule_id, 'CAL-0079');
    const due = c.echeances.filter((r) => !r.optionnel && (r.status === 'filed' || (r.status === 'late' && !r.siAssujetti)));
    const filed = due.filter((r) => r.status === 'filed').length;
    assert.deepEqual([c.progression.entrees.validees, c.progression.entrees.exigibles], [filed, due.length]);
    if (due.length === 0) assert.deepEqual([c.progression.resultat, c.progression.raison], [null, 'noStepDue']);
    else assert.equal(c.progression.resultat, Math.round((filed / due.length) * 1000) / 1000);
  });

  test('auto-entrepreneur formalities: steps done over the 6 steps, as a rate', async () => {
    const { call } = await company('PUB-02');
    assert.deepEqual([(await call('GET', '/demarches')).body.progression.resultat, (await call('GET', '/demarches')).body.progression.entrees], [0, { validees: 0, exigibles: 6 }]);
    const after = (await call('PUT', '/demarches/etapes/depot', { done: true })).body;
    assert.deepEqual([after.progression.resultat, after.progression.entrees.validees], [0.167, 1]);
  });
});
