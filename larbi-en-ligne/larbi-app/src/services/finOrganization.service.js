import {
  MANDATED_ROLES,
  MANDATE_SCOPE_OF,
  FIRM_HEADER,
  ORGANIZATION_HEADER,
  PERMISSIONS,
  permissionsOf,
} from '../constants/finOrganization.js';
import { HttpError } from '../utils/httpError.js';
import { BUSINESS_SPACES, PUBLICS_OF_SPACE, spaceOfPublic } from '../constants/userSpaces.js';
import { needsPremium, openSolution, openSpace, reachesPublic, solutionsOf, spacesOf } from './userSpaces.service.js';
import { INTERNATIONAL_SOLUTIONS } from '../constants/userSpaces.js';
import { ACTION_MODULE, PUBLIC_OF_ACCOUNT_TYPE, actionOpenTo, actionOpenToRole, modulesOf } from '../constants/finPublicModules.js';

// R22 (2026-11-29): the business space a request is made from — header
// `X-Espace`, « professionnel » or « international ». Each space has its own
// organisations: one of the other space is never listed nor reached from it.
export const SPACE_HEADER = 'x-espace';
export const requestSpace = (req) => {
  const value = req.get?.(SPACE_HEADER) || null;
  return BUSINESS_SPACES.includes(value) ? value : null;
};
const inSpace = (business, space) => !space || spaceOfPublic(business?.publicKey) === space;
// R29 (2026-12-03): and the PUBLIC the request is made from — header
// `X-Public` (« PUB-06 »..., « aucun » for an organisation created before the
// publics). Each public is a window of its own: in the PME window without a
// PME organisation, the PMI one is never taken instead (the menu opened all of
// its parts and every link led to the PMI).
export const PUBLIC_HEADER = 'x-public';
const ALL_PUBLICS = Object.values(PUBLICS_OF_SPACE).flat();
export const requestPublic = (req) => {
  const value = req.get?.(PUBLIC_HEADER) || null;
  if (value === 'aucun') return 'aucun';
  return ALL_PUBLICS.includes(value) ? value : null;
};
const inPublic = (business, publicKey) => !publicKey || (publicKey === 'aucun' ? !business?.publicKey : business?.publicKey === publicKey);

/**
 * P13-05, lot A: organisations, members, roles, mandates and journal.
 *
 * Every request about an organisation goes through `resolveOrganization`: the
 * person must be an ACTIVE member (not expired, not revoked), their role must
 * allow the action, and a role that needs a mandate must hold one in force,
 * today. A person who is not a member gets 404, the same answer as an
 * organisation that does not exist: nothing tells them it does (DEC-008).
 */

const live = { archivedAt: null, deletedAt: null };
const now = () => new Date();

const inForce = (member, at = now()) => member.status === 'active' && !member.revokedAt && (!member.expiresAt || member.expiresAt > at);

function mandateInForce(mandates, scopes, at = now()) {
  return mandates.some((mandate) => !mandate.revokedAt && mandate.startsAt <= at && (!mandate.endsAt || mandate.endsAt > at) && scopes.includes(mandate.scope));
}

/**
 * The journal line of an action (ECR-0008). Never updated, never deleted. SRV-0005 / SRV-0030 (24/12): the same statement
 * writes the durable event of the action (finOutbox.service.js) — never a journal line without its event, nor the reverse.
 */
export function journal(prisma, { businessId, actorId, action, objectType, objectId = null, details = null }) {
  return prisma.finOrganizationJournal.create({
    data: {
      businessId,
      actorId,
      action,
      objectType,
      objectId,
      details,
      outbox: { create: { businessId, action, aggregateType: objectType, aggregateId: objectId === null || objectId === undefined ? null : String(objectId).slice(0, 191), actorId: actorId ?? null } },
    },
  });
}

