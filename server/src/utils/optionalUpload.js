import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { HttpError } from './httpError.js';
import { discardTemp, ingestUpload, pathForKey, removeStored } from '../services/storage.service.js';

// The fields of a multipart request, checked by a schema, and the file of the request when there is one (the report needs
// it, the rest may go without): content sniffed, sha256 computed. Shared by the auditors' space (F2) and the trade partners (F3).
export function fields(schema, body) {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) throw new HttpError(422, 'Validation failed', { reason: 'validation', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  return parsed.data;
}

/** The file of the request when there is one (the report needs it, the rest may go without): content sniffed, sha256 computed. */
export async function withOptionalFile(req, before, work) {
  let ready;
  try {
    ready = await before();
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  if (!req.file) return work(ready, null, null);
  const stored = await ingestUpload(req.file, ['image', 'document']);
  const sha256 = createHash('sha256').update(await readFile(pathForKey(stored.storageKey))).digest('hex');
  try {
    return await work(ready, stored, sha256);
  } catch (err) {
    await removeStored([stored.storageKey]);
    throw err;
  }
}
