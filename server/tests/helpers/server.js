import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { SERVER_DIR, applyTestEnv, assertTestDatabase } from './env.js';

// Boots the real Express app inside the test process (ephemeral port, test
// database, temporary storage) and returns everything a test needs.
//   const t = await boot();                       // dev-like mode
//   const t = await boot({ production: true });   // production behaviour
//   const t = await boot({ extra: { MEDIA_DENIED_LIMIT: '3' } });
// `subscribers`: the users this file creates are subscribers by default (P10-06:
// inviting into a shared space and several screens need a subscription). A
// test about the free account says so with `accessLevel: 'standard'`.
export async function boot({ production = false, extra = {}, subscribers = false } = {}) {
  applyTestEnv({ production, extra });
  assertTestDatabase(process.env.DATABASE_URL);

  const { createApp } = await import('../../src/app.js');
  const { prisma } = await import('../../src/config/prisma.js');
  const { signSession } = await import('../../src/services/token.service.js');

  // Ask the database the client is REALLY connected to, not process.env. A test
  // file that imports an application module at its top loads src/config/env.js
  // before applyTestEnv() runs, and the Prisma client then stays on the
  // development database: reset() below wiped larbi_dev that way (found
  // 2026-10-28). Such a file must import '../helpers/setup-env.js' first.
  const [{ db }] = await prisma.$queryRaw`SELECT DATABASE() AS db`;
  if (!/_test$/.test(db ?? '')) {
    throw new Error(`Refusing to boot: the Prisma client is connected to "${db}", not a test database. Import '../helpers/setup-env.js' on the first line of this test file.`);
  }

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const storageDir = process.env.STORAGE_DIR;

  // Requests still being answered. A browser journey can end one second after
  // a page load, while that page's requests are still running; the website is
  // then stopped, the server stops listening, but the handlers go on querying
  // the database. Disconnecting Prisma under them left pool connections open,
  // and the test process never exited (found 2026-11-05: a journey passed in
  // one second, then hung forever). `close()` waits for them first.
  let inFlight = 0;
  server.on('request', (req, res) => {
    inFlight += 1;
    const end = res.end;
    res.end = function finish(...args) {
      inFlight -= 1;
      res.end = end;
      return end.apply(this, args);
    };
  });

  // ---- HTTP client ---------------------------------------------------------
  // `user` = a database user (a valid session cookie is forged for it, exactly
  // what login would set); `token` = a raw session value; `json` / `form` = body;
  // `redirect: 'manual'` returns a redirection instead of following it.
  async function request(method, urlPath, { user, token, json, form, body, headers = {}, raw = false, redirect = 'follow' } = {}) {
    const h = { ...headers };
    const session = token ?? (user ? signSession(user.id) : null);
    if (session) h.Cookie = `session=${session}${h.Cookie ? `; ${h.Cookie}` : ''}`;
    let payload = body;
    if (json !== undefined) {
      h['Content-Type'] = 'application/json';
      payload = JSON.stringify(json);
    } else if (form) {
      payload = form;
    }
    const response = await fetch(`${baseUrl}${raw ? '' : '/api'}${urlPath}`, { method, headers: h, body: payload, redirect });
    const buffer = Buffer.from(await response.arrayBuffer());
    const text = buffer.toString('utf8');
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      /* not JSON (file bytes, HTML...) */
    }
    return { status: response.status, headers: response.headers, body: parsed, text, buffer };
  }

  // ---- database ------------------------------------------------------------
  // Reference tables (P3-15 / P3-16): seeded once by their migration, like the
  // account categories every "accountType: 'pme'" fixture relies on. They are
  // configuration, not per-test content, so they are never wiped here — a test
  // that adds or removes a category / setting cleans up after itself instead.
  const KEEP_TABLES = new Set(['_prisma_migrations', 'account_types', 'platform_settings']);
  async function reset() {
    const tables = await prisma.$queryRaw`SELECT table_name AS tablename FROM information_schema.tables WHERE table_schema = DATABASE()`;
    const candidates = tables.filter((r) => !KEEP_TABLES.has(r.tablename));
    // 140+ tables: a TRUNCATE costs tens of milliseconds even on an empty table,
    // which brought every test close to its time limit. One query finds the
    // tables that hold at least one row; only those are emptied.
    const filled = candidates.length
      ? await prisma.$queryRawUnsafe(
          candidates.map(({ tablename }) => `SELECT '${tablename}' AS tablename FROM (SELECT 1 FROM \`${tablename}\` LIMIT 1) AS x`).join(' UNION ALL '),
        )
      : [];
    const toTruncate = filled;
    if (toTruncate.length) {
      // MySQL/MariaDB has no multi-table TRUNCATE: one statement per table, with
      // foreign key checks off (truncation order would otherwise matter). A
      // transaction keeps every statement on the SAME pooled connection: SET
      // FOREIGN_KEY_CHECKS is session-level, and a plain sequence of calls could
      // each land on a different connection from the pool.
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
        for (const { tablename } of toTruncate) {
          await tx.$executeRawUnsafe(`TRUNCATE TABLE \`${tablename}\``);
        }
        await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
      });
    }
    // The FINCLUDIA category reference (P6-02) shares its table with the
    // categories users create, so the table cannot simply be kept like
    // `account_types`: it is wiped with the rest and its 91 reference rows are
    // put back. A database without them is not a valid state (the consistency
    // control says so), and every test that offers a category needs them.
    await replayMigrationInserts('_fin_data_model', 'fin_categories');
    // And the client's 125 universal categories (P8-08): the old rows they
    // absorb are updated in place, the others inserted.
    await replayMigrationInserts('_fin_categories_125', 'fin_categories', { updates: true });
    // And the old categories the 125 replace, archived (answer D4).
    await replayMigrationInserts('_fin_categories_retired', 'fin_categories', { updates: true });
    // And the main categories, choosable on their own (P10-01).
    await replayMigrationInserts('_fin_main_categories', 'fin_categories');
    // And the official exchange rates of reference (P10-05).
    await replayMigrationInserts('_fin_exchange_rates', 'fin_exchange_rates');
    // P13-05: the regulatory values of the référentiel, answered, so the window
    // that asks the client to confirm them does not cover every admin page of
    // the journeys (platform_settings is kept between tests). The tests of that
    // window remove this row first.
    const answered = Object.fromEntries(
      ['PARM-002', 'PARM-003', 'PARM-004', 'PARM-005', 'PARM-006', 'PARM-007', 'PARM-026', 'PARM-027', 'PARM-028', 'PARM-029', 'PARM-030', 'PARM-031', 'PAIE-001', 'PAIE-002', 'PAIE-003', 'PAIE-004', 'PAIE-005', 'PAIE-006', 'SCF-001', 'SCF-002', 'FISC-001', 'FISC-002', 'FISC-003', 'FISC-004'].map((key) => [
        key,
        { value: 'test', effectiveFrom: '2000-01-01', confirmedAt: '2000-01-01T00:00:00.000Z', confirmedBy: null },
      ]),
    );
    // 2026-12-25: in a browser journey every value of the référentiel is answered (the window would otherwise cover the
    // admin pages as soon as a value is added, as the international-trade rules TRD-REG were); with its proposed value, so
    // what is computed from it stays plausible. The functional tests keep the rest unanswered: they check the simulation.
    if (process.argv.some((arg) => /[\\/]tests[\\/]e2e[\\/]/.test(arg))) {
      const { REGULATORY_PARAMS } = await import('../../src/constants/regulatoryParams.js');
      for (const param of REGULATORY_PARAMS) {
        if (!answered[param.key]) answered[param.key] = { value: param.candidate ?? 'test', effectiveFrom: '2000-01-01', confirmedAt: '2000-01-01T00:00:00.000Z', confirmedBy: null };
      }
    }
    await prisma.platformSetting.upsert({ where: { key: 'regulatoryParams' }, update: { value: JSON.stringify(answered) }, create: { key: 'regulatoryParams', value: JSON.stringify(answered) } });
    // 27/12: no free trial left over from a test (platform_settings is kept): every test starts without one.
    await prisma.platformSetting.deleteMany({ where: { key: 'premiumTrialDays' } });
  }

  // Replays the INSERT statements a migration carries for ONE table. Used for
  // reference data that reset() has to restore; the statements only insert, with
  // fixed ids, so a test reads the data the client gave rather than a copy of it.
  async function replayMigrationInserts(migrationSuffix, table, { updates = false } = {}) {
    const dir = path.join(SERVER_DIR, 'prisma', 'migrations');
    const name = readdirSync(dir).find((d) => d.endsWith(migrationSuffix));
    if (!name) throw new Error(`migration ${migrationSuffix} not found`);
    const sql = readFileSync(path.join(dir, name, 'migration.sql'), 'utf8')
      .split('\n')
      .filter((line) => !line.startsWith('--'))
      .join('\n');
    const wanted = [`INSERT INTO \`${table}\``, ...(updates ? [`UPDATE \`${table}\``] : [])];
    for (const statement of sql.split(/;\s*$/m).map((x) => x.trim()).filter((x) => wanted.some((start) => x.startsWith(start)))) {
      await prisma.$executeRawUnsafe(statement);
    }
  }

  let counter = 0;
  const unique = (prefix) => `${prefix}-${Date.now().toString(36)}-${(counter += 1)}-${randomBytes(2).toString('hex')}`;

  const user = (data = {}) =>
    prisma.user.create({
      data: {
        email: `${unique('user')}@test.local`,
        name: 'Test User',
        // 2026-12-12: the identity is given, so no test stops at « complétez
        // votre identité » (its own tests remove it: functional/identity.test.js).
        firstName: 'Test',
        lastName: 'User',
        // R45-B: and the activity profile, with the questions of every public (each keeps its own).
        proIdentity: { create: { companyCreated: false, profile: { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun', profession: 'Consultant', stage: 'idee', tradeFlow: 'import', projectKind: 'creation', firmKind: 'expert_comptable' } } },
        passwordHash: 'not-a-real-hash',
        accountType: 'pme',
        // R22: the three spaces, so a test reaches every route it calls; the
        // closing of the spaces has its own tests (security/spaces.test.js),
        // with accounts that have opened only one.
        spaces: ['particulier', 'professionnel', 'international'],
        ...(subscribers ? { accessLevel: 'premium' } : {}),
        ...data,
      },
    });
  const admin = (data = {}) => user({ name: 'Test Admin', role: 'admin', ...data });
  // An account that has declared an ADULT age bracket. Needed by every test
  // that touches a function reserved to 18+ (debts, real patrimony, funding —
  // P6-17 applies `requireAdult` to those routes).
  //
  // `user()` deliberately keeps NO age bracket, because that is what a fresh
  // account really looks like and `requireAdult` denies by default. Making the
  // default fixture an adult would hide that guarantee from every test at once.
  const adult = (data = {}) => user({ finAgeRange: '25-34', ...data });
  const minor = (data = {}) => user({ finAgeRange: '13-18', ...data });

  // A formation with real courses. `courses`: [{ title, isRequired, body }].
  async function formation({ title = 'Formation', status = 'published', courses = [{ title: 'Cours 1' }], ...data } = {}) {
    const created = await prisma.formation.create({
      data: {
        slug: unique('formation'),
        title,
        description: 'Description',
        status,
        publishedAt: status === 'published' ? new Date() : null,
        certificationEnabled: true,
        certificationTitle: `Certificat ${title}`,
        courses: {
          create: courses.map((c, index) => ({
            title: c.title ?? `Cours ${index + 1}`,
            body: c.body ?? '<p>Contenu</p>',
            position: index,
            isRequired: c.isRequired ?? true,
          })),
        },
        ...data,
      },
      include: { courses: { orderBy: { position: 'asc' } } },
    });
    // Every lesson sits in a chapter (P3-11): one default chapter, like the data migration does.
    if (created.courses.length) {
      const section = await prisma.section.create({ data: { formationId: created.id, title: 'Chapitre 1', position: 0 } });
      await prisma.course.updateMany({ where: { formationId: created.id }, data: { sectionId: section.id } });
    }
    return prisma.formation.findUnique({ where: { id: created.id }, include: { courses: { orderBy: { position: 'asc' } } } });
  }

  // A blog article straight in the database (already sanitised content).
  async function article({ title = 'Article', status = 'published', body = '<p>Contenu de larticle</p>', tags = [], category, author, ...data } = {}) {
    const bodyText = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const created = await prisma.article.create({
      data: {
        slug: unique('article'),
        title,
        excerpt: `Résumé de ${title}`,
        body,
        bodyText,
        status,
        publishedAt: status === 'published' ? new Date() : null,
        authorId: author?.id ?? null,
        categoryId: category?.id ?? null,
        ...data,
      },
    });
    for (const name of tags) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const tag = await prisma.tag.upsert({ where: { slug }, update: {}, create: { slug, name } });
      await prisma.articleTag.create({ data: { articleId: created.id, tagId: tag.id } });
    }
    return created;
  }

  // The bank comparator's real data (P4-06): the very SQL of its data migration,
  // replayed after reset() (it only inserts, with fixed ids), so tests check the
  // data the client gave, not a copy of it.
  async function loadComparatorData() {
    const dir = path.join(SERVER_DIR, 'prisma', 'migrations');
    const name = readdirSync(dir).find((d) => d.endsWith('_comparator_data'));
    const sql = readFileSync(path.join(dir, name, 'migration.sql'), 'utf8')
      .split('\n')
      .filter((line) => !line.startsWith('--'))
      .join('\n');
    for (const statement of sql.split(/;\s*$/m).map((x) => x.trim()).filter(Boolean)) {
      await prisma.$executeRawUnsafe(statement);
    }
  }

  // ---- storage -------------------------------------------------------------
  const storedFiles = (dir = 'private') => {
    const full = path.join(storageDir, dir);
    return existsSync(full) ? readdirSync(full) : [];
  };

  async function close() {
    const closed = new Promise((resolve) => server.close(resolve));
    for (let waited = 0; inFlight > 0 && waited < 15_000; waited += 50) await new Promise((resolve) => setTimeout(resolve, 50));
    // What is left is only idle keep-alive sockets: they would hold close() open.
    server.closeAllConnections?.();
    await closed;
    await prisma.$disconnect();
    rmSync(storageDir, { recursive: true, force: true });
  }

  return { baseUrl, prisma, request, reset, user, admin, adult, minor, formation, article, loadComparatorData, unique, storedFiles, storageDir, signSession, close };
}
