import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { mailAvailable, sendMail } from './mail.service.js';
import { revokeOtherSessions } from './session.service.js';

// R36 (2026-12-06), the client: « le mot de passe oublié ne marche pas encore ». It was a placeholder
// page. Now: the person gives an e-mail address; if an account has it, a link valid one hour is sent.
//
// The link carries a signed token `<userId>.<expiry>.<signature>`: HMAC-SHA256 (key derived from
// JWT_SECRET) of the user id, the expiry AND a fingerprint of the CURRENT password hash. Nothing is
// stored, and the link is single-use: once the password is changed, the fingerprint no longer matches
// and every link sent before stops working. A reset ends every open session (whoever knew the old
// password is signed out).
//
// The answer of the request never says whether the address has an account (no way to discover who
// is registered), and an address can be mailed at most once every few minutes.
export const RESET_TTL_SECONDS = 60 * 60;
const RESEND_DELAY_MS = 3 * 60 * 1000;
const KEY = createHmac('sha256', env.jwtSecret).update('password-reset-v1').digest();
const fingerprint = (passwordHash) => createHash('sha256').update(String(passwordHash)).digest('base64url').slice(0, 16);
const sign = (id, expiry, passwordHash) => createHmac('sha256', KEY).update(`${id}.${expiry}.${fingerprint(passwordHash)}`).digest('base64url');

// In memory: the last mail sent per address (one process on the host; a restart only resets the delay).
const lastSent = new Map();

export function makeResetToken(user, now = Date.now()) {
  const expiry = Math.floor(now / 1000) + RESET_TTL_SECONDS;
  return `${user.id}.${expiry}.${sign(user.id, expiry, user.passwordHash)}`;
}

/** The account the token is for, or null for anything not valid, expired or already used. */
export async function userOfResetToken(prisma, token) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return null;
  const [id, expiryText, signature] = parts;
  const expiry = Number(expiryText);
  if (!id || id.length > 64 || !Number.isInteger(expiry) || expiry < Math.floor(Date.now() / 1000)) return null;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, passwordHash: true } });
  if (!user) return null;
  const expected = Buffer.from(sign(id, expiry, user.passwordHash));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected) ? user : null;
}

const TEXTS = {
  fr: {
    subject: 'Réinitialiser votre mot de passe FINCLUDIA',
    body: (url) =>
      `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure, une seule fois) :\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe ne change pas.`,
  },
  en: {
    subject: 'Reset your FINCLUDIA password',
    body: (url) => `Hello,\n\nTo choose a new password, open this link (valid for 1 hour, once):\n${url}\n\nIf you did not ask for this, ignore this message: your password does not change.`,
  },
  ar: {
    subject: 'إعادة تعيين كلمة مرور FINCLUDIA',
    body: (url) => `مرحبًا،\n\nلاختيار كلمة مرور جديدة، افتح هذا الرابط (صالح لمدة ساعة واحدة، لمرة واحدة):\n${url}\n\nإذا لم تطلب ذلك، تجاهل هذه الرسالة: كلمة مرورك لا تتغير.`,
  },
};

/**
 * Asks for a reset link. Returns { available }: false when the server cannot send mails (said on the
 * page instead of pretending); otherwise true, whether or not the address has an account.
 */
export async function requestReset(prisma, email, locale = 'fr') {
  if (!mailAvailable()) return { available: false };
  const address = String(email).trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: address }, select: { id: true, email: true, passwordHash: true } });
  if (!user) return { available: true };
  const last = lastSent.get(address) ?? 0;
  if (Date.now() - last < RESEND_DELAY_MS) return { available: true };
  lastSent.set(address, Date.now());
  const lang = TEXTS[locale] ? locale : 'fr';
  const prefix = lang === 'fr' ? '' : `/${lang}`;
  const url = `${env.publicUrl}${prefix}/reinitialiser-mot-de-passe?token=${encodeURIComponent(makeResetToken(user))}`;
  await sendMail({ to: user.email, subject: TEXTS[lang].subject, text: TEXTS[lang].body(url), lang });
  return { available: true };
}

/** Sets the new password; false when the link is not (or no longer) valid. */
export async function resetPassword(prisma, token, password, bcryptCost) {
  const user = await userOfResetToken(prisma, token);
  if (!user) return false;
  const passwordHash = await bcrypt.hash(password, bcryptCost);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  await revokeOtherSessions(prisma, user.id, null);
  lastSent.delete(user.email);
  return true;
}

// Tests only: forget the per-address delay.
export const _resetDelays = () => lastSent.clear();
