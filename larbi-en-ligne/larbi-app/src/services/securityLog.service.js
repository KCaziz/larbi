import { sendMail } from './mail.service.js';

/**
 * R56-12 — ECR-0015 « Paramètres et sécurité ». « Traçabilité réglages » and « Modification sécurité : e-mail de confirmation ».
 *   - every security-relevant act on the account is written down (what and when, never a network address);
 *   - the acts that could be someone else's are also confirmed by e-mail to the address of the account, so the person learns of
 *     them: a new password, two-factor turned on or off, a new e-mail (the OLD address is told), sessions closed;
 *   - the mail is best effort: a mailbox that is down never blocks the change it reports.
 */
export const SECURITY_KINDS = ['login', 'passwordChanged', 'mfaEnabled', 'mfaDisabled', 'emailChanged', 'sessionsClosed', 'dataExported'];
const NOTIFIED = {
  passwordChanged: ['Votre mot de passe FINCLUDIA a été modifié', 'Your FINCLUDIA password was changed'],
  mfaEnabled: ["La double authentification de votre compte FINCLUDIA a été activée", 'Two-factor sign-in was turned on for your FINCLUDIA account'],
  mfaDisabled: ["La double authentification de votre compte FINCLUDIA a été désactivée", 'Two-factor sign-in was turned off for your FINCLUDIA account'],
  emailChanged: ["L'adresse e-mail de votre compte FINCLUDIA a été modifiée", 'The e-mail address of your FINCLUDIA account was changed'],
  sessionsClosed: ['Des sessions de votre compte FINCLUDIA ont été fermées', 'Sessions of your FINCLUDIA account were closed'],
};

export async function recordSecurity(prisma, userId, kind) {
  await prisma.securityEvent.create({ data: { userId, kind } });
}

/** Writes the event and, for the acts that call for it, tells the person by e-mail. `to` is the address to tell (default: the account's). */
export async function secured(prisma, user, kind, { to = user.email } = {}) {
  await recordSecurity(prisma, user.id, kind);
  const text = NOTIFIED[kind];
  if (!text) return;
  await sendMail({
    to,
    subject: `FINCLUDIA · ${text[0]}`,
    text: `${text[0]}.\n\nSi ce n'est pas vous, changez votre mot de passe sans attendre et fermez les autres sessions depuis Paramètres et sécurité.\n\n${text[1]}.\nIf this was not you, change your password right away and close the other sessions from Settings and security.`,
  }).catch(() => null);
}

const FIN_TEXTS = ['finPrivacy', 'finNoAdvice'];

/** What the « Paramètres et sécurité » screen shows beyond the account: the journal, the consents given, the profile to complete. */
export async function securityOverview(prisma, user) {
  const [events, finConsents, regwatch, subscriber, memberships] = await Promise.all([
    prisma.securityEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.finConsent.findMany({ where: { userId: user.id, textKey: { in: FIN_TEXTS } }, orderBy: { acceptedAt: 'desc' }, take: 50 }),
    prisma.consentEvent.findMany({ where: { channel: 'regwatch', subjectId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.newsletterSubscriber.findFirst({ where: { email: user.email }, select: { id: true } }),
    prisma.finOrganizationMember.findMany({
      where: { userId: user.id, status: 'active', business: { archivedAt: null, deletedAt: null } },
      include: { business: { select: { id: true, name: true, tradeName: true, currency: true, timezone: true } } },
      orderBy: { createdAt: 'asc' },
      take: 50,
    }),
  ]);
  const newsletter = subscriber ? await prisma.consentEvent.findMany({ where: { channel: 'newsletter', subjectId: subscriber.id }, orderBy: { createdAt: 'desc' }, take: 50 }) : [];
  const history = [
    ...finConsents.map((c) => ({ canal: 'compte', texte: c.textKey, version: c.version, type: 'given', date: c.acceptedAt })),
    ...regwatch.map((c) => ({ canal: 'veille', type: c.kind, date: c.createdAt })),
    ...newsletter.map((c) => ({ canal: 'lettre', type: c.kind, date: c.createdAt })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  const missing = [!user.firstName && 'firstName', !user.lastName && 'lastName'].filter(Boolean);
  return {
    compte: { email: user.email, mfa: Boolean(user.mfaEnabledAt), mfaDepuis: user.mfaEnabledAt ?? null },
    profilIncomplet: missing,
    // The organisations the account works in, with the currency and the time zone each one runs on; only an owner changes them.
    organisations: memberships.map((m) => ({ id: m.business.id, nom: m.business.tradeName || m.business.name, devise: m.business.currency, fuseau: m.business.timezone, role: m.role, peutModifier: m.role === 'owner' })),
    journal: events.map((e) => ({ id: e.id, type: e.kind, date: e.createdAt })),
    consentements: history.slice(0, 100),
  };
}
