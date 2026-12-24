import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Who may call what — decided by the BACKEND. The audit walks EVERY route that
// is really registered in Express, so a route added later is checked automatically:
// it must either be declared public here (on purpose) or demand a session.

// Public ON PURPOSE. Anything else must answer 401 to an anonymous request.
const PUBLIC = new Set([
  'GET /api/health',
  // F2/F3 (2026-12-22): links with a secret, given by an organisation to an outside person who has no account (project
  // controller or financier, carrier or forwarder); each is checked by the secret and answers nothing without it.
  'GET /api/invites-projet/:secret',
  'POST /api/invites-projet/:secret/independance',
  'POST /api/invites-projet/:secret/decisions',
  'POST /api/invites-projet/:secret/rapport',
  'POST /api/invites-projet/:secret/statut',
  'GET /api/invites-expedition/:secret',
  'POST /api/invites-expedition/:secret/jalons',
  'POST /api/invites-expedition/:secret/preuve',
  // Read by search engines at the root of the site (P12-06), outside the API;
  // tested in functional/seo.test.js.
  'GET /robots.txt',
  'GET /sitemap.xml',
  'POST /api/auth/register',
  'POST /api/auth/login',
  // R36: « mot de passe oublié » — by nature for someone who cannot sign in.
  'POST /api/auth/mot-de-passe-oublie',
  'POST /api/auth/reinitialiser',
  'POST /api/auth/logout',
  'POST /api/contact',
  'POST /api/incidents',
  // R26-05: the law 18-07 form, signed in or not; R26-08: the public regulatory watch.
  'POST /api/donnees/demandes',
  'GET /api/veille',
  'GET /api/account-types',
  'GET /api/settings/public', // public by nature: maintenance banner and contact details (P3-16)
  'GET /api/certificates/:number',
  'GET /api/blog/articles',
  'GET /api/blog/articles/:slug',
  'GET /api/blog/articles/:slug/cover',
  'GET /api/blog/categories',
  'GET /api/blog/tags',
  'GET /api/blog/media/:id',
  'GET /api/blog/recommendations', // public: answers for anonymous visitors too (P3-04)
  'POST /api/newsletter/subscribe', // public by nature; signed links below (P3-05)
  'POST /api/newsletter/confirm',
  'POST /api/newsletter/unsubscribe',
  'GET /api/chatbot/entries', // guided assistant: published questions only, read-only (P3-07)
  // "Apprendre" glossary and mini-guides (P2-08): published only, read-only.
  'GET /api/apprendre',
  'GET /api/apprendre/termes/:slug',
  'GET /api/apprendre/guides/:slug',
  // FINCLUDIA deterministic assistant (P3-19): no AI, published intents only.
  'GET /api/fin-assistant/intents',
  'POST /api/fin-assistant/resolve',
  'GET /api/fin-assistant/flows',
  'GET /api/fin-assistant/flows/:key',
  // Payment (P3-09): the offers are public; the provider calls the webhook (it is
  // authenticated by its signature, not by a session); the simulated provider page
  // exists in development and tests only, never in production.
  'GET /api/payments/offers',
  'POST /api/payments/webhook/:provider',
  'GET /api/payments/fake/checkout/:reference',
  'POST /api/payments/fake/checkout/:reference',
  'GET /api/tools', // tools catalogue: what exists and who may use it (P4-01)
  'GET /api/tools/comparator', // bank comparator in free access: no access rule in the client's files (P4-06)
  'GET /api/tools/comparator/themes/:theme',
  'GET /api/tools/comparator/segments/:segment',
  // "Adéquation à l'usage" (P4-13, écran ET06) : publique comme le reste du
  // comparateur (`access: 'public'` dans constants/tools.js). Elle lit les
  // mêmes conditions bancaires publiques et applique les poids fournis dans le
  // corps ; elle n'écrit rien et ne lit aucune donnée de compte. Elle avait été
  // ajoutée sans être déclarée ici, et l'audit l'a signalée en répondant 400 au
  // lieu de 401 : c'est exactement son rôle.
  'POST /api/tools/comparator/adequation',
  // Référentiel Algérie Poste / CCP (P4-17) : public comme le comparateur
  // bancaire, et pour la même raison — ce sont des données de référence, pas
  // des données de compte. Aucune route n'écrit ni ne lit la base.
  //
  // Ce qui est public ici, c'est le CATALOGUE : quels services existent, par
  // quel canal, à quelles conditions. Les montants n'en sortent pas, parce
  // qu'aucune ligne du classeur n'est publiable faute de pièce officielle
  // datée — c'est la vue publique du service qui les retire, pas cette liste.
  'GET /api/tools/postal',
  'GET /api/tools/postal/services',
  'GET /api/tools/postal/services/:id',
  'GET /api/tools/postal/pinpad',
  'GET /api/tools/postal/controles',
  'POST /api/tools/postal/cout-annuel',
  // FINCLUDIA simulators in free access (P4-10): pure calculators, they read no
  // stored data and keep nothing, and the client's screen C18 says the
  // simulation workshop works without a profile ("mode découverte").
  'GET /api/tools/simulations',
  'GET /api/tools/simulations/:key',
  'POST /api/tools/simulations/:key',
  // IFU, CNAS, CASNOS (2026-12-12): simulators in free access, like the others.
  'GET /api/tools/fiscal-social',
  'POST /api/tools/fiscal-social/:kind(ifu|cnas|casnos)',
  'GET /api/tools/pays', // R45-A: the public page « Pays et risques » (FATF, EU list, agreements)
  'GET /api/signatures/:id([0-9a-f-]{36})', // 2026-12-19: a simple electronic signature checked by its identifier
  // Multi-criteria comparison and job-offer comparator (P4-12): pure compute
  // from the body, no stored data read or written.
  'GET /api/tools/comparaisons',
  'POST /api/tools/comparaisons',
  'POST /api/tools/comparaisons/offres-emploi',
  // ECR-0070 / ECR-0151 (2026-12-07): an investor pack and a shared report opened by their recipient — no
  // account, the link's secret only (an unknown secret answers 404, an expired or revoked one 410).
  'GET /api/investisseurs/dossiers/:secret',
  'GET /api/investisseurs/dossiers/:secret/pieces/:docId',
  'GET /api/rapports-partages/:secret',
  'GET /api/rapports-partages/:secret/csv',
  'GET /api/exports-partages/:token',
]);

