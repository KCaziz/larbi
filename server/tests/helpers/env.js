import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Test environment. Tests NEVER touch the development database or storage:
// they use a dedicated database (larbi_test, created by tests/setup.js) and a
// throw-away storage folder. This module must be imported (and applyTestEnv
// called) BEFORE any application module, because src/config/env.js reads the
// environment when it is first loaded.

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TEST_DB_NAME = 'larbi_test';

function developmentDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envFile = path.join(SERVER_DIR, '.env');
  if (existsSync(envFile)) {
    const match = readFileSync(envFile, 'utf8').match(/^DATABASE_URL=(.*)$/m);
    if (match) return match[1].trim().replace(/^["']|["']$/g, '');
  }
  throw new Error('Set TEST_DATABASE_URL, or DATABASE_URL in server/.env (the test database is derived from it).');
}

// 2026-12-02: the test files run in parallel (`--test-concurrency`), each in
// its own process with its OWN database: a test empties the tables it works
// on, two files on one database would wipe each other's data. Slot 0 is
// « larbi_test », slot k « larbi_wk_test ». tests/setup.js prepares them all.
export const TEST_DB_SLOTS = Math.max(1, Number(process.env.TEST_DB_SLOTS) || 12);
export const slotDatabaseName = (slot) => (slot === 0 ? TEST_DB_NAME : `larbi_w${slot}_test`);

// A process takes a free slot with a lock file (created exclusively, holding
// its pid) and gives it back when it exits. A lock whose process is gone is
// stale and taken over.
const SLOT_DIR = path.join(tmpdir(), 'fincludia-test-slots');
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
};
let mySlot = null;
function acquireSlot() {
  if (mySlot !== null) return mySlot;
  if (process.env.TEST_DB_SLOT !== undefined) return (mySlot = Number(process.env.TEST_DB_SLOT));
  mkdirSync(SLOT_DIR, { recursive: true });
  const deadline = Date.now() + 10 * 60_000;
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    for (let slot = 0; slot < TEST_DB_SLOTS; slot += 1) {
      const file = path.join(SLOT_DIR, `${slot}.lock`);
      try {
        writeFileSync(file, String(process.pid), { flag: 'wx' });
      } catch {
        const owner = Number(readFileSync(file, 'utf8')) || 0;
        if (owner && owner !== process.pid && alive(owner)) continue;
        try {
          unlinkSync(file);
          writeFileSync(file, String(process.pid), { flag: 'wx' });
        } catch {
          continue;
        }
      }
      mySlot = slot;
      process.env.TEST_DB_SLOT = String(slot);
      process.on('exit', () => {
        try {
          if (Number(readFileSync(file, 'utf8')) === process.pid) unlinkSync(file);
        } catch {
          /* already gone */
        }
      });
      return slot;
    }
    if (Date.now() > deadline) throw new Error('No free test database slot (raise TEST_DB_SLOTS).');
    Atomics.wait(pause, 0, 0, 200);
  }
}

/** The URL of one slot's database: same server and credentials as development. */
export function slotDatabaseUrl(slot) {
  const url = new URL(developmentDatabaseUrl());
  url.pathname = `/${slotDatabaseName(slot)}`;
  return url.toString();
}

// This process's test database.
export function testDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  return slotDatabaseUrl(acquireSlot());
}

export function databaseName(url) {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

// Tests delete data: refuse to run against anything that is not a test database.
export function assertTestDatabase(url) {
  const name = databaseName(url);
  if (!/_test$/.test(name)) throw new Error(`Refusing to run tests against database "${name}" (its name must end with _test).`);
}

// `production: true` boots the app the way it runs in production (no error
// details, Secure cookies...). `extra` overrides any variable (small rate limits...).
// The secret and the storage folder are made once per process: setup-env.js
// applies the environment before a file's static imports, boot() applies it
// again, and both must name the SAME folder (storage.service.js reads it once).
let perProcess;
export function applyTestEnv({ production = false, extra = {} } = {}) {
  const url = testDatabaseUrl();
  assertTestDatabase(url);
  perProcess ??= {
    JWT_SECRET: process.env.JWT_SECRET_TEST || randomBytes(32).toString('hex'),
    STORAGE_DIR: mkdtempSync(path.join(tmpdir(), 'fincludia-test-storage-')),
  };
  // close() removes the folder; a file that boots a second time gets it back.
  mkdirSync(perProcess.STORAGE_DIR, { recursive: true });
  Object.assign(process.env, {
    NODE_ENV: production ? 'production' : 'test',
    DATABASE_URL: url,
    JWT_SECRET: perProcess.JWT_SECRET,
    JWT_EXPIRES_IN_SECONDS: '3600',
    LOG_REQUESTS: 'false',
    CORS_ORIGIN: 'http://localhost:5173',
    STORAGE_DIR: perProcess.STORAGE_DIR,
    // Generous limits so functional tests never trip them; security tests lower them on purpose.
    AUTH_RATE_LIMIT: '100000',
    CONTACT_RATE_LIMIT: '100000',
    CERTIFICATE_RATE_LIMIT: '100000',
    MEDIA_RATE_LIMIT: '100000',
    MEDIA_DENIED_LIMIT: '100000',
    PUBLIC_READ_LIMIT: '100000',
    QUIZ_RATE_LIMIT: '100000',
    NEWSLETTER_RATE_LIMIT: '100000',
    NEWSLETTER_LINK_RATE_LIMIT: '100000',
    PAYMENT_NOTIFICATION_RATE_LIMIT: '100000',
    PAYMENT_ORDER_RATE_LIMIT: '100000',
    // The payment provider of server/.env (Chargily, R37) never reaches the tests: the simulated one,
    // or none in production mode. A test that wants Chargily says so in `extra` (and fakes its API).
    PAYMENT_PROVIDER: production ? 'none' : 'fake',
    CHARGILY_SECRET_KEY: '',
    CHARGILY_MODE: 'test',
    ...extra,
  });
  return process.env;
}
