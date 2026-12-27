import { randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { fileTypeFromFile } from 'file-type';
import { env } from '../config/env.js';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { STREAM_HEADER, isStreamSealed, openBytes, sealBytes, streamOpener, streamSealer } from '../utils/secretBox.js';
import { HttpError } from '../utils/httpError.js';
import { scanFile } from '../utils/antivirus.js';

// Private media storage (shared by the CMS: formations now, articles later).
//
// Security model:
// - The real file type is sniffed from the file CONTENT. The client-supplied
//   name / Content-Type are never trusted.
// - The stored name is random and its extension comes from the sniffed type,
//   so a hostile file name can neither traverse directories nor smuggle an
//   executable extension.
// - Files live in storageDir, which is not served statically. They are only
//   reachable through authorised API routes.
// - SVG and HTML are deliberately NOT allowed (script execution vector).

export const PRIVATE_DIR = path.join(env.storageDir, 'private');
export const TMP_DIR = path.join(env.storageDir, 'tmp');
mkdirSync(PRIVATE_DIR, { recursive: true });
mkdirSync(TMP_DIR, { recursive: true });

const ALLOWED_TYPES = {
  'image/jpeg': { kind: 'image', ext: 'jpg' },
  'image/png': { kind: 'image', ext: 'png' },
  'image/webp': { kind: 'image', ext: 'webp' },
  'application/pdf': { kind: 'document', ext: 'pdf' },
  'video/mp4': { kind: 'video', ext: 'mp4' },
  'video/webm': { kind: 'video', ext: 'webm' },
};

const MAX_BYTES = {
  image: env.maxImageBytes,
  document: env.maxDocumentBytes,
  video: env.maxVideoBytes,
};

const KEY_PATTERN = /^[a-f0-9]{32}\.[a-z0-9]{2,4}$/;

export function cleanOriginalName(name) {
  return (
    path
      .basename(String(name ?? 'file'))
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, 200) || 'file'
  );
}

export async function discardTemp(file) {
  if (file?.path) await fs.unlink(file.path).catch(() => {});
}

// Validates an uploaded temp file and moves it into private storage.
// `allowedKinds` restricts what this particular endpoint accepts.
// Everything but the CMS's public images and documents (`sealed: false`) is written encrypted. SRV-0013 / SRV-0202: a video
// is always encrypted, by a seekable stream cipher (it is read by ranges), whatever `sealed` says.
export async function ingestUpload(file, allowedKinds, { sealed = true } = {}) {
  if (!file) throw new HttpError(400, 'No file received');
  try {
    const sniffed = await fileTypeFromFile(file.path);
    const type = sniffed && ALLOWED_TYPES[sniffed.mime];
    if (!type || !allowedKinds.includes(type.kind)) {
      throw new HttpError(415, 'Unsupported file type');
    }
    if (file.size > MAX_BYTES[type.kind]) {
      throw new HttpError(413, 'File too large');
    }

    // SRV-0153 / 0202: a file the antivirus finds infected is refused and never written; without a scanner it is « unscanned ».
    if ((await scanFile(file.path)) === 'infected') throw new HttpError(422, 'File refused by the antivirus', { reason: 'infected' });

    const storageKey = `${randomBytes(16).toString('hex')}.${type.ext}`;
    if (type.kind === 'video') {
      await sealVideo(file.path, path.join(PRIVATE_DIR, storageKey));
      await discardTemp(file);
    } else if (sealed) {
      await fs.writeFile(path.join(PRIVATE_DIR, storageKey), sealBytes(await fs.readFile(file.path)));
      await discardTemp(file);
    } else {
      await fs.rename(file.path, path.join(PRIVATE_DIR, storageKey));
    }
    return {
      kind: type.kind,
      mimeType: sniffed.mime,
      storageKey,
      sizeBytes: file.size,
      originalName: cleanOriginalName(file.originalname),
    };
  } catch (err) {
    await discardTemp(file);
    throw err;
  }
}

/** SRV-0013: writes a video encrypted, streamed (a lesson video may be large). */
async function sealVideo(from, to) {
  const { header, cipher } = streamSealer();
  const out = createWriteStream(to);
  out.write(header);
  await pipeline(createReadStream(from), cipher, out);
}

/** SRV-0013: a range [start, end] of a stored encrypted video, deciphered as it is read. */
export function openVideoRange(file, header, start, end) {
  const { decipher, skip, offset } = streamOpener(header, start);
  const source = createReadStream(file, { start: offset, end: STREAM_HEADER + end });
  let toSkip = skip;
  // The range starts inside a 16-byte block: its first bytes are deciphered, then dropped.
  const drop = new Transform({
    transform(chunk, _enc, done) {
      if (toSkip >= chunk.length) {
        toSkip -= chunk.length;
        return done();
      }
      const rest = toSkip ? chunk.subarray(toSkip) : chunk;
      toSkip = 0;
      done(null, rest);
    },
  });
  source.on('error', (err) => drop.destroy(err));
  return source.pipe(decipher).pipe(drop);
}

export function pathForKey(storageKey) {
  if (!KEY_PATTERN.test(storageKey)) throw new HttpError(500, 'Invalid storage key');
  return path.join(PRIVATE_DIR, storageKey);
}

/** The content of a stored file, decrypted when it was stored encrypted. */
// 2026-12-24 (SRV-0020): a file built by the server (an export) is kept encrypted like the files people deposit.
export async function storeBytes(buffer, ext = 'csv') {
  const storageKey = `${randomBytes(16).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(PRIVATE_DIR, storageKey), sealBytes(buffer));
  return storageKey;
}

export async function readStored(storageKey) {
  const stored = await fs.readFile(pathForKey(storageKey));
  if (isStreamSealed(stored)) {
    const { decipher } = streamOpener(stored.subarray(0, STREAM_HEADER), 0);
    return Buffer.concat([decipher.update(stored.subarray(STREAM_HEADER)), decipher.final()]);
  }
  return openBytes(stored);
}

// Best effort: a missing file must never break a database operation.
export async function removeStored(storageKeys) {
  await Promise.all(
    storageKeys.filter((k) => KEY_PATTERN.test(k)).map((k) => fs.unlink(path.join(PRIVATE_DIR, k)).catch(() => {})),
  );
}