const UUID0 = '00000000-0000-4000-8000-000000000000';
const sample = (p) => p.replace(/:number/g, 'FINCLUDIA-AAAA-BBBB-CCCC').replace(/:slug/g, 'x').replace(/:provider/g, 'fake').replace(/:reference/g, 'x').replace(/:(id|courseId)/g, UUID0);

function walk(stack, prefix, out) {
  for (const layer of stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) out.push({ method: method.toUpperCase(), path: (prefix + layer.route.path).replace(/(.)\/$/, '$1') });
    } else if (layer.name === 'router' && layer.handle?.stack) {
      const src = layer.regexp.source;
      const mount = src === '^\\/?(?=\\/|$)' ? '' : src.replace('^\\/', '/').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
      walk(layer.handle.stack, prefix + mount, out);
    }
  }
}

let t;
let routes;
let learner;
let admin;
before(async () => {
  t = await boot();
  await t.reset();
  learner = await t.user();
  admin = await t.admin();
  const { createApp } = await import('../../src/app.js');
  routes = [];
  walk(createApp()._router.stack, '', routes);
});
after(() => t.close());

const hit = (route, user) => {
  const isBodyMethod = !['GET', 'HEAD'].includes(route.method);
  // The walk names an `router.all` route `_ALL`; it is not an HTTP verb, so it is sent as a POST.
  return t.request(route.method === '_ALL' ? 'POST' : route.method, sample(route.path).replace(/^\/api/, ''), { user, json: isBodyMethod ? {} : undefined });
};

