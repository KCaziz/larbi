/**
 * 2026-12-19 — the secrets the server must read back (the TOTP secret of the two-factor authentication, the secret
 * that signs a firm's webhooks) are stored encrypted (AES-256-GCM), never in clear. The key is SECRETS_KEY when it is
 * set, otherwise derived from JWT_SECRET. A value stored before this change (no « v1: » prefix) is read as it is and
 * encrypted at its next write.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

const PREFIX = 'v1:';
const derived = (secret, label) => createHmac('sha256', secret).update(label).digest();
const keys = () => {
  const list = [];
  if (env.secretsKey) list.push(derived(env.secretsKey, 'stored-secrets-v1'));
  list.push(derived(env.jwtSecret, 'stored-secrets-v1'));
  return list;
};

export function sealSecret(plain) {
  if (plain === null || plain === undefined) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys()[0], iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
}

export function openSecret(stored) {
  if (stored === null || stored === undefined) return stored;
  if (!String(stored).startsWith(PREFIX)) return stored;
  const raw = Buffer.from(String(stored).slice(PREFIX.length), 'base64url');
  const [iv, tag, data] = [raw.subarray(0, 12), raw.subarray(12, 28), raw.subarray(28)];
  for (const key of keys()) {
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    } catch {
      // the next key (SECRETS_KEY set after the value was stored)
    }
  }
  throw new Error('A stored secret cannot be decrypted (SECRETS_KEY or JWT_SECRET changed)');
}
