// complement 3, espace cabinet (« MFA des collaborateurs »): one-time codes of RFC 6238 (TOTP, HMAC-SHA1, 30 s,
// 6 digits), the ones every authenticator app reads. Written on node:crypto alone: no dependency for 40 lines.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text) {
  const clean = String(text).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new secret of 160 bits, in base32. */
export const newSecret = () => base32Encode(randomBytes(20));

/** The code of a secret at a time step (counter = floor(seconds / 30)). */
export function totpAt(secret, counter) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', base32Decode(secret)).update(message).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

/** True when the code is the one of now, or of the step before or after (a clock 30 s off still works). */
export function verifyTotp(secret, code, now = Date.now()) {
  if (!secret || !/^\d{6}$/.test(String(code ?? ''))) return false;
  const counter = Math.floor(now / 30_000);
  const given = Buffer.from(String(code));
  return [-1, 0, 1].some((d) => timingSafeEqual(Buffer.from(totpAt(secret, counter + d)), given));
}

/** SRV-0138 (2026-12-24): the 30-second step a valid code belongs to, or null — to refuse a code used twice. */
export function totpStep(secret, code, now = Date.now()) {
  if (!secret || !/^\d{6}$/.test(String(code ?? ''))) return null;
  const counter = Math.floor(now / 30_000);
  const given = Buffer.from(String(code));
  for (const d of [-1, 0, 1]) if (timingSafeEqual(Buffer.from(totpAt(secret, counter + d)), given)) return counter + d;
  return null;
}

/**
 * A one-time code is used once: the step of the last accepted code is kept on the account, and a code of that step or
 * an earlier one is refused, even within its 90 seconds. The write is conditional, so two requests with the same code
 * cannot both pass.
 */
export async function consumeTotp(prisma, userId, secret, code, now = Date.now()) {
  const step = totpStep(secret, code, now);
  if (step === null) return false;
  const { count } = await prisma.user.updateMany({ where: { id: userId, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] }, data: { mfaLastStep: step } });
  return count === 1;
}

/** The otpauth:// link an authenticator app reads (typed or scanned). */
export const otpauthUri = (secret, account, issuer = 'FINCLUDIA') => `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
