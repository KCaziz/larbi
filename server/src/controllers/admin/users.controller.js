import { prisma } from '../../config/prisma.js';
import { isSelectableAccountType, listAllAccountTypes } from '../../services/accountTypes.service.js';
import { FORMER_MEMBER_DOMAIN } from '../../services/finTrust.service.js';
import { HttpError } from '../../utils/httpError.js';

// Administration of user accounts (P3-16): search, view, change account type /
// access level / role, suspend or reactivate. Never returns passwordHash.

// "%" and "_" typed by an admin are ordinary characters (see the blog and newsletter search).
const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

function where({ query, role, accessLevel, status, accountType }) {
  return {
    // The anonymous « Ancien membre » accounts left by a deletion are nobody to administer (finTrust.service.js).
    NOT: { email: { endsWith: `@${FORMER_MEMBER_DOMAIN}` } },
    ...(role ? { role } : {}),
    ...(accessLevel ? { accessLevel } : {}),
    ...(status ? { status } : {}),
    ...(accountType ? { accountType } : {}),
    ...(query
      ? {
          OR: [
            // No `mode: 'insensitive'` (PostgreSQL only): MySQL/MariaDB's default
            // collation (utf8mb4_unicode_ci) already compares case-insensitively.
            { name: { contains: escapeLike(query) } },
            { email: { contains: escapeLike(query.toLowerCase()) } },
          ],
        }
      : {}),
  };
}

async function labelsBySlug() {
  const types = await listAllAccountTypes();
  return new Map(types.map((t) => [t.slug, t.label]));
}

const toRow = (u, labels) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  accountType: u.accountType,
  accountTypeLabel: labels.get(u.accountType) ?? u.accountType,
  accessLevel: u.accessLevel,
  role: u.role,
  status: u.status,
  mfa: Boolean(u.mfaEnabledAt),
  createdAt: u.createdAt,
});

// complement 3: a member who lost the phone of their authenticator app is let in again by an administrator, who
// turns two-factor sign-in off for them (they turn it on again at once if a firm requires it). Logged on the server.
export async function resetUserMfa(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, mfaEnabledAt: true } });
  if (!user) throw new HttpError(404, 'Not found');
  await prisma.user.update({ where: { id: user.id }, data: { mfaSecret: null, mfaPendingSecret: null, mfaEnabledAt: null } });
  console.info(`[admin] two-factor sign-in reset for user ${user.id} by ${req.user.id}`);
  res.json({ mfa: false });
}

export async function listUsers(req, res) {
  const { page, limit } = req.query;
  const filter = where(req.query);
  const [total, rows, labels] = await Promise.all([
    prisma.user.count({ where: filter }),
    prisma.user.findMany({
      where: filter,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    labelsBySlug(),
  ]);
  res.json({
    users: rows.map((u) => toRow(u, labels)),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function getUser(req, res) {
  const [user, labels, formationsCreated, articlesAuthored, enrollments] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.params.id } }),
    labelsBySlug(),
    prisma.formation.count({ where: { createdById: req.params.id } }),
    prisma.article.count({ where: { authorId: req.params.id } }),
    prisma.enrollment.count({ where: { userId: req.params.id } }),
  ]);
  if (!user) throw new HttpError(404, 'Not found');
  res.json({ user: { ...toRow(user, labels), counts: { formationsCreated, articlesAuthored, enrollments } } });
}

export async function updateUser(req, res) {
  if (req.params.id === req.user.id) {
    throw new HttpError(400, 'Use your own profile page to change your own account');
  }
  if (req.body.accountType !== undefined && !(await isSelectableAccountType(req.body.accountType))) {
    throw new HttpError(400, 'Unknown account type');
  }
  const [updated, labels] = await Promise.all([
    prisma.user.update({ where: { id: req.params.id }, data: req.body }),
    labelsBySlug(),
  ]);
  res.json({ user: toRow(updated, labels) });
}
