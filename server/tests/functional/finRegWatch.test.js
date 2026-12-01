import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { outbox } from '../../src/services/mail.service.js';

// R25 (2026-12-01, the client insists): la veille réglementaire. A rule is
// written from an official source, approved by two administrators who are not
// its author, then published; only then does an organisation of the public it
// concerns see it, and get told.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const today = new Date().toISOString().slice(0, 10);

async function company(publicKey, wilaya = '16 — Alger') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: `Entreprise ${publicKey}`, currency: 'DZD', publicKey, wilaya } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id } };
}

const rule = (extra = {}) => ({
  reference: 'Loi de finances 2027',
  article: 'Art. 12',
  title: 'Nouveau seuil de l’IFU',
  summary: 'Le seuil de chiffre d’affaires du régime de l’IFU change pour les petites entreprises.',
  theme: 'fiscal',
  sourceUrl: 'https://www.mfdgi.gov.dz/loi-de-finances-2027',
  publishedOn: today,
  effectiveFrom: today,
  publics: ['PUB-05', 'PUB-06'],
  wilayas: [],
  ...extra,
});

describe('R25 — veille réglementaire : the review', () => {
  test('two approvers who are not the author, then the publication; nothing shows before', async () => {
    const [author, second, third] = [await t.admin(), await t.admin(), await t.admin()];
    const pme = await company('PUB-06');
    const pmi = await company('PUB-07');

    const created = await t.request('POST', '/admin/veille/regles', { user: author, json: rule() });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.rule.id;
    assert.equal(created.body.rule.ruleKey, 'REG-0001');
    assert.equal(created.body.rule.status, 'draft');

    const watch = async (c) => (await t.request('GET', '/fin/entreprise/veille', { user: c.owner, headers: c.as })).body;
    assert.deepEqual((await watch(pme)).rules, [], 'a draft is invisible to the organisations');

    assert.equal((await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author })).status, 200);
    const own = await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: {} });
    assert.equal(own.status, 403);
    assert.equal(own.body.error.details.reason, 'ownRule');
    assert.equal((await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: second, json: {} })).status, 200);
    const twice = await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: second, json: {} });
    assert.equal(twice.status, 403);
    assert.equal(twice.body.error.details.reason, 'alreadyApproved');
    const early = await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    assert.equal(early.status, 409, 'one approval is not enough');
    assert.deepEqual((await watch(pme)).rules, [], 'still invisible');

    const approved = await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: third, json: { comment: 'Conforme au JO' } });
    assert.equal(approved.body.rule.status, 'approved');
    assert.deepEqual({ organisations: approved.body.cohort.organisations, people: approved.body.cohort.people }, { organisations: 1, people: 1 }, 'counted, never listed');
    assert.equal(approved.body.cohort.members, undefined);

    const published = await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    assert.equal(published.body.rule.status, 'published');
    assert.deepEqual(
      published.body.journal.map((e) => e.action),
      ['created', 'submitted', 'approved1', 'approved2', 'published', 'notified'],
    );

    const seen = await watch(pme);
    assert.equal(seen.rules.length, 1);
    assert.equal(seen.rules[0].state, 'inForce');
    assert.equal(seen.rules[0].impact, 'concerned');
    assert.equal(seen.unread, 1);
    assert.equal(seen.rules[0].author, undefined, 'no reviewer is named to the organisations');
    assert.deepEqual((await watch(pmi)).rules, [], 'a PMI is not concerned');

    const notes = (await t.request('GET', '/fin/notifications', { user: pme.owner })).body;
    const list = notes.notifications ?? notes;
    assert.ok(list.some((n) => n.type === 'reg_rule' && n.link === '/pro/veille'), JSON.stringify(list).slice(0, 300));
    assert.ok(!((await t.request('GET', '/fin/notifications', { user: pmi.owner })).body.notifications ?? []).some((n) => n.type === 'reg_rule'));

    const read = await t.request('POST', `/fin/entreprise/veille/${id}/lu`, { user: pme.owner, headers: pme.as });
    assert.equal(read.status, 200);
    assert.ok(read.body.readAt);
    assert.equal((await watch(pme)).unread, 0);
    assert.equal((await t.request('POST', `/fin/entreprise/veille/${id}/lu`, { user: pmi.owner, headers: pmi.as })).status, 404);
  });

  test('a rule without an official https source, or without its date, cannot be submitted', async () => {
    const author = await t.admin();
    const bare = await t.request('POST', '/admin/veille/regles', { user: author, json: rule({ sourceUrl: null, effectiveFrom: null }) });
    const refused = await t.request('POST', `/admin/veille/regles/${bare.body.rule.id}/soumettre`, { user: author });
    assert.equal(refused.status, 422);
    assert.deepEqual(refused.body.error.details.missing, ['sourceUrl', 'effectiveFrom']);
    const http = await t.request('POST', '/admin/veille/regles', { user: author, json: rule({ sourceUrl: 'http://exemple.dz/texte' }) });
    const insecure = await t.request('POST', `/admin/veille/regles/${http.body.rule.id}/soumettre`, { user: author });
    assert.equal(insecure.body.error.details.reason, 'sourceNotOfficial');
  });

  test('a rejection sends the rule back to its author; a change clears the approvals', async () => {
    const [author, reviewer] = [await t.admin(), await t.admin()];
    const id = (await t.request('POST', '/admin/veille/regles', { user: author, json: rule() })).body.rule.id;
    await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: reviewer, json: {} });
    const rejected = await t.request('POST', `/admin/veille/regles/${id}/rejeter`, { user: reviewer, json: { reason: 'Article mal cité' } });
    assert.equal(rejected.body.rule.status, 'rejected');
    assert.equal(rejected.body.rule.firstApprover, null);
    const edited = await t.request('PUT', `/admin/veille/regles/${id}`, { user: author, json: rule({ article: 'Art. 13' }) });
    assert.equal(edited.body.rule.status, 'draft');
  });

  test('a new version replaces the published one, and the organisation sees what changed', async () => {
    const [author, a, b] = [await t.admin(), await t.admin(), await t.admin()];
    const pme = await company('PUB-06');
    const publish = async (id) => {
      await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
      await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: a, json: {} });
      await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: b, json: {} });
      return t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    };
    const v1 = (await t.request('POST', '/admin/veille/regles', { user: author, json: rule() })).body.rule.id;
    await publish(v1);
    const draft = await t.request('POST', `/admin/veille/regles/${v1}/version`, { user: author });
    assert.equal(draft.status, 201);
    assert.equal(draft.body.rule.version, 2);
    const v2 = draft.body.rule.id;
    await t.request('PUT', `/admin/veille/regles/${v2}`, { user: author, json: rule({ article: 'Art. 14' }) });
    await publish(v2);

    const seen = (await t.request('GET', '/fin/entreprise/veille', { user: pme.owner, headers: pme.as })).body;
    assert.equal(seen.rules.length, 1, 'the replaced version is no longer shown');
    assert.equal(seen.rules[0].version, 2);
    assert.deepEqual(seen.rules[0].changes, [{ field: 'article', before: 'Art. 12', after: 'Art. 14' }]);
  });
});

