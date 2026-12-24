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
  test('one administrator writes, validates and publishes; nothing shows before', async () => {
    const author = await t.admin();
    const pme = await company('PUB-06');
    const pmi = await company('PUB-07');

    const created = await t.request('POST', '/admin/veille/regles', { user: author, json: rule() });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.rule.id;
    assert.equal(created.body.rule.ruleKey, 'REG-0001');
    assert.equal(created.body.rule.status, 'draft');

    const watch = async (c) => (await t.request('GET', '/fin/entreprise/veille', { user: c.owner, headers: c.as })).body;
    assert.deepEqual((await watch(pme)).rules, [], 'a draft is invisible to the organisations');

    const early = await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    assert.equal(early.status, 409, 'not validated yet');
    assert.equal((await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author })).status, 200);
    assert.deepEqual((await watch(pme)).rules, [], 'still invisible');

    // R25 (2026-12-02): one administrator is enough, the author included.
    const approved = await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: { comment: 'Conforme au JO' } });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.rule.status, 'approved');
    assert.deepEqual({ organisations: approved.body.cohort.organisations, people: approved.body.cohort.people }, { organisations: 1, people: 1 }, 'counted, never listed');
    assert.equal(approved.body.cohort.members, undefined);

    const published = await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    assert.equal(published.body.rule.status, 'published');
    assert.deepEqual(
      published.body.journal.map((e) => e.action),
      ['created', 'submitted', 'approved', 'published', 'notified'],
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

  test('a rejection sends the rule back to draft; a change clears the validation', async () => {
    const author = await t.admin();
    const reviewer = author;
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
    const author = await t.admin();
    const pme = await company('PUB-06');
    const publish = async (id) => {
      await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
      await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: {} });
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
    const author = await t.admin();
    const pme = await company('PUB-06', null);
    const id = (await t.request('POST', '/admin/veille/regles', { user: author, json: rule({ publics: [], wilayas: ['31 — Oran'] }) })).body.rule.id;
    await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: {} });
    await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
    const seen = (await t.request('GET', '/fin/entreprise/veille', { user: pme.owner, headers: pme.as })).body;
    assert.equal(seen.profile.complete, false);
    assert.equal(seen.rules[0].impact, 'indeterminate');
  });

  test('the bulletin by email needs the consent; the subscriber receives the rules of their themes', async () => {
    const author = await t.admin();
    const pme = await company('PUB-06');
    const noConsent = await t.request('PUT', '/fin/entreprise/veille/abonnement', { user: pme.owner, headers: pme.as, json: { themes: ['fiscal'], email: true } });
    assert.equal(noConsent.status, 422);
    const subscribed = await t.request('PUT', '/fin/entreprise/veille/abonnement', { user: pme.owner, headers: pme.as, json: { themes: ['fiscal'], email: true, consent: true } });
    assert.equal(subscribed.status, 200);
    assert.ok(subscribed.body.consentAt);
    // SRV-0150: the consent is also written in the history; withdrawing it adds a line, the first stays.
    await t.request('PUT', '/fin/entreprise/veille/abonnement', { user: pme.owner, headers: pme.as, json: { themes: ['fiscal'], email: false } });
    const history = await t.prisma.consentEvent.findMany({ where: { channel: 'regwatch', subjectId: pme.owner.id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(history.map((e) => e.kind), ['given', 'withdrawn']);
    await t.request('PUT', '/fin/entreprise/veille/abonnement', { user: pme.owner, headers: pme.as, json: { themes: ['fiscal'], email: true, consent: true } });

    const id = (await t.request('POST', '/admin/veille/regles', { user: author, json: rule() })).body.rule.id;
    await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
    await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: {} });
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

  test('the organisation search finds a rule in force for its public, never an expired one nor another public\'s', async () => {
    const author = await t.admin();
    const pme = await company('PUB-06');
    const publish = async (extra) => {
      const made = await t.request('POST', '/admin/veille/regles', { user: author, json: rule(extra) });
      assert.equal(made.status, 201, JSON.stringify(made.body));
      const id = made.body.rule.id;
      await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
      await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: {} });
      assert.equal((await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author })).status, 200);
      return id;
    };
    const source = (await t.request('POST', '/admin/veille/sources', { user: author, json: { name: 'Journal officiel', authority: 'SGG', url: 'https://www.joradp.dz', frequencyDays: 30 } })).body;
    const sourceId = source.source?.id ?? source.id;
    const inForce = await publish({ title: 'Seuil de la franchise de TVA', sourceId });
    await publish({ title: 'Franchise de TVA abrogée', effectiveFrom: '2020-01-01', effectiveTo: '2020-12-31' });
    await publish({ title: 'Franchise de TVA des exportateurs', publics: ['PUB-07'] });
    const found = (await t.request('GET', '/fin/entreprise/recherche?q=franchise&type=rule', { user: pme.owner, headers: pme.as })).body.resultats;
    assert.deepEqual(found.map((r) => r.id), [inForce]);
    assert.match(found[0].subtitle, /inForce/);
    // MES-0146: the result carries the age of its official source (the same measure as the watch); null only without a source.
    assert.deepEqual([found[0].ageSource.resultat, found[0].ageSource.perimee], [0, false], 'checked today, within its 30 days');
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

// SRV-0058 (2026-12-24): the search of the watch is the server's — text, theme, state, unread — with its facets, journalled.
describe('searching the regulatory watch', () => {
  test('filters on the server, counts the facets and keeps the search in the journal', async () => {
    const author = await t.admin();
    const pme = await company('PUB-06');
    const publish = async (json) => {
      const id = (await t.request('POST', '/admin/veille/regles', { user: author, json })).body.rule.id;
      await t.request('POST', `/admin/veille/regles/${id}/soumettre`, { user: author });
      await t.request('POST', `/admin/veille/regles/${id}/approuver`, { user: author, json: {} });
      await t.request('POST', `/admin/veille/regles/${id}/publier`, { user: author });
      return id;
    };
    await publish(rule());
    await publish(rule({ reference: 'Décret 27-01', title: 'Déclaration CNAS mensuelle', summary: 'La cotisation sociale se déclare chaque mois.', theme: 'social' }));
    const search = (query) => t.request('GET', `/fin/entreprise/veille?${new URLSearchParams(query)}`, { user: pme.owner, headers: pme.as });
    const all = (await search({ q: '' })).body;
    assert.equal(all.total, 2);
    const social = (await search({ theme: 'social' })).body;
    assert.deepEqual(social.rules.map((r) => r.theme), ['social']);
    assert.deepEqual(social.facettes.themes, { fiscal: 1, social: 1 }, 'a facet counts as if its own filter were off');
    assert.deepEqual((await search({ q: 'ifu seuil' })).body.rules.map((r) => r.title), ['Nouveau seuil de l’IFU'], 'every word, accents and case ignored');
    assert.equal((await search({ q: 'déclaration', theme: 'fiscal' })).body.rules.length, 0);
    assert.equal((await search({ state: 'nimporte' })).status, 400);
    const logged = await t.prisma.finOrganizationJournal.findMany({ where: { businessId: pme.as['X-Organisation'], action: 'regwatch.search' } });
    assert.equal(logged.length, 4);
    assert.equal(logged.find((l) => l.details.theme === 'social').details.resultats, 1);
    // Without a search, the watch is unchanged.
    assert.equal((await t.request('GET', '/fin/entreprise/veille', { user: pme.owner, headers: pme.as })).body.facettes, undefined);
  });
});

