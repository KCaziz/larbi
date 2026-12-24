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

// R60-9 (SRV-0013, 0153, 0202): the files of the vault, receipts and proofs are kept encrypted on the disk — « FNC1 » + iv +
// tag + data, with the same key as the stored secrets. A file stored before has no « FNC1 » at its start (no PDF or image
// begins with it) and is read as it is.
const FILE_MAGIC = Buffer.from('FNC1');
export const isSealedFile = (head) => Buffer.isBuffer(head) && head.length >= 4 && head.subarray(0, 4).equals(FILE_MAGIC);

export function sealBytes(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys()[0], iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([FILE_MAGIC, iv, cipher.getAuthTag(), data]);
}

export function openBytes(stored) {
  if (!isSealedFile(stored)) return stored;
  const [iv, tag, data] = [stored.subarray(4, 16), stored.subarray(16, 32), stored.subarray(32)];
  for (const key of keys()) {
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]);
    } catch {
      // the next key
    }
  }
  throw new Error('A stored file cannot be decrypted (SECRETS_KEY or JWT_SECRET changed)');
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

/**
 * SRV-0099, 0124, 0148, 0117 (24/12): a stored value to write again — kept in clear (stored before the encryption), or
 * readable only with the old key (SECRETS_KEY set since): sealing it again puts it under the current key (rotation).
 */
export function needsReseal(stored) {
  if (stored === null || stored === undefined || stored === '') return false;
  if (!String(stored).startsWith(PREFIX)) return true;
  const raw = Buffer.from(String(stored).slice(PREFIX.length), 'base64url');
  const [iv, tag, data] = [raw.subarray(0, 12), raw.subarray(12, 28), raw.subarray(28)];
  try {
    const decipher = createDecipheriv('aes-256-gcm', keys()[0], iv);
    decipher.setAuthTag(tag);
    Buffer.concat([decipher.update(data), decipher.final()]);
    return false;
  } catch {
    return true;
  }
}

// SRV-0013 / SRV-0202 (24/12): videos are encrypted too, and still read by ranges (seeking in a lesson). AES-256-CTR is
// seekable: the block of byte n is deciphered from the counter IV + floor(n / 16), so a range never needs the bytes before
// it. Layout: « FNV1 » + IV (16) + key tag (8, which key sealed it) + data, the same length as the clear file. The
// integrity of the whole file is checked once, at the upload (its SHA-256 fingerprint is kept by the caller when needed).
const STREAM_MAGIC = Buffer.from('FNV1');
export const STREAM_HEADER = 28;
export const isStreamSealed = (head) => Buffer.isBuffer(head) && head.length >= 4 && head.subarray(0, 4).equals(STREAM_MAGIC);
const keyTag = (key, iv) => createHmac('sha256', key).update(iv).digest().subarray(0, 8);

/** A cipher that seals a stream; push `header` first. */
export function streamSealer() {
  const iv = randomBytes(16);
  const key = keys()[0];
  return { header: Buffer.concat([STREAM_MAGIC, iv, keyTag(key, iv)]), cipher: createCipheriv('aes-256-ctr', key, iv) };
}

/** A decipher positioned at byte `start` of the clear content, and how many leading bytes of its first block to drop. */
export function streamOpener(header, start = 0) {
  const iv = header.subarray(4, 20);
  const tag = header.subarray(20, 28);
  const key = keys().find((k) => keyTag(k, iv).equals(tag));
  if (!key) throw new Error('A stored video cannot be decrypted (SECRETS_KEY or JWT_SECRET changed)');
  const block = Math.floor(start / 16);
  const counter = Buffer.from(iv);
  // Adds `block` to the 128-bit big-endian counter.
  let carry = BigInt(block);
  for (let i = 15; i >= 0 && carry > 0n; i -= 1) {
    const sum = BigInt(counter[i]) + (carry & 0xffn);
    counter[i] = Number(sum & 0xffn);
    carry = (carry >> 8n) + (sum >> 8n);
  }
  return { decipher: createDecipheriv('aes-256-ctr', key, counter), skip: start % 16, offset: STREAM_HEADER + block * 16 };
}
