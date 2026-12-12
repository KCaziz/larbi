// 2026-12-12: the site's files are copied into the domain's public folder, so
// the host's web server sends them without entering the Node application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mirrorStaticFiles, mirrorTarget } from '../../src/services/staticMirror.js';

function sandbox() {
  const root = mkdtempSync(path.join(tmpdir(), 'mirror-'));
  const app = path.join(root, 'larbi-app');
  const site = path.join(app, 'public_site');
  mkdirSync(path.join(site, 'assets'), { recursive: true });
  mkdirSync(path.join(site, 'ocr'), { recursive: true });
  writeFileSync(path.join(site, 'index.html'), '<html>');
  writeFileSync(path.join(site, 'sw.js'), 'sw');
  writeFileSync(path.join(site, 'favicon.png'), 'png');
  writeFileSync(path.join(site, 'assets', 'index-AAA.js'), 'new build');
  writeFileSync(path.join(site, 'ocr', 'worker.min.js'), 'ocr');
  return { root, app, site, home: root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('the public folder is used only when its .htaccess sends the site to this application', () => {
  const s = sandbox();
  try {
    assert.equal(mirrorTarget(s.app, {}, s.home), null, 'no public_html');
    mkdirSync(path.join(s.home, 'public_html'));
    writeFileSync(path.join(s.home, 'public_html', '.htaccess'), 'PassengerAppRoot "/somewhere/else"\n');
    assert.equal(mirrorTarget(s.app, {}, s.home), null, 'another application');
    writeFileSync(path.join(s.home, 'public_html', '.htaccess'), `# cPanel\nPassengerAppRoot "${s.app}"\nPassengerBaseURI "/"\n`);
    assert.equal(mirrorTarget(s.app, {}, s.home), path.join(s.home, 'public_html'));
    assert.equal(mirrorTarget(s.app, { STATIC_MIRROR_DIR: 'off' }, s.home), null, 'can be turned off');
    assert.equal(mirrorTarget(s.app, { STATIC_MIRROR_DIR: path.join(s.root, 'x') }, s.home), path.join(s.root, 'x'));
  } finally {
    s.cleanup();
  }
});

test('the built files are copied, never index.html nor sw.js; old files go after two weeks', () => {
  const s = sandbox();
  const target = path.join(s.root, 'public_html');
  try {
    mkdirSync(path.join(target, 'assets'), { recursive: true });
    const old = path.join(target, 'assets', 'index-OLD.js');
    const recent = path.join(target, 'assets', 'index-RECENT.js');
    writeFileSync(old, 'old build');
    writeFileSync(recent, 'previous build');
    const now = Date.now();
    utimesSync(old, new Date(now - 20 * 86_400_000), new Date(now - 20 * 86_400_000));
    writeFileSync(path.join(target, '.htaccess'), 'keep me');

    assert.deepEqual(mirrorStaticFiles(s.site, target, now), { copied: 3, removed: 1 });
    assert.equal(readFileSync(path.join(target, 'assets', 'index-AAA.js'), 'utf8'), 'new build');
    assert.ok(existsSync(path.join(target, 'ocr', 'worker.min.js')) && existsSync(path.join(target, 'favicon.png')));
    assert.ok(!existsSync(path.join(target, 'index.html')), 'the pages stay built by the application');
    assert.ok(!existsSync(path.join(target, 'sw.js')));
    assert.ok(!existsSync(old), 'a file of an old build is removed');
    assert.ok(existsSync(recent), 'the previous build stays for pages still open');
    assert.equal(readFileSync(path.join(target, '.htaccess'), 'utf8'), 'keep me', 'nothing else is touched');

    assert.deepEqual(mirrorStaticFiles(s.site, target, now), { copied: 0, removed: 0 }, 'a restart copies nothing again');
  } finally {
    s.cleanup();
  }
});