describe('R25 — veille réglementaire : the organisations', () => {
  test('a profile without its wilaya: the impact of a local rule is undetermined, and said so', async () => {
    const [author, a, b] = [await t.admin(), await t.admin(), await t.admin()];
    const pme = await company('PUB-06', null);
    const id = (await t.request('POST', '/admin/veille/regles', { user: author, json: rule({ publics: [], wilayas: ['31 — Oran'] }) })).body.rule.id;
    await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: a, json: {} });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: b, json: {} });
    await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    const seen = (await t.request('GET', '/fin/entreprise/veille', { user: pme.owner, headers: pme.as })).body;
    assert.equal(seen.profile.complete, false);
    assert.equal(seen.rules[0].impact, 'indeterminate');
  });

  test('the bulletin by email needs the consent; the subscriber receives the rules of their themes', async () => {
    const [author, a, b] = [await t.admin(), await t.admin(), await t.admin()];
    const pme = await company('PUB-06');
    const noConsent = await t.request('PUT', '/fin/entreprise/veille/abonnement', { user: pme.owner, headers: pme.as, json: { themes: ['fiscal'], email: true } });
    assert.equal(noConsent.status, 422);
    const subscribed = await t.request('PUT', '/fin/entreprise/veille/abonnement', { user: pme.owner, headers: pme.as, json: { themes: ['fiscal'], email: true, consent: true } });
    assert.equal(subscribed.status, 200);
    assert.ok(subscribed.body.consentAt);

    const id = (await t.request('POST', '/admin/veille/regles', { user: author, json: rule() })).body.rule.id;
    await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: a, json: {} });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: b, json: {} });
    const before = outbox.length;
    await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    const sent = outbox.slice(before).filter((mail) => mail.to === pme.owner.email);
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /mfdgi\.gov\.dz/);
    assert.match(sent[0].text, /ne vaut pas déclaration ni conformité/);

    const draft = (await t.request('GET', '/admin/veille/bulletin', { user: author })).body;
    assert.equal(draft.rules.length, 1);
    const bulletin = await t.request('POST', '/admin/veille/bulletin', { user: author, json: { title: 'Bulletin de décembre', ruleIds: [id] } });
    assert.equal(bulletin.status, 201);
    assert.equal(bulletin.body.recipients, 1);
    assert.equal((await t.request('GET', '/admin/veille/bulletin', { user: author })).body.rules.length, 0, 'the next bulletin starts after this one');
  });

  test('only administrators reach the back-office; the sources say when they are due for a check', async () => {
    const pme = await company('PUB-06');
    assert.equal((await t.request('GET', '/admin/veille/regles', { user: pme.owner })).status, 403);
    const admin = await t.admin();
    const source = await t.request('POST', '/admin/veille/sources', { user: admin, json: { name: 'Journal officiel', authority: 'SGG', url: 'https://www.joradp.dz', frequencyDays: 7 } });
    assert.equal(source.status, 201);
    assert.equal(source.body.source.stale, false);
    assert.equal(source.body.source.ageDays, 0);
  });
});
