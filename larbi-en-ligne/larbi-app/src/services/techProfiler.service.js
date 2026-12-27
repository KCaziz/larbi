import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

// 2026-12-27 (/admin/incidents, « flame graph à la demande »): the processor profile of this copy of the server for 10, 30
// or 60 seconds, taken with the profiler built into Node.js (node:inspector), so it works on a shared host — nothing to
// install, nothing outside the application. One measure at a time; the last KEEP are kept in storage/profils (the raw
// .cpuprofile, readable by Chrome or speedscope, and a small summary). The page draws the flame graph from the reduced
// tree: each function with its own time and its total time (its own plus the functions it called).

export const KEEP = 10;
export const SAMPLING_US = 1000;
const MIN_SHARE = 0.002; // a function under 0.2 % of the measure is folded into « petites fonctions »
const MAX_DEPTH = 120;
const ID = /^\d{13}$/;
const SERVER_ROOT = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')).href;
const SYSTEM = new Set(['(root)', '(program)', '(idle)', '(garbage collector)']);

let running = null;

const dir = () => path.join(env.storageDir, 'profils');
const checkId = (id) => {
  if (!ID.test(String(id))) throw new HttpError(404, 'Mesure introuvable.', { reason: 'profileNotFound' });
  return String(id);
};

/** Where a function lives: its file inside the server (« src/services/x.js »), a library, Node itself or the system. */
export function kindOf(name, url) {
  if (SYSTEM.has(name)) return 'system';
  if (!url || url.startsWith('node:')) return 'node';
  if (url.includes('/node_modules/')) return 'library';
  return 'app';
}

export function shortUrl(url) {
  if (!url) return '';
  if (url.startsWith(SERVER_ROOT)) return url.slice(SERVER_ROOT.length + 1);
  const i = url.lastIndexOf('/node_modules/');
  return i >= 0 ? url.slice(i + 1) : url;
}

/**
 * The profile as a tree for the flame graph. Times in ms, from the samples each node received. Children are merged when
 * they are the same function at the same place, sorted by total time; the small ones are folded together.
 */
export function flameTree(profile) {
  const nodes = new Map((profile?.nodes ?? []).map((n) => [n.id, n]));
  const samples = profile?.samples?.length || 0;
  const spanMs = Number.isFinite(profile?.endTime) && Number.isFinite(profile?.startTime) ? (profile.endTime - profile.startTime) / 1000 : 0;
  const perSample = samples ? spanMs / samples : SAMPLING_US / 1000;
  const root = nodes.get(profile?.nodes?.[0]?.id);
  if (!root) return { arbre: null, fonctions: [], dureeMs: 0, echantillons: 0, attenteMs: 0 };

  const flat = new Map(); // name|url|line → own time, for « les fonctions les plus coûteuses »
  const build = (node, depth) => {
    const cf = node.callFrame ?? {};
    const name = cf.functionName || (cf.url ? '(anonyme)' : '(root)');
    const url = cf.url ?? '';
    const line = Number.isInteger(cf.lineNumber) && cf.lineNumber >= 0 ? cf.lineNumber + 1 : null;
    const self = (node.hitCount || 0) * perSample;
    const out = { n: name, u: shortUrl(url), l: line, k: kindOf(name, url), s: self, t: self, c: [] };
    if (self > 0 && name !== '(root)') {
      const key = `${name}|${out.u}|${line ?? ''}`;
      const f = flat.get(key) ?? { n: name, u: out.u, l: line, k: out.k, s: 0 };
      f.s += self;
      flat.set(key, f);
    }
    const merged = new Map();
    for (const id of node.children ?? []) {
      const child = nodes.get(id);
      if (!child) continue;
      const built = depth < MAX_DEPTH ? build(child, depth + 1) : null;
      if (!built) continue;
      const key = `${built.n}|${built.u}|${built.l ?? ''}`;
      const same = merged.get(key);
      if (same) mergeInto(same, built);
      else merged.set(key, built);
    }
    out.c = [...merged.values()];
    out.t = self + out.c.reduce((sum, c) => sum + c.t, 0);
    return out;
  };
  const tree = build(root, 0);
  const limit = tree.t * MIN_SHARE;
  const prune = (node) => {
    const kept = [];
    let folded = 0;
    for (const c of node.c.sort((a, b) => b.t - a.t)) {
      if (c.t >= limit) kept.push(prune(c));
      else folded += c.t;
    }
    if (folded > 0) kept.push({ n: '(petites fonctions)', u: '', l: null, k: 'folded', s: folded, t: folded, c: [] });
    node.c = kept;
    node.s = round(node.s);
    node.t = round(node.t);
    return node;
  };
  prune(tree);
  const idle = tree.c.filter((c) => c.n === '(idle)').reduce((sum, c) => sum + c.t, 0);
  return {
    arbre: tree,
    dureeMs: round(spanMs),
    echantillons: samples,
    attenteMs: round(idle),
    fonctions: [...flat.values()]
      .filter((f) => f.n !== '(idle)')
      .sort((a, b) => b.s - a.s)
      .slice(0, 25)
      .map((f) => ({ ...f, s: round(f.s) })),
  };
}

