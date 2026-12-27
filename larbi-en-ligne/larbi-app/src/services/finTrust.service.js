import { randomUUID } from 'node:crypto';
// Trust and data centre (P6-19): inventory, consents, export, deletion,
// completeness. Reuses FINANCIAL_TABLES (P6-02) as the single registry of
// what "this account's financial data" means, rather than a second list that
// could drift from the one the consistency control already checks against.
import { FINANCIAL_TABLES, liveFilter } from '../constants/finData.js';
import { FIN_CONSENT_TEXTS } from '../constants/finPublics.js';
import { COMPLETENESS_CHECKS, DELETION_POLICY } from '../constants/finTrust.js';
import { provenanceOf } from '../constants/finProvenance.js';
import { SHAREABLE_KINDS } from '../constants/finSpace.js';
import { eraseConsents } from './consentLog.service.js';
import { eraseAccountReceipts } from './finMoney.service.js';
import { retainedRecords } from './finLegalRetention.service.js';
import { journal } from './finOrganization.service.js';
import { myPayslips } from './finPayrollRun.service.js';
import { normaliseSharing, updateMySharing } from './finSpace.service.js';
import { hasCurrentConsents } from './finProfile.service.js';

// Per table: how many live rows, where they came from, what they are
// currently declared as, and the window they were collected over. A
// mechanical READ of the socle every financial task already writes — no new
// bookkeeping of its own.
export async function buildDataInventory(prisma, userId) {
  const rows = await Promise.all(
    FINANCIAL_TABLES.map(async (table) => {
      const { model, label } = table;
      const data = await prisma[model].findMany({
        // Certaines tables du socle n'ont pas de `userId` : elles appartiennent
        // à un objet qui le porte. Le chemin est déclaré dans le registre, donc
        // aucun lecteur n'a à le deviner.
        where: liveFilter(table, userId),
        select: { source: true, status: true, consentUses: true, collectedAt: true },
      });
      if (data.length === 0) return { label, count: 0, sources: [], statuses: [], usages: [], premiereCollecte: null, derniereCollecte: null };
      const dates = data.map((row) => row.collectedAt.getTime());
      return {
        label,
        count: data.length,
        sources: [...new Set(data.map((row) => row.source))],
        statuses: [...new Set(data.map((row) => row.status))],
        usages: [...new Set(data.flatMap((row) => row.consentUses ?? []))],
        premiereCollecte: new Date(Math.min(...dates)),
        derniereCollecte: new Date(Math.max(...dates)),
      };
    }),
  );
  return rows;
}

// Legal texts accepted (P3-18) plus every space-sharing consent this account
// currently grants (P6-13) — the ONE consent in this platform whose
// withdrawal actually blocks a dependent use (income-proportional splits,
// F042/F044), which is what the client's own wording asks to show.
export async function listConsents(prisma, userId) {
  const [legal, memberships] = await Promise.all([
    prisma.finConsent.findMany({ where: { userId }, orderBy: { acceptedAt: 'desc' } }),
    prisma.finSpaceMember.findMany({
      where: { userId, leftAt: null },
      select: { id: true, sharing: true, space: { select: { id: true, label: true, kind: true } } },
    }),
  ]);
  return {
    textes: legal.map((row) => ({
      textKey: row.textKey,
      version: row.version,
      acceptedAt: row.acceptedAt,
      current: FIN_CONSENT_TEXTS[row.textKey]?.version === row.version,
    })),
    partages: memberships.flatMap((member) => {
      const sharing = normaliseSharing(member.sharing);
      return SHAREABLE_KINDS.filter((kind) => sharing[kind] !== 'private').map((kind) => ({
        spaceId: member.space.id,
        spaceLabel: member.space.label,
        spaceKind: member.space.kind,
        kind,
        level: sharing[kind],
      }));
    }),
  };
}