describe('route audit', () => {
  test('the walk really finds the application routes', () => {
    assert.ok(routes.length >= 45, `only ${routes.length} routes found`);
    const declared = [...PUBLIC].filter((k) => !routes.some((r) => `${r.method} ${r.path}` === k));
    assert.deepEqual(declared, [], 'the public list mentions routes that do not exist');
  });

  test('every route that is not declared public answers 401 to an anonymous request', async () => {
    const offenders = [];
    for (const route of routes) {
      if (PUBLIC.has(`${route.method} ${route.path}`)) continue;
      const res = await hit(route);
      if (res.status !== 401) offenders.push(`${route.method} ${route.path} -> ${res.status}`);
    }
    assert.deepEqual(offenders, []);
  });

  test('every public route really is reachable without a session (no accidental lock-out)', async () => {
    for (const route of routes.filter((r) => PUBLIC.has(`${r.method} ${r.path}`))) {
      const res = await hit(route);
      assert.ok(![401, 403].includes(res.status), `${route.method} ${route.path} -> ${res.status}`);
    }
  });

  test('every /api/admin route answers 403 to a standard account and works for an administrator', async () => {
    const adminRoutes = routes.filter((r) => r.path.startsWith('/api/admin'));
    assert.ok(adminRoutes.length >= 25, `only ${adminRoutes.length} admin routes found`);
    const offenders = [];
    for (const route of adminRoutes) {
      const asLearner = await hit(route, learner);
      if (asLearner.status !== 403) offenders.push(`${route.method} ${route.path}: learner -> ${asLearner.status}`);
      const asAdmin = await hit(route, admin);
      if ([401, 403].includes(asAdmin.status)) offenders.push(`${route.method} ${route.path}: admin -> ${asAdmin.status}`);
    }
    assert.deepEqual(offenders, []);
  });

  test('the administration prefix is never reachable through another spelling', async () => {
    for (const p of ['/ADMIN/formations', '/admin/../admin/formations/', '//admin/formations', '/admin%2Fformations', '/admin/formations%00']) {
      const res = await t.request('GET', p, { user: learner });
      assert.ok([401, 403, 404].includes(res.status), `${p} -> ${res.status}`);
      assert.doesNotMatch(res.text, /"formations"/, p);
    }
  });
});

describe('roles and levels', () => {
  test('an administrator is NOT automatically premium: the two are independent', async () => {
    const f = await t.formation({ requiredAccessLevel: 'premium', title: 'Réservée' });
    const res = await t.request('POST', `/learn/formations/${f.slug}/enroll`, { user: admin });
    assert.equal(res.status, 403, 'role admin does not grant premium content');
  });

  test('a premium learner is NOT an administrator', async () => {
    const premium = await t.user({ accessLevel: 'premium' });
    assert.equal((await t.request('GET', '/admin/formations', { user: premium })).status, 403);
  });

  test('a role change applies at once, on the SAME session', async () => {
    const u = await t.user();
    assert.equal((await t.request('GET', '/admin/formations', { user: u })).status, 403);
    await t.prisma.user.update({ where: { id: u.id }, data: { role: 'admin' } });
    assert.equal((await t.request('GET', '/admin/formations', { user: u })).status, 200);
    await t.prisma.user.update({ where: { id: u.id }, data: { role: 'user' } });
    assert.equal((await t.request('GET', '/admin/formations', { user: u })).status, 403);
  });

  test('a learner cannot act on another learner\'s data through the learner API', async () => {
    const a = await t.user();
    const b = await t.user();
    const f = await t.formation({ courses: [{ title: 'A' }] });
    await t.request('POST', `/learn/formations/${f.slug}/enroll`, { user: a });
    await t.request('GET', `/learn/formations/${f.slug}/courses/${f.courses[0].id}`, { user: a });
    // b is not enrolled: every write and read on the lesson is refused
    for (const [method, path] of [['GET', `/learn/formations/${f.slug}/courses/${f.courses[0].id}`], ['PUT', `/learn/formations/${f.slug}/courses/${f.courses[0].id}/completion`], ['DELETE', `/learn/formations/${f.slug}/courses/${f.courses[0].id}/completion`], ['POST', `/learn/formations/${f.slug}/certificate`]]) {
      const res = await t.request(method, path, { user: b });
      assert.ok([403, 409].includes(res.status), `${method} ${path} -> ${res.status}`);
    }
    assert.equal(await t.prisma.courseProgress.count({ where: { enrollment: { userId: b.id } } }), 0);
    // the identity is never taken from the request: extra "userId" parameters change nothing
    const res = await t.request('PUT', `/learn/formations/${f.slug}/courses/${f.courses[0].id}/completion?userId=${a.id}`, { user: b, json: { userId: a.id } });
    assert.equal(res.status, 403);
  });
});
