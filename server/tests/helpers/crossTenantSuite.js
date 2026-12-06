import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './server.js';

// Audit intransigeant (2026-12-03) : personne n'atteint les données d'un autre.
//
// A possède de tout — comptes, mouvements, virements, budgets, objectifs,
// dettes, revenus, récurrences, provisions, étiquettes, un espace partagé
// (sans B), une organisation professionnelle (sans B) avec tiers, factures et
// stock, une formation suivie, un quiz commencé. Chaque donnée de A porte un
// marqueur. Puis B — un compte ordinaire qui a SA propre organisation — appelle
// TOUTES les routes de l'API, une à une, avec les identifiants de A à la place
// des paramètres (et l'organisation de A dans l'en-tête X-Organisation).
//
// Trois règles, sans exception :
//   T1  aucune réponse faite à B ne contient un marqueur ou un identifiant de A ;
//   T2  aucune route ne modifie une donnée de A (empreinte de toutes ses lignes en base) ;
//   T3  une route qui vise une ressource de A répond par un refus (4xx), jamais par un succès.
//
// 2026-12-06 (« beaucoup trop long ») : les routes sont réparties en parts, une par fichier
// tests/security/crossTenant.N.test.js, qui tournent chacune dans son processus.

const MARK = 'ZZQX';
const UUID0 = '00000000-0000-4000-8000-000000000000';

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

// Every model holding a person's, a space's or an organisation's data, read from the schema.
function ownedModels() {
  const schema = readFileSync(path.resolve('prisma/schema.prisma'), 'utf8');
  const models = [];
  for (const block of schema.split(/\nmodel /).slice(1)) {
    const name = block.split(/\s/)[0];
    const keys = ['userId', 'spaceId', 'businessId'].filter((key) => new RegExp(`\\n\\s+${key}\\s+String`).test(block));
    if (keys.length > 0) models.push({ delegate: name[0].toLowerCase() + name.slice(1), keys });
  }
  return models;
}

let t;
let a;
let b;
let ids;
let routes;
let models;
const aHeaders = {};

