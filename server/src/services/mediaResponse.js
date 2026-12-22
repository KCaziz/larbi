import { MEDIA_KIND } from '../constants/elearning.js';
import { promises as fs } from 'node:fs';
import { isSealedFile } from '../utils/secretBox.js';
import { pathForKey, readStored } from './storage.service.js';

// Streams a stored file to the client (Range requests supported, so videos can
// be seeked). CALLERS MUST HAVE CHECKED PERMISSIONS FIRST: this function only
// sends. Shared by the admin preview and the learner routes.
//
// Headers: the type comes from our own database (sniffed at upload), documents
// are forced to download, and the CSP/sandbox stops any embedded content from
// running scripts even if a browser tried to render it.
async function isSealed(file) {
  const handle = await fs.open(file, 'r');
  try {
    const head = Buffer.alloc(4);
    await handle.read(head, 0, 4, 0);
    return isSealedFile(head);
  } finally {
    await handle.close();
  }
}

export function sendStoredMedia(res, media, { cache = 'private, no-store' } = {}) {
  const asAttachment = media.kind === MEDIA_KIND.DOCUMENT;
  const headers = {
    'Content-Type': media.mimeType,
    'Content-Disposition': `${asAttachment ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
    'Cache-Control': cache,
    'Content-Security-Policy': "default-src 'none'; sandbox",
  };
  // R60-9: a file stored encrypted is decrypted in memory and sent whole (documents and images: no range needed).
  isSealed(pathForKey(media.storageKey)).then(
    async (sealed) => {
      if (!sealed) return sendPlain(res, media, headers);
      try {
        res.set(headers).send(await readStored(media.storageKey));
      } catch {
        if (!res.headersSent) res.status(404).json({ error: { message: 'File not found' } });
      }
    },
    () => {
      if (!res.headersSent) res.status(404).json({ error: { message: 'File not found' } });
    },
  );
}

function sendPlain(res, media, headers) {
  res.sendFile(
    pathForKey(media.storageKey),
    {
      headers,
    },
    (err) => {
      if (!err || res.headersSent) return;
      // An impossible Range is the client's mistake (416 + the real size), not a missing file.
      if (err.status === 416) {
        return res.status(416).set(err.headers ?? {}).json({ error: { message: 'Range not satisfiable' } });
      }
      res.status(404).json({ error: { message: 'File not found' } });
    },
  );
}
