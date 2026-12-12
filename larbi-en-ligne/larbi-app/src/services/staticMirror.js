// 2026-12-12: the site's files (assets, OCR, icons) are copied into the
// domain's public folder, so that the host's web server sends them itself.
//
// Why: on the cPanel host every request that reaches this Node application
// counts as an "entry process", and the plan allows 50 at the same moment. A
// new visitor's first page asks for some 35 files at once; served by Node,
// two or three visitors arriving together went over the limit (faults on
// 2026-12-11 at 11:22, and during the load test of 2026-12-12). A file that
// exists in the public folder is sent by the web server without entering the
// application (checked on fincludia.com with a test file).
//
// Never copied: index.html (pages are built by the application: SEO,
// maintenance mode, 404) and sw.js (the service worker stays served with the
// application's headers). The application keeps serving every file too, so
// nothing breaks if the copy cannot be made.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const COPIED = ['assets', 'ocr', 'favicon.png', 'apple-touch-icon.png', 'og-image.png', 'theme-init.js'];
// An old page still open in a browser may ask for the files of the previous
// build: they are kept two weeks before being removed.
const KEEP_OLD_MS = 14 * 86_400_000;

// The public folder of the domain: STATIC_MIRROR_DIR if set ("off" disables
// it), otherwise ~/public_html, but only when its .htaccess sends the site to
// THIS application — never a folder that belongs to something else.
export function mirrorTarget(appRoot, env = process.env, home = homedir()) {
  if (env.STATIC_MIRROR_DIR === 'off') return null;
  if (env.STATIC_MIRROR_DIR) return path.resolve(env.STATIC_MIRROR_DIR);
  const candidate = path.join(home, 'public_html');
  const htaccess = path.join(candidate, '.htaccess');
  if (!existsSync(htaccess)) return null;
  const match = readFileSync(htaccess, 'utf8').match(/^\s*PassengerAppRoot\s+"?([^"\r\n]+?)"?\s*$/m);
  if (!match || path.resolve(match[1]) !== path.resolve(appRoot)) return null;
  return candidate;
}

function copyTree(from, to, stats, seen) {
  if (statSync(from).isDirectory()) {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) copyTree(path.join(from, name), path.join(to, name), stats, seen);
    return;
  }
  seen.add(to);
  const source = statSync(from);
  const target = existsSync(to) ? statSync(to) : null;
  // Same size and not older: already there (the built files carry their content hash in their name).
  if (target && target.size === source.size && target.mtimeMs >= source.mtimeMs) return;
  copyFileSync(from, to);
  stats.copied += 1;
}

function pruneTree(dir, seen, stats, now) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    const info = statSync(file);
    if (info.isDirectory()) pruneTree(file, seen, stats, now);
    else if (!seen.has(file) && now - info.mtimeMs > KEEP_OLD_MS) {
      rmSync(file, { force: true });
      stats.removed += 1;
    }
  }
}

export function mirrorStaticFiles(clientDir, target, now = Date.now()) {
  const stats = { copied: 0, removed: 0 };
  const seen = new Set();
  for (const name of COPIED) {
    const from = path.join(clientDir, name);
    if (existsSync(from)) copyTree(from, path.join(target, name), stats, seen);
  }
  for (const dir of ['assets', 'ocr']) pruneTree(path.join(target, dir), seen, stats, now);
  return stats;
}