function mergeInto(target, source) {
  target.s += source.s;
  target.t += source.t;
  for (const c of source.c) {
    const same = target.c.find((x) => x.n === c.n && x.u === c.u && x.l === c.l);
    if (same) mergeInto(same, c);
    else target.c.push(c);
  }
}

const round = (v) => Math.round(v * 10) / 10;

async function readMeta(id) {
  try {
    return JSON.parse(await fs.readFile(path.join(dir(), `${id}.json`), 'utf8'));
  } catch {
    return null;
  }
}

export async function listProfiles() {
  let files = [];
  try {
    files = await fs.readdir(dir());
  } catch {
    files = [];
  }
  const ids = files.filter((f) => /^\d{13}\.json$/.test(f)).map((f) => f.slice(0, 13)).sort().reverse();
  const metas = (await Promise.all(ids.map(readMeta))).filter(Boolean);
  return { enCours: running ? { ...running } : null, mesures: metas, garde: KEEP, processus: process.pid };
}

/** Starts a measure; it ends by itself after `seconds`. The route allows 10, 30 or 60. */
export async function startProfile(seconds, userId = null) {
  if (running) throw new HttpError(409, 'Une mesure est déjà en cours.', { reason: 'profileRunning' });
  let session;
  try {
    const { Session } = await import('node:inspector/promises');
    session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.setSamplingInterval', { interval: SAMPLING_US });
    await session.post('Profiler.start');
  } catch {
    try {
      session?.disconnect();
    } catch {
      // nothing to close
    }
    throw new HttpError(503, 'Le profileur de Node.js n’est pas disponible sur ce serveur.', { reason: 'profilerUnavailable' });
  }
  const id = String(Date.now());
  const startedAt = new Date();
  running = { id, debut: startedAt, secondes: seconds, finPrevue: new Date(startedAt.getTime() + seconds * 1000) };
  const done = new Promise((resolve) => {
    setTimeout(async () => {
      const meta = { id, debut: startedAt, secondes: seconds, processus: process.pid, par: userId };
      try {
        const { profile } = await session.post('Profiler.stop');
        const summary = flameTree(profile);
        await fs.mkdir(dir(), { recursive: true });
        await fs.writeFile(path.join(dir(), `${id}.cpuprofile`), JSON.stringify(profile));
        Object.assign(meta, { dureeMs: summary.dureeMs, echantillons: summary.echantillons, attenteMs: summary.attenteMs, tailleKo: Math.round(Buffer.byteLength(JSON.stringify(profile)) / 1024) });
        await fs.writeFile(path.join(dir(), `${id}.json`), JSON.stringify(meta));
        await fs.writeFile(path.join(dir(), `${id}.tree.json`), JSON.stringify(summary));
        await prune();
      } catch {
        // A measure that could not be written is simply absent from the list.
      } finally {
        try {
          session.disconnect();
        } catch {
          // already closed
        }
        running = null;
        resolve(meta);
      }
    }, seconds * 1000);
  });
  return { ...running, done };
}

async function prune() {
  const files = await fs.readdir(dir());
  const ids = [...new Set(files.filter((f) => /^\d{13}\./.test(f)).map((f) => f.slice(0, 13)))].sort().reverse();
  for (const old of ids.slice(KEEP)) await removeFiles(old);
}

async function removeFiles(id) {
  for (const ext of ['.json', '.tree.json', '.cpuprofile']) await fs.rm(path.join(dir(), `${id}${ext}`), { force: true });
}

export async function getProfile(id) {
  const key = checkId(id);
  const meta = await readMeta(key);
  if (!meta) throw new HttpError(404, 'Mesure introuvable.', { reason: 'profileNotFound' });
  const summary = JSON.parse(await fs.readFile(path.join(dir(), `${key}.tree.json`), 'utf8'));
  return { mesure: meta, ...summary };
}

export async function profileFile(id) {
  const key = checkId(id);
  const file = path.join(dir(), `${key}.cpuprofile`);
  try {
    await fs.access(file);
  } catch {
    throw new HttpError(404, 'Mesure introuvable.', { reason: 'profileNotFound' });
  }
  return { file, name: `fincludia-serveur-${key}.cpuprofile` };
}

export async function deleteProfile(id) {
  const key = checkId(id);
  if (!(await readMeta(key))) throw new HttpError(404, 'Mesure introuvable.', { reason: 'profileNotFound' });
  await removeFiles(key);
}