/** The organisations a person is an active member of, and the invitations waiting for them. */
export async function listMyOrganizations(prisma, user, space = null) {
  const spaces = await spacesOf(prisma, user);
  const solutions = await solutionsOf(prisma, user, spaces);
  const memberships = await prisma.finOrganizationMember.findMany({
    where: { userId: user.id, status: 'active', business: live },
    include: { business: { select: { id: true, name: true, tradeName: true, publicKey: true, currency: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const invitations = await prisma.finOrganizationMember.findMany({
    where: { status: 'invited', OR: [{ userId: user.id }, { email: user.email.toLowerCase() }], business: live },
    include: { business: { select: { id: true, name: true, tradeName: true, publicKey: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const at = now();
  return {
    organisations: memberships
      .filter((member) => inForce(member, at) && inSpace(member.business, space) && reachesPublic(spaces, solutions, member.business.publicKey))
      .map((member) => ({ ...member.business, role: member.role, memberId: member.id })),
    // Invitations are shown wherever the person is: accepting one opens the
    // space of that organisation.
    invitations: invitations
      .filter((member) => !member.expiresAt || member.expiresAt > at)
      .map((member) => ({ id: member.id, role: member.role, organisation: member.business })),
  };
}

/**
 * The organisation a request is about, checked for `action`. Without the
 * header: the person's first organisation as owner, else their first one.
 * `optional`: answer null rather than 404 when the person has none at all.
 */
/**
 * R25-01 (2026-12-02): an organisation reaches only the modules of its public
 * (constants/finPublicModules.js). The permissions it is given back are those
 * of its role AND of its public, so its menu shows nothing it cannot open.
 */
export async function resolveOrganization(prisma, req, action, options = {}) {
  const ctx = await resolveMember(prisma, req, action, options);
  if (!ctx) return ctx;
  const publicKey = ctx.business.publicKey ?? null;
  // AE correctifs T12 (2026-12-20): an organisation that evolved from the auto-entrepreneur keeps its AE register and
  // report (« rapport/passeport AE avant date de transition »), whatever its new public.
  const keepsRegister = !modulesOf(publicKey).includes('smallbooks') && Boolean(await prisma.finBusinessStatusChange.findFirst({ where: { businessId: ctx.business.id, fromPublic: 'PUB-02' }, select: { id: true } }));
  // SRV-0165 (24/12): a module switched off by the platform (for this public or for all) is closed like a module of another public.
  const { switchedOff } = await import('./featureFlags.service.js');
  const off = new Set(await switchedOff(prisma, publicKey));
  const reachable = (name) => actionOpenToRole(name, publicKey, ctx.role) || (keepsRegister && ACTION_MODULE[name] === 'smallbooks' && ctx.permissions.includes(name));
  const open = (name) => reachable(name) && !off.has(ACTION_MODULE[name]);
  if (!reachable(action)) {
    throw new HttpError(403, 'This module is not part of this public', { reason: 'moduleNotForPublic', module: ACTION_MODULE[action], publicKey });
  }
  if (off.has(ACTION_MODULE[action])) throw new HttpError(403, 'This module is switched off for now', { reason: 'moduleSwitchedOff', module: ACTION_MODULE[action] });
  const modules = (keepsRegister ? [...modulesOf(publicKey), 'smallbooks'] : modulesOf(publicKey)).filter((m) => !off.has(m));
  return { ...ctx, permissions: ctx.permissions.filter(open), modules };
}

async function resolveMember(prisma, req, action, { optional = false } = {}) {
  let wanted = req.get?.(ORGANIZATION_HEADER) || null;
  // R24: an accounting firm working on a client's books from its own space.
  const firm = req.get?.(FIRM_HEADER) || null;
  if (firm) {
    const { firmOrganizationContext } = await import('./finAccountingFirm.service.js');
    return firmOrganizationContext(prisma, req.user, firm, wanted, action);
  }
  const find = (businessId) =>
    prisma.finOrganizationMember.findMany({
      where: { userId: req.user.id, status: 'active', ...(businessId ? { businessId } : {}), business: live },
      include: { business: true, mandates: true },
      orderBy: { createdAt: 'asc' },
    });
  let memberships = await find(wanted);
  // R29: the organisation kept from another window (another public) is not
  // this window's: the request is answered for this window's own, or none.
  if (wanted && memberships.length > 0 && !inPublic(memberships[0].business, requestPublic(req))) {
    wanted = null;
    memberships = await find(null);
  }
  // R22: only the organisations of the space the request comes from, and of
  // a space the person has opened. Another one answers 404, like a stranger's.
  const space = requestSpace(req);
  const spaces = await spacesOf(prisma, req.user);
  // R27: and, in the international space, of a solution the person has opened.
  const solutions = await solutionsOf(prisma, req.user, spaces);
  const publicKey = requestPublic(req);
  const usable = memberships.filter((member) => inForce(member) && inSpace(member.business, space) && inPublic(member.business, publicKey) && reachesPublic(spaces, solutions, member.business.publicKey));
  const member = usable.find((row) => row.role === 'owner') ?? usable[0];
  if (!member) {
    if (optional && !wanted) return null;
    throw new HttpError(404, wanted ? 'Organisation not found' : 'No business space for this account', { reason: wanted ? 'organisationNotFound' : 'noBusiness' });
  }
  if (!PERMISSIONS[action]?.includes(member.role)) {
    throw new HttpError(403, 'Your role does not allow this', { reason: 'roleForbidden', role: member.role });
  }
  if (MANDATED_ROLES.includes(member.role) && !mandateInForce(member.mandates, MANDATE_SCOPE_OF[action] ?? [])) {
    throw new HttpError(403, 'No mandate in force for this', { reason: 'mandateRequired' });
  }
  return { business: member.business, member, role: member.role, permissions: permissionsOf(member.role) };
}

/**
 * R45-B: what the account declared at registration (its professional identity and activity profile) about its own
 * organisation — used to prefill the organisation of its own public, never another one. Values the form gives win.
 */
async function declaredOf(prisma, user, publicKey) {
  if (!publicKey || PUBLIC_OF_ACCOUNT_TYPE[user.accountType] !== publicKey) return {};
  const identity = await prisma.userProIdentity.findUnique({ where: { userId: user.id } });
  if (!identity) return {};
  const p = identity.profile ?? {};
  const created = identity.companyCreated;
  return {
    taxId: created ? identity.taxId : null,
    statisticalId: created ? identity.statisticalId : null,
    tradeRegister: created ? identity.tradeRegister : null,
    activity: p.activityCode ?? null,
    wilaya: p.wilaya ?? null,
    taxRegime: ['ifu', 'bnc', 'irg', 'reel'].includes(p.taxRegime) ? p.taxRegime : null,
    // R45: the day the activity started (the G8, the IFU's first year).
    activityStartedAt: /^\d{4}-\d{2}-\d{2}$/.test(p.startedAt ?? '') ? new Date(`${p.startedAt}T00:00:00.000Z`) : null,
    // R45-E: the label Startup declared at registration runs on the company file.
    startupLabelAt: p.startupLabel && p.startupLabelAt ? new Date(`${p.startupLabelAt}T00:00:00.000Z`) : null,
    startupLabelRenewed: Boolean(p.startupLabel && p.startupLabelRenewed),
  };
}

/** A new organisation, its creator as owner, and the first journal line. */
export async function createOrganization(prisma, user, input, space = null) {
  // R25-01: without a public chosen, the one of the account type, when it
  // belongs to the space the organisation is made from.
  const own = PUBLIC_OF_ACCOUNT_TYPE[user.accountType] ?? null;
  const body = !input.publicKey && own && (!space || PUBLICS_OF_SPACE[space].includes(own)) ? { ...input, publicKey: own } : input;
  // R22: an organisation is created in the space it is made from, with one of
  // that space's publics (the international space has no default one), and
  // only in a space the person has opened.
  if (space && body.publicKey && !PUBLICS_OF_SPACE[space].includes(body.publicKey)) {
    throw new HttpError(422, 'This public belongs to another space', { reason: 'publicOtherSpace' });
  }
  if (space === 'international' && !body.publicKey) throw new HttpError(422, 'Choose the public of the organisation', { reason: 'publicRequired' });
  const spaces = await spacesOf(prisma, user);
  if (!spaces.includes(spaceOfPublic(body.publicKey))) {
    throw new HttpError(403, 'This space is not open for this account', { reason: 'spaceClosed', space: spaceOfPublic(body.publicKey) });
  }
  // R27: an international organisation only of a solution the account has opened.
  if (INTERNATIONAL_SOLUTIONS.includes(body.publicKey) && !(await solutionsOf(prisma, user, spaces)).includes(body.publicKey)) {
    throw new HttpError(403, 'This solution is not open for this account', { reason: 'solutionClosed', publicKey: body.publicKey });
  }
  // R60-69: a space opened by an invitation, or with a premium that ended, gives no organisation of one's own.
  if (needsPremium(user, body.publicKey)) throw new HttpError(403, 'Creating an organisation in this space is reserved to premium accounts', { reason: 'premiumRequired' });
  const known = await declaredOf(prisma, user, body.publicKey);
  // A field the form sends — even empty (null) — wins; only an absent one is taken from the declaration.
  const given = (key) => (body[key] !== undefined ? body[key] : known[key]) ?? null;
  return prisma.$transaction(async (tx) => {
    const business = await tx.finBusiness.create({
      data: {
        userId: user.id,
        name: body.name,
        tradeName: body.tradeName ?? null,
        publicKey: body.publicKey ?? null,
        legalForm: body.legalForm ?? null,
        taxId: given('taxId'),
        tradeRegister: given('tradeRegister'),
        statisticalId: given('statisticalId'),
        activity: given('activity'),
        sector: body.sector ?? null,
        wilaya: given('wilaya'),
        taxRegime: known.taxRegime ?? null,
        startupLabelAt: known.startupLabelAt ?? null,
        startupLabelRenewed: known.startupLabelRenewed ?? false,
        activityStartedAt: known.activityStartedAt ?? null,
        currency: body.currency,
        fiscalYearStartMonth: body.fiscalYearStartMonth ?? 1,
        source: 'declared',
        status: 'active',
      },
    });
    await tx.finOrganizationMember.create({
      data: { businessId: business.id, userId: user.id, email: user.email.toLowerCase(), role: 'owner', status: 'active', acceptedAt: now() },
    });
    await journal(tx, { businessId: business.id, actorId: user.id, action: 'organisation.created', objectType: 'organisation', objectId: business.id });
    return business;
  });
}

// ---- members ----------------------------------------------------------------

const memberView = (member) => ({
  id: member.id,
  // DATA-14, DATA-17 (2026-12-23): the account of the member, to name an owner or a validator of the project's work.
  userId: member.userId ?? null,
  email: member.email,
  name: member.user?.name ?? null,
  role: member.role,
  status: member.status,
  expiresAt: member.expiresAt,
  acceptedAt: member.acceptedAt,
  revokedAt: member.revokedAt,
  version: member.version,
  mandates: (member.mandates ?? []).map((mandate) => ({
    id: mandate.id,
    scope: mandate.scope,
    purpose: mandate.purpose,
    startsAt: mandate.startsAt,
    endsAt: mandate.endsAt,
    revokedAt: mandate.revokedAt,
  })),
});

export async function listMembers(prisma, businessId) {
  const members = await prisma.finOrganizationMember.findMany({
    where: { businessId },
    include: { user: { select: { name: true } }, mandates: { orderBy: { createdAt: 'desc' } } },
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
  });
  return members.map(memberView);
}

// 2026-12-20 (the client: « sans habilitation de comptable ni de cabinet » for the auto-entrepreneur).
const ROLES_OF_PUBLIC = { 'PUB-02': ['owner', 'finance_manager', 'collaborator', 'reader'] };
function assertRoleOfPublic(business, role) {
  const allowed = ROLES_OF_PUBLIC[business.publicKey];
  if (role && allowed && !allowed.includes(role)) throw new HttpError(422, 'This role does not exist for this public', { reason: 'roleNotForPublic', role });
}

export async function inviteMember(prisma, ctx, body) {
  assertRoleOfPublic(ctx.business, body.role);
  const email = body.email.trim().toLowerCase();
  const existing = await prisma.finOrganizationMember.findUnique({ where: { businessId_email: { businessId: ctx.business.id, email } } });
  if (existing && existing.status !== 'revoked') throw new HttpError(409, 'Already a member or invited', { reason: 'alreadyMember' });
  const account = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  return prisma.$transaction(async (tx) => {
    const data = { userId: account?.id ?? null, role: body.role, status: 'invited', invitedById: ctx.member.userId, expiresAt: body.expiresAt ?? null, acceptedAt: null, revokedAt: null };
    const member = existing
      ? await tx.finOrganizationMember.update({ where: { id: existing.id }, data: { ...data, version: { increment: 1 } } })
      : await tx.finOrganizationMember.create({ data: { ...data, businessId: ctx.business.id, email } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'member.invited', objectType: 'member', objectId: member.id, details: { email, role: body.role } });
    return memberView(member);
  });
}

async function ownMember(prisma, businessId, id) {
  const member = await prisma.finOrganizationMember.findFirst({ where: { id, businessId } });
  if (!member) throw new HttpError(404, 'Member not found', { reason: 'memberNotFound' });
  return member;
}

// The organisation always keeps one active owner: without one, nobody could
// manage its members again.
async function assertAnotherOwner(prisma, businessId, memberId) {
  const owners = await prisma.finOrganizationMember.count({ where: { businessId, role: 'owner', status: 'active', revokedAt: null, id: { not: memberId } } });
  if (owners === 0) throw new HttpError(422, 'The organisation keeps one owner', { reason: 'lastOwner' });
}

export async function updateMember(prisma, ctx, id, body, ifMatch) {
  const member = await ownMember(prisma, ctx.business.id, id);
  checkVersion(member, ifMatch);
  if (member.status === 'revoked') throw new HttpError(422, 'A revoked member is invited again, not changed', { reason: 'memberRevoked' });
  if (body.role !== member.role) assertRoleOfPublic(ctx.business, body.role);
  if (member.role === 'owner' && body.role && body.role !== 'owner') await assertAnotherOwner(prisma, ctx.business.id, member.id);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finOrganizationMember.update({
      where: { id: member.id },
      data: { ...(body.role ? { role: body.role } : {}), ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt } : {}), version: { increment: 1 } },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'member.updated', objectType: 'member', objectId: member.id, details: { from: member.role, to: updated.role, expiresAt: updated.expiresAt } });
    return memberView(updated);
  });
}

export async function revokeMember(prisma, ctx, id) {
  const member = await ownMember(prisma, ctx.business.id, id);
  if (member.status === 'revoked') return;
  if (member.role === 'owner') await assertAnotherOwner(prisma, ctx.business.id, member.id);
  await prisma.$transaction(async (tx) => {
    await tx.finOrganizationMember.update({ where: { id: member.id }, data: { status: 'revoked', revokedAt: now(), version: { increment: 1 } } });
    await tx.finOrganizationMandate.updateMany({ where: { memberId: member.id, revokedAt: null }, data: { revokedAt: now() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'member.revoked', objectType: 'member', objectId: member.id, details: { email: member.email } });
  });
}

/** The invited person answers. Only they can: the invitation names their e-mail. */
export async function answerInvitation(prisma, user, id, accept) {
  const member = await prisma.finOrganizationMember.findFirst({
    where: { id, status: 'invited', OR: [{ userId: user.id }, { email: user.email.toLowerCase() }], business: live },
    include: { business: { select: { publicKey: true } } },
  });
  if (!member || (member.expiresAt && member.expiresAt <= now())) throw new HttpError(404, 'Invitation not found', { reason: 'invitationNotFound' });
  // R22: joining an organisation opens its space for the person (they were
  // invited: this is not « opening another space » by choice, so not premium).
  // R27: an international organisation opens its solution (and its space).
  if (accept && INTERNATIONAL_SOLUTIONS.includes(member.business.publicKey)) await openSolution(prisma, user, member.business.publicKey, { free: true });
  else if (accept) await openSpace(prisma, user, spaceOfPublic(member.business.publicKey), { free: true });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finOrganizationMember.update({
      where: { id: member.id },
      data: accept ? { status: 'active', userId: user.id, acceptedAt: now(), version: { increment: 1 } } : { status: 'revoked', revokedAt: now(), version: { increment: 1 } },
    });
    await journal(tx, { businessId: member.businessId, actorId: user.id, action: accept ? 'member.accepted' : 'member.declined', objectType: 'member', objectId: member.id });
    return { id: updated.id, status: updated.status, organisationId: member.businessId, space: spaceOfPublic(member.business.publicKey) };
  });
}

// ---- mandates ---------------------------------------------------------------

export async function grantMandate(prisma, ctx, body) {
  const member = await ownMember(prisma, ctx.business.id, body.memberId);
  if (member.status === 'revoked') throw new HttpError(422, 'A revoked member cannot receive a mandate', { reason: 'memberRevoked' });
  return prisma.$transaction(async (tx) => {
    const mandate = await tx.finOrganizationMandate.create({
      data: { businessId: ctx.business.id, memberId: member.id, scope: body.scope, purpose: body.purpose, startsAt: body.startsAt ?? now(), endsAt: body.endsAt ?? null, grantedById: ctx.member.userId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'mandate.granted', objectType: 'mandate', objectId: mandate.id, details: { member: member.email, scope: body.scope, endsAt: mandate.endsAt } });
    return mandate;
  });
}

export async function revokeMandate(prisma, ctx, id) {
  const mandate = await prisma.finOrganizationMandate.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  if (mandate.revokedAt) return;
  await prisma.$transaction(async (tx) => {
    await tx.finOrganizationMandate.update({ where: { id }, data: { revokedAt: now() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'mandate.revoked', objectType: 'mandate', objectId: id });
  });
}

// ---- journal ----------------------------------------------------------------

export async function listJournal(prisma, businessId, { limit = 100 } = {}) {
  const rows = await prisma.finOrganizationJournal.findMany({
    where: { businessId },
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map((row) => ({ id: row.id, at: row.createdAt, actor: row.actor?.name ?? null, action: row.action, objectType: row.objectType, details: row.details }));
}

// ---- optimistic concurrency (If-Match, DEC-005) -----------------------------

/** `If-Match: <version>` (or `"<version>"`): refused with 412 when the object has moved on. */
export function checkVersion(row, ifMatch) {
  if (!ifMatch) return;
  const wanted = Number(String(ifMatch).replace(/^W\//, '').replace(/"/g, ''));
  if (!Number.isInteger(wanted) || wanted !== row.version) {
    throw new HttpError(412, 'Changed since you read it', { reason: 'versionMismatch', version: row.version });
  }
}

/**
 * complement 3: the context of a person on one of their own organisations, outside a request — used by the firm's
 * space to invoice its fees in its own books. Only an active owner or finance manager, and only for what the
 * organisation's public opens.
 */
export async function ownOrganizationContext(prisma, userId, businessId, action) {
  const member = await prisma.finOrganizationMember.findFirst({ where: { userId, businessId, status: 'active', role: { in: ['owner', 'finance_manager'] }, business: live }, include: { business: true, mandates: true } });
  if (!member) throw new HttpError(404, 'Organisation not found', { reason: 'organisationNotFound' });
  const publicKey = member.business.publicKey ?? null;
  if (!PERMISSIONS[action]?.includes(member.role) || !actionOpenToRole(action, publicKey, member.role)) throw new HttpError(403, 'Your role does not allow this', { reason: 'roleForbidden', role: member.role });
  return { business: member.business, member, role: member.role, permissions: permissionsOf(member.role).filter((name) => actionOpenToRole(name, publicKey, member.role)), modules: modulesOf(publicKey) };
}