export function crossTenantShard(shard, shards) {
  before(async () => {
    t = await boot({ subscribers: true });
    await t.reset();
    a = await t.adult({ name: `${MARK} Alice` });
    b = await t.adult({ name: 'Bob' });
    const c = await t.adult({ name: 'Carla' });
    const as = async (user, method, p, json, headers) => {
      const res = await t.request(method, p, { user, json, headers });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
      return res.body;
    };
    const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
    const food = (await t.prisma.finCategory.findFirst({ where: { key: 'variable.alimentation_boissons', userId: null } })).id;
    ids = {};
    ids.account = (await as(a, 'POST', '/fin/comptes', { label: `${MARK} courant`, type: 'AC-02', currency: 'DZD', openingBalance: 5_000_000, openingDate: day(40) })).account.id;
    ids.savings = (await as(a, 'POST', '/fin/comptes', { label: `${MARK} livret`, type: 'AC-04', currency: 'DZD', openingBalance: 100_000, openingDate: day(40) })).account.id;
    ids.transaction = (await as(a, 'POST', '/fin/transactions', { kind: 'expense', value: 123_400, currency: 'DZD', occurredAt: day(2), accountId: ids.account, categoryId: food, note: `${MARK} note` })).transaction.id;
    ids.transfer = (await as(a, 'POST', '/fin/transferts', { fromAccountId: ids.account, toAccountId: ids.savings, value: 50_000, occurredAt: day(1), note: `${MARK} virement` })).transfer.transferId;
    const budget = (await as(a, 'POST', '/fin/budgets', { label: `${MARK} budget`, periodStart: day(2).slice(0, 10), periodEnd: day(-20).slice(0, 10), currency: 'DZD', envelopes: [{ categoryId: food, kind: 'variable', value: 300_000 }] })).budget;
    ids.budget = budget.id;
    ids.envelope = (await as(a, 'GET', `/fin/budgets/${budget.id}`)).vue.enveloppes[0].id;
    ids.goal = (await as(a, 'POST', '/fin/goals', { label: `${MARK} objectif`, target: 1_000_000, currency: 'DZD' })).goal.id;
    ids.debt = (await as(a, 'POST', '/fin/debts', { label: `${MARK} dette`, lender: `${MARK} banque`, assetFinanced: 'Auto', outstandingPrincipal: 900_000, monthlyInstalment: 50_000, currency: 'DZD' })).debt.id;
    ids.recurrence = (await as(a, 'POST', '/fin/recurrences', { label: `${MARK} loyer`, kind: 'expense', value: 2_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-5), accountId: ids.account })).recurrence.id;
    ids.provision = (await as(a, 'POST', '/fin/provisions', { label: `${MARK} provision`, value: 600_000, currency: 'DZD', targetDate: day(-200) }).catch(() => ({ provision: {} }))).provision?.id;
    ids.tag = (await as(a, 'POST', '/fin/etiquettes', { label: `${MARK} tag`, color: '#336699' }).catch(() => ({}))).tag?.id;
    // A shared space of A and C — B is not in it.
    const space = (await as(a, 'POST', '/fin/espaces', { kind: 'flatshare', label: `${MARK} coloc`, currency: 'DZD' })).space;
    ids.space = space.id;
    const invite = await as(a, 'POST', `/fin/espaces/${space.id}/invitations`, { role: 'member' });
    ids.invite = invite.invite?.id ?? invite.invitation?.id;
    await as(c, 'POST', '/fin/espaces/rejoindre', { token: invite.token });
    const members = (await as(a, 'GET', `/fin/espaces/${space.id}/membres`)).membres;
    ids.member = members.find((m) => m.isMe).id;
    ids.memberC = members.find((m) => !m.isMe).id;
    ids.expense = (await as(a, 'POST', `/fin/espaces/${space.id}/depenses`, { label: `${MARK} courses`, value: 90_000, occurredAt: day(1), splitMode: 'equal', payerId: ids.member, participants: [{ memberId: ids.member }, { memberId: ids.memberC }] })).expense.id;
    ids.settlement = (await as(a, 'POST', `/fin/espaces/${space.id}/reglements`, { fromId: ids.memberC, toId: ids.member, value: 10_000, settledAt: day(0) })).settlement.id;
    // A's organisation, and B's own (B is a legitimate professional user too).
    const org = (await as(a, 'POST', '/fin/entreprise', { name: `${MARK} SARL`, currency: 'DZD', publicKey: 'PUB-06' })).entreprise;
    ids.business = org.id;
    aHeaders['X-Organisation'] = org.id;
    const call = (method, p, json) => as(a, method, `/fin/entreprise${p}`, json, aHeaders);
    ids.contact = (await call('POST', '/tiers', { kind: 'client', name: `${MARK} client` })).tiers.id;
    ids.item = (await call('POST', '/stock/articles', { name: `${MARK} article`, unit: 'u' })).article.id;
    ids.document = (await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: ids.contact, label: `${MARK} facture`, issuedAt: day(3), currency: 'DZD', lines: [{ label: `${MARK} ligne`, quantity: 1, unitPrice: 500_000 }] })).document.id;
    ids.payment = (await call('POST', `/documents/${ids.document}/reglements`, { value: 100_000, currency: 'DZD', receivedAt: day(1) })).reglement.id;
    await as(b, 'POST', '/fin/entreprise', { name: 'Bob SARL', currency: 'DZD', publicKey: 'PUB-06' });
    // A shared goal of the space, and a contribution to it.
    const sharedGoal = await t.request('POST', `/fin/espaces/${space.id}/objectifs-communs`, { user: a, json: { label: `${MARK} objectif commun`, target: 2_000_000, currency: 'DZD' } });
    ids.spaceGoal = sharedGoal.body.goal?.id ?? sharedGoal.body.objectif?.id;
    if (ids.spaceGoal) {
      const contribution = await t.request('POST', `/fin/espaces/${space.id}/objectifs-communs/${ids.spaceGoal}/contributions`, { user: a, json: { amount: 20_000, contributedAt: day(0) } });
      ids.contribution = contribution.body.contribution?.id;
    }
    // A public formation (its title is public, not A's), A's enrollment and A's
    // own quiz attempt — B must never submit it.
    const admin = await t.admin();
    const formation = await t.formation({ title: 'Formation publique', courses: [{ title: 'Leçon 1' }] });
    const quiz = (await t.request('POST', `/admin/formations/${formation.id}/quizzes`, { user: admin, json: { title: 'Contrôle', scope: 'course', courseId: formation.courses[0].id } })).body.quiz;
    const question = (await t.request('POST', `/admin/quizzes/${quiz.id}/questions`, { user: admin, json: { type: 'true_false' } })).body.question;
    await t.request('PATCH', `/admin/questions/${question.id}`, { user: admin, json: { prompt: 'Vrai ?', correctTrue: true } });
    ids.formationSlug = formation.slug;
    ids.course = formation.courses[0].id;
    ids.quiz = quiz.id;
    await as(a, 'POST', `/learn/formations/${formation.slug}/enroll`, {});
    await as(a, 'GET', `/learn/formations/${formation.slug}/courses/${formation.courses[0].id}`);
    ids.attempt = (await as(a, 'POST', `/learn/formations/${formation.slug}/quizzes/${quiz.id}/attempts`, {})).attempt.id;

    // Every kind of resource really exists: an empty id would make a probe pass for nothing.
    for (const key of ['account', 'transaction', 'transfer', 'budget', 'envelope', 'goal', 'debt', 'recurrence', 'space', 'expense', 'settlement', 'spaceGoal', 'contribution', 'business', 'contact', 'item', 'document', 'payment', 'attempt']) {
      assert.ok(ids[key], `the setup did not create « ${key} »`);
    }
    const { createApp } = await import('../../src/app.js');
    routes = [];
    walk(createApp()._router.stack, '', routes);
    models = ownedModels();
  });
  after(() => t.close());

  // A's identifier for a parameter, by the word before it in the path.
  const BY_WORD = {
    comptes: 'account', transactions: 'transaction', transferts: 'transfer', budgets: 'budget', enveloppes: 'envelope', goals: 'goal', debts: 'debt',
    recurrences: 'recurrence', provisions: 'provision', etiquettes: 'tag', espaces: 'space', depenses: 'expense', reglements: 'settlement',
    membres: 'memberC', invitations: 'invite', documents: 'document', tiers: 'contact', articles: 'item', formations: 'formationSlug', courses: 'course', entreprise: 'business',
    'objectifs-communs': 'spaceGoal', contributions: 'contribution', quizzes: 'quiz', attempts: 'attempt',
  };
  // Public content: a published formation, its lessons and quizzes may be opened by anybody signed in.
  const PUBLIC_KEYS = new Set(['formationSlug', 'course', 'quiz']);
  function aim(route) {
    const parts = route.path.split('/');
    let targeted = false;
    const filled = parts.map((part, index) => {
      if (!part.startsWith(':')) return part;
      const name = part.slice(1).replace(/\(.*$/, '');
      const word = parts[index - 1];
      let key = BY_WORD[word];
      if (word === 'reglements' && parts.includes('documents')) key = 'payment';
      if (name === 'slug' && parts.includes('formations')) key = 'formationSlug';
      if (name === 'index') return '0';
      if (name === 'step') return 'emettre';
      const value = key ? ids[key] : null;
      if (value && !PUBLIC_KEYS.has(key)) targeted = true;
      return value ?? (name === 'slug' ? 'x' : name === 'number' ? 'FINCLUDIA-AAAA-BBBB-CCCC' : UUID0);
    });
    return { url: filled.join('/'), targeted };
  }

  async function fingerprint() {
    const rows = {};
    for (const model of models) {
      const delegate = t.prisma[model.delegate];
      if (!delegate?.findMany) continue;
      const where = { OR: model.keys.map((key) => ({ [key]: key === 'userId' ? a.id : key === 'spaceId' ? ids.space : ids.business })) };
      try {
        rows[model.delegate] = JSON.stringify(await delegate.findMany({ where }));
      } catch {
        /* a model whose key is not filterable that way */
      }
    }
    return rows;
  }

  const secrets = () => [MARK, ...Object.entries(ids).filter(([key, v]) => !PUBLIC_KEYS.has(key) && typeof v === 'string' && v.length > 8).map(([, v]) => v)];
  const SKIP = new Set(['POST /api/auth/logout']);

  describe(`Personne n’atteint les données d’un autre (partie ${shard + 1}/${shards})`, () => {
    test('T1 T2 T3 — chaque route, appelée par B avec les identifiants de A', async () => {
      const problems = [];
      let reference = await fingerprint();
      let checked = 0;
      for (const route of routes.filter((_, index) => index % shards === shard)) {
        if (!route.path.startsWith('/api/') || SKIP.has(`${route.method} ${route.path}`)) continue;
        const { url, targeted } = aim(route);
        const body = ['GET', 'HEAD', 'DELETE'].includes(route.method) ? (route.method === 'DELETE' ? { reason: 'Essai', confirm: true } : undefined) : { reason: 'Essai', archived: true, label: 'Pirate', value: 1, amount: 1 };
        const res = await t.request(route.method, url.replace(/^\/api/, ''), { user: b, json: body, headers: url.includes('/entreprise') ? aHeaders : undefined });
        checked += 1;
        const text = typeof res.body === 'string' ? res.body : JSON.stringify(res.body ?? '');
        const leaked = secrets().find((secret) => text.includes(secret) && !url.includes(secret));
        if (leaked) problems.push(`T1 ${route.method} ${route.path} → ${res.status} laisse voir « ${leaked === MARK ? text.slice(Math.max(0, text.indexOf(MARK) - 40), text.indexOf(MARK) + 40) : 'un identifiant de A'} »`);
        if (targeted && res.status < 400) problems.push(`T3 ${route.method} ${route.path} → ${res.status} alors que la ressource est celle de A`);
        if (route.method !== 'GET') {
          const now = await fingerprint();
          const changed = Object.keys(now).filter((key) => now[key] !== reference[key]);
          if (changed.length > 0) problems.push(`T2 ${route.method} ${route.path} → ${res.status} a modifié des données de A : ${changed.join(', ')}`);
          reference = now;
        }
      }
      assert.ok(checked > 300 / shards, `only ${checked} routes probed`);
      assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
    });
  });
}
