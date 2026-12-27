import '../helpers/setup-env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_KEYS, normalizeQuery, onQuery, resetQueryStats, slowQueries } from '../../src/services/techQueries.service.js';
import { requestContext } from '../../src/services/techRequestContext.js';
import { flameTree, kindOf, shortUrl } from '../../src/services/techProfiler.service.js';
import { requestEnded, requestStarted, serverState } from '../../src/services/techServerState.service.js';

// 2026-12-27 (/admin/incidents): the database time of an answer, the slowest queries, the live state of the server and
// the processor measure drawn as a flame graph.

test('a query text keeps its « ? » and folds lists of any length; spaces become one', () => {
  assert.equal(normalizeQuery('SELECT  a\n FROM t WHERE id IN (?, ?, ?)'), 'SELECT a FROM t WHERE id IN (?…)');
  assert.equal(normalizeQuery('SELECT a FROM t WHERE id IN (?,?)'), normalizeQuery('SELECT a FROM t WHERE id IN (?, ?, ?, ?, ?)'));
  assert.equal(normalizeQuery('INSERT INTO t (a,b) VALUES (?,?),(?,?),(?,?)'), 'INSERT INTO t (a,b) VALUES (?…), …');
  assert.equal(normalizeQuery('x'.repeat(900)).length, 400);
});

test('each query is added to the answer it belongs to and to the statistics of its text; nothing outside an answer is lost', () => {
  resetQueryStats();
  const store = { dbQueries: 0, dbMs: 0 };
  requestContext.run(store, () => {
    onQuery({ query: 'SELECT 1 FROM a WHERE id = ?', duration: 12.5 });
    onQuery({ query: 'SELECT 1 FROM a WHERE id = ?', duration: 7.5 });
  });
  onQuery({ query: 'SELECT 2 FROM b', duration: 100 }); // outside an answer (a job): counted in the statistics only
  onQuery({ query: 'SELECT 3', duration: Number.NaN }); // a broken event is ignored
  assert.deepEqual(store, { dbQueries: 2, dbMs: 20 });
  const board = slowQueries();
  assert.equal(board.suivies, 2);
  assert.equal(board.appels, 3);
  assert.equal(board.requetes[0].texte, 'SELECT 2 FROM b');
  const a = board.requetes.find((r) => r.texte.startsWith('SELECT 1'));
  assert.deepEqual([a.appels, a.totalMs, a.moyenneMs, a.maxMs], [2, 20, 10, 12.5]);
  assert.equal(slowQueries({ sort: 'appels' }).requetes[0].texte, a.texte);
  assert.equal(slowQueries({ sort: 'nimporte' }).tri, 'total');
  resetQueryStats();
  assert.equal(slowQueries().suivies, 0);
});

test('the statistics never hold more than MAX_KEYS different queries', () => {
  resetQueryStats();
  for (let i = 0; i < MAX_KEYS + 20; i += 1) onQuery({ query: `SELECT ${i}`, duration: 1 });
  const board = slowQueries();
  assert.equal(board.suivies, MAX_KEYS);
  assert.equal(board.plein, true);
  resetQueryStats();
});

test('the live state gives memory, processor, delay, uptime and the answers in progress', () => {
  requestStarted();
  const state = serverState();
  requestEnded();
  assert.ok(state.memoire.totalMo > 0 && state.memoire.tasUtiliseMo > 0);
  assert.ok(state.dureeS >= 0 && state.node.startsWith('v'));
  assert.ok(state.demandesEnCours >= 1);
  assert.equal(typeof state.retardMs.p99, 'number');
  assert.ok(state.processeurPct === null || state.processeurPct >= 0);
  requestEnded(); // never below zero
  assert.ok(serverState().demandesEnCours >= 0);
});

test('a function is placed: the server code, a library, Node itself or the system', () => {
  const root = 'file:///c:/x/server/src/services/a.js';
  assert.equal(kindOf('(idle)', ''), 'system');
  assert.equal(kindOf('readFile', 'node:fs'), 'node');
  assert.equal(kindOf('handle', 'file:///srv/app/node_modules/express/lib/router.js'), 'library');
  assert.equal(kindOf('budget', root), 'app');
  assert.equal(shortUrl('file:///srv/app/node_modules/express/lib/router.js'), 'node_modules/express/lib/router.js');
});

test('the flame tree: own and total times from the samples, same functions merged, small ones folded, idle apart', () => {
  const frame = (functionName, url = 'file:///srv/app/src/x.js', lineNumber = 0) => ({ functionName, url, lineNumber, columnNumber: 0 });
  const profile = {
    startTime: 0,
    endTime: 1_000_000, // 1 s
    samples: new Array(1000).fill(0),
    nodes: [
      { id: 1, callFrame: frame('(root)', ''), hitCount: 0, children: [2, 3, 6] },
      { id: 2, callFrame: frame('(idle)', ''), hitCount: 400, children: [] },
      { id: 3, callFrame: frame('route'), hitCount: 10, children: [4, 5, 7] },
      { id: 4, callFrame: frame('compute', 'file:///srv/app/src/x.js', 9), hitCount: 300, children: [] },
      { id: 5, callFrame: frame('compute', 'file:///srv/app/src/x.js', 9), hitCount: 100, children: [] }, // same function: merged
      { id: 6, callFrame: frame('(garbage collector)', ''), hitCount: 189, children: [] },
      { id: 7, callFrame: frame('tiny'), hitCount: 1, children: [] }, // 1 ms of 1000: under 0.2 %, folded
    ],
  };
  const out = flameTree(profile);
  assert.equal(out.dureeMs, 1000);
  assert.equal(out.echantillons, 1000);
  assert.equal(out.attenteMs, 400);
  assert.equal(out.arbre.t, 1000);
  const route = out.arbre.c.find((c) => c.n === 'route');
  assert.equal(route.t, 411);
  assert.equal(route.s, 10);
  const compute = route.c.find((c) => c.n === 'compute');
  assert.equal(compute.t, 400);
  assert.equal(compute.l, 10, 'lines are shown from 1');
  assert.equal(route.c.at(-1).n, '(petites fonctions)');
  assert.equal(route.c.at(-1).t, 1);
  assert.deepEqual(out.arbre.c.map((c) => c.n), ['route', '(idle)', '(garbage collector)'], 'sorted by total time');
  assert.equal(out.fonctions[0].n, 'compute');
  assert.ok(!out.fonctions.some((f) => f.n === '(idle)'), 'waiting is not a cost');
  assert.equal(flameTree({}).arbre, null);
});
