import { MEDIA_KIND } from '../constants/elearning.js';
import { promises as fs } from 'node:fs';
import { STREAM_HEADER, isSealedFile, isStreamSealed } from '../utils/secretBox.js';
import { openVideoRange, pathForKey, readStored } from './storage.service.js';

// Streams a stored file to the client (Range requests supported, so videos can
// be seeked). CALLERS MUST HAVE CHECKED PERMISSIONS FIRST: this function only
// sends. Shared by the admin preview and the learner routes.
//
// Headers: the type comes from our own database (sniffed at upload), documents
// are forced to download, and the CSP/sandbox stops any embedded content from
// running scripts even if a browser tried to render it.
async function sealing(file) {
  const handle = await fs.open(file, 'r');
  try {
    const head = Buffer.alloc(STREAM_HEADER);
    await handle.read(head, 0, STREAM_HEADER, 0);
    const { size, mtimeMs } = await handle.stat();
    if (isStreamSealed(head)) return { kind: 'stream', head, size: size - STREAM_HEADER, etag: `W/"${(size - STREAM_HEADER).toString(16)}-${Math.floor(mtimeMs).toString(16)}"` };
    return { kind: isSealedFile(head) ? 'whole' : 'plain' };
  } finally {
    await handle.close();
  }
}

/** SRV-0013 / SRV-0202: an encrypted video, sent whole or by the range the player asks, deciphered as it goes. */
function sendStream(res, media, headers, { head, size, etag }) {
  const file = pathForKey(media.storageKey);
  const asked = res.req?.headers?.range;
  res.set({ ...headers, 'Accept-Ranges': 'bytes', ETag: etag });
  if (res.req?.headers?.['if-none-match'] === etag) return res.status(304).end();
  let start = 0;
  let end = size - 1;
  if (asked) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(asked).trim());
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        start = Number(m[1]);
        end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      } else {
        start = Math.max(0, size - Number(m[2]));
      }
    }
    if (!m || start > end || start >= size) return res.status(416).set('Content-Range', `bytes */${size}`).json({ error: { message: 'Range not satisfiable' } });
    res.status(206).set('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  res.set('Content-Length', String(end - start + 1));
  if (size === 0) return res.end();
  const stream = openVideoRange(file, head, start, end);
  stream.on('error', () => (res.headersSent ? res.destroy() : res.status(404).json({ error: { message: 'File not found' } })));
  stream.pipe(res);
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
  sealing(pathForKey(media.storageKey)).then(
    async (state) => {
      if (state.kind === 'stream') return sendStream(res, media, headers, state);
      if (state.kind === 'plain') return sendPlain(res, media, headers);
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