// Withdraws ONE sharing consent in ONE space — exactly what `updateMySharing`
// (P6-13) already does, called from here so the trust centre can require
// re-authentication on top of it without duplicating the sharing logic.
export async function withdrawSpaceSharing(prisma, userId, spaceId, kind) {
  if (!SHAREABLE_KINDS.includes(kind)) throw new Error(`Unknown shareable kind: ${kind}`);
  return updateMySharing(prisma, userId, spaceId, { [kind]: 'private' });
}

// Mechanical completeness — "has this account started using X", never a
// judgement on them and never the word the client forbids.
export async function buildCompleteness(prisma, userId) {
  const [user, incomeCount, budgetCount, goalCount, consentsOk] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { finPublic: true, finOnboardedAt: true } }),
    prisma.finIncome.count({ where: { userId, deletedAt: null, archivedAt: null } }),
    prisma.finBudget.count({ where: { userId, deletedAt: null } }),
    prisma.finGoal.count({ where: { userId, deletedAt: null } }),
    hasCurrentConsents(userId),
  ]);
  const checks = [
    { key: 'public', done: Boolean(user?.finPublic) },
    { key: 'onboarding', done: Boolean(user?.finOnboardedAt) },
    { key: 'income', done: incomeCount > 0 },
    { key: 'budget', done: budgetCount > 0 },
    { key: 'goal', done: goalCount > 0 },
    { key: 'consents', done: consentsOk },
  ];
  const done = checks.filter((c) => c.done).length;
  return { ratio: done / COMPLETENESS_CHECKS.length, checks };
}

