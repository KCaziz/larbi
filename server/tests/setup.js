// Prepares the dedicated test database: creates it when missing and applies every
// migration (`prisma migrate deploy`). Run automatically by `npm test`.
// The development database is never touched.
import { spawn } from 'node:child_process';
import mariadb from 'mariadb';
import { generatedClientDrift } from '../scripts/lib/prismaClient.js';
import { SERVER_DIR, TEST_DB_SLOTS, assertTestDatabase, databaseName, slotDatabaseUrl } from './helpers/env.js';

// ---- the generated Prisma client must match the schema -----------------------
// A model in schema.prisma but not in the compiled client makes twenty tests die
// on "Cannot read properties of undefined (reading 'findMany')". The check lives
// in scripts/lib/prismaClient.js; `npm run reprise` regenerates the client.
function assertGeneratedClientMatchesSchema() {
  const { state, missing, extra } = generatedClientDrift(SERVER_DIR);
  if (state === 'ok') return;
  if (state === 'unreadable') {
    console.warn('[tests] Schéma embarqué illisible dans le client généré : vérification ignorée.');
    return;
  }
  if (state === 'absent') {
    console.error('');
    console.error('[tests] Le client Prisma n’a jamais été généré.');
    console.error('[tests] Lancez : npm run reprise');
    console.error('');
    process.exit(1);
  }

  console.error('');
  console.error('[tests] Le client Prisma généré ne correspond pas à prisma/schema.prisma.');
  if (missing.length > 0) console.error(`[tests]   absents du client : ${missing.join(', ')}`);
  if (extra.length > 0) console.error(`[tests]   absents du schéma  : ${extra.join(', ')}`);
  console.error('[tests] Lancez : npm run reprise');
  console.error('');
  process.exit(1);
}

assertGeneratedClientMatchesSchema();

// Every slot's database (helpers/env.js): created when missing, migrated, all
// at once. A TEST_DATABASE_URL given by hand is the only one.
const urls = process.env.TEST_DATABASE_URL ? [process.env.TEST_DATABASE_URL] : Array.from({ length: TEST_DB_SLOTS }, (_, slot) => slotDatabaseUrl(slot));
urls.forEach(assertTestDatabase);

// Connect to the server (no particular database) to create the test ones.
const admin = new URL(urls[0]);
const conn = await mariadb.createConnection({
  host: admin.hostname,
  port: admin.port ? Number(admin.port) : 3306,
  user: decodeURIComponent(admin.username),
  password: decodeURIComponent(admin.password),
});
try {
  for (const url of urls) await conn.query(`CREATE DATABASE IF NOT EXISTS \`${databaseName(url).replace(/`/g, '')}\``);
} finally {
  await conn.end();
}

const migrate = (url) =>
  new Promise((resolve, reject) => {
    const child = spawn('npx prisma migrate deploy --config prisma7.config.ts', {
      cwd: SERVER_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: ['ignore', 'ignore', 'inherit'],
      shell: true,
    });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`migrate deploy failed for ${databaseName(url)} (${code})`))));
  });
await Promise.all(urls.map(migrate));
console.log(`[tests] ${urls.length} test database(s) ready (migrations applied): ${urls.map(databaseName).join(', ')}`);