// The export: the account's profile fields plus every row FINANCIAL_TABLES
// names, in full — not just the inventory's counts. Scoped to FINCLUDIA's own
// data, which is what the privacy text promises; the platform's other
// features (articles, course progress...) are not financial data and stay out,
// except what the person wrote or obtained in FINCLUDIA (see below).
export async function exportAccountData(prisma, userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    // 2026-12-12: first and last name, and the professional identity given at registration.
    select: {
      id: true,
      name: true,
      firstName: true,
      lastName: true,
      email: true,
      finPublic: true,
      finCurrency: true,
      finAgeRange: true,
      finCountry: true,
      finOnboardedAt: true,
      proIdentity: { select: { companyCreated: true, companyName: true, legalForm: true, taxId: true, statisticalId: true, socialSecurityNumber: true, tradeRegister: true, profile: true, updatedAt: true } },
    },
  });
  const tables = await Promise.all(
    FINANCIAL_TABLES.map(async (table) => ({
      label: table.label,
      // Lot B (P13-05): a document carries its lines and its reminders, which
      // have no socle of their own but are the person's data all the same.
      // SRV-0092: each row carries its uniform provenance (déclaré, importé, vérifié, calculé; none for a simulation).
      rows: (await prisma[table.model].findMany({ where: liveFilter(table, userId), ...(table.exportInclude ? { include: table.exportInclude } : {}) })).map((row) => {
        const provenance = provenanceOf(row);
        return provenance === undefined ? row : { ...row, provenance };
      }),
    })),
  );
  const consents = await listConsents(prisma, userId);
  // Beyond the financial socle, what the person wrote or obtained themselves
  // (lot G and P13-02): their forum messages, their own payslips (validated
  // runs only, as they see them), and their FINCLUDIA Academy results.
  const [threads, posts, payslips, skills, cases, pretests] = await Promise.all([
    prisma.forumThread.findMany({ where: { authorId: userId }, select: { id: true, title: true, body: true, status: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
    prisma.forumPost.findMany({ where: { authorId: userId }, select: { id: true, threadId: true, body: true, status: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
    myPayslips(prisma, { id: userId }),
    prisma.finSkillRecord.findMany({ where: { userId }, include: { module: { select: { code: true, title: true } } } }),
    prisma.finCaseRecord.findMany({ where: { userId }, include: { academyCase: { select: { title: true } } } }),
    prisma.finPretest.findMany({ where: { userId }, select: { formationId: true, score: true, exempted: true, startedAt: true, submittedAt: true } }),
  ]);
  return {
    compte: user,
    donnees: tables,
    forum: { discussions: threads, messages: posts },
    bulletinsDePaie: payslips,
    academy: { modules: skills, casIntegrateurs: cases, pretests },
    consentements: consents,
    politiqueSuppression: DELETION_POLICY,
    exporteLe: new Date().toISOString(),
  };
}

// Complete, immediate deletion (P6-01 point 9, decided 2026-10-11: no
// retention period). Files have no foreign key, so they are removed BEFORE
// the row that references them goes — afterwards there is nothing left to
// find them by. Everything else cascades from the User row itself.
//
// 2026-12-12 — what is NOT only this person's is handed to an anonymous
// « Ancien membre » account created for this deletion, never erased with it:
//   - their place in a shared space that has other members: deleting it
//     erased the space's common expenses, and the others lost their history
//     and what they were owed;
//   - their payment orders: kept for the accounting (and their foreign key
//     refused the deletion of anyone who had paid);
//   - their forum messages: deleting a thread erased the others' answers.
// That account holds no personal data (no e-mail of the person, no password,
// suspended), so nothing links what remains to the person.
export const FORMER_MEMBER_DOMAIN = 'fincludia.invalid';

export async function deleteAccount(prisma, userId) {
  await eraseAccountReceipts(prisma, userId);
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { accountType: true, finCurrency: true } });
    if (!user) return;
    const others = { some: { userId: { not: userId } } };
    // SRV-0039: an organisation of this person that still holds invoices or payslips under their legal retention is
    // closed and kept (attached to the anonymous account), never erased with the person.
    const owned = await tx.finBusiness.findMany({ where: { userId, deletedAt: null }, select: { id: true } });
    const retained = [];
    for (const b of owned) if ((await retainedRecords(tx, b.id)).total > 0) retained.push(b.id);
    const [sharedPlaces, payments, threads, posts] = await Promise.all([
      tx.finSpaceMember.findMany({ where: { userId, space: { members: others } }, select: { id: true } }),
      tx.paymentOrder.count({ where: { userId } }),
      tx.forumThread.count({ where: { authorId: userId } }),
      tx.forumPost.count({ where: { authorId: userId } }),
    ]);
    if (sharedPlaces.length || payments || threads || posts || retained.length) {
      const successor = await tx.user.create({
        data: {
          email: `ancien-membre-${randomUUID()}@${FORMER_MEMBER_DOMAIN}`,
          passwordHash: '!', // never a bcrypt hash: no password opens it
          name: 'Ancien membre',
          accountType: user.accountType,
          finCurrency: user.finCurrency,
          status: 'suspended',
        },
      });
      const ids = sharedPlaces.map((row) => row.id);
      if (ids.length) await tx.finSpaceMember.updateMany({ where: { id: { in: ids } }, data: { userId: successor.id, displayName: null, sharing: {} } });
      await tx.paymentOrder.updateMany({ where: { userId }, data: { userId: successor.id } });
      await tx.forumThread.updateMany({ where: { authorId: userId }, data: { authorId: successor.id } });
      await tx.forumPost.updateMany({ where: { authorId: userId }, data: { authorId: successor.id } });
      if (retained.length) {
        await tx.finBusiness.updateMany({ where: { id: { in: retained } }, data: { userId: successor.id, deletedAt: new Date() } });
        for (const id of retained) await journal(tx, { businessId: id, actorId: null, action: 'organisation.keptByLaw', objectType: 'organisation', objectId: id, details: { reason: 'legalRetention' } });
      }
    }
    // A space where this person was alone goes with them: left behind, it
    // would keep their expenses with nobody able to see or delete them.
    await tx.finSpace.deleteMany({ where: { members: { some: { userId }, every: { userId } } } });
    await tx.finRegSubscription.deleteMany({ where: { userId } });
    await eraseConsents(tx, 'regwatch', userId);
    await tx.user.delete({ where: { id: userId } });
  });
  return { deleted: true, ...DELETION_POLICY };
}
