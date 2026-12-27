import { createHash } from 'node:crypto';
// SRV-0007 / 0046 / 0080 / 0130 / 0206 (2026-12-23): optimistic locking the HTTP way.
// - A change (PUT / PATCH) whose body has a `version` field may carry the version it was read at in
//   `If-Match: "3"` instead (validateBody does it, only for a schema that has that field, so a route
//   that reads `If-Match` itself — the projects — is not touched). The existing check does the rest:
//   an older version is refused with a 409.
// - An answer that is one object carrying a `version` (itself, or alone inside a wrapper such as
//   `{ action: {...} }`) also says it in an `ETag` header, so a client can send it back as `If-Match`.
// - A list (an array, or a wrapper holding one array and no version) carries a weak `ETag` of its content, so a client
//   can tell that two reads of the same list are the same (SRV-0007, 2026-12-24). Lists are not edited with it: each
//   item has its own version.
// The API never answers 304: its answers belong to one person at one moment (see app.js), so a
// conditional read is never honoured.

const versionOf = (value) => (value && typeof value === 'object' && Number.isInteger(value.version) && value.version >= 0 ? value.version : null);

export function versionOfAnswer(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const own = versionOf(body);
  if (own !== null) return own;
  const inner = Object.values(body).filter((value) => value && typeof value === 'object' && !Array.isArray(value));
  return inner.length === 1 ? versionOf(inner[0]) : null;
}

const LIST_ETAG_MAX_BYTES = 2_000_000;

/** A weak tag of a list answer; null when the answer is not a list or is too large to be worth hashing. */
export function listTag(body) {
  const arrays = Array.isArray(body) ? [body] : body && typeof body === 'object' ? Object.values(body).filter((value) => Array.isArray(value)) : [];
  if (arrays.length !== 1) return null;
  const text = JSON.stringify(body);
  if (text.length > LIST_ETAG_MAX_BYTES) return null;
  return `W/"${createHash('sha1').update(text).digest('hex').slice(0, 16)}"`;
}

export function versionHeaders(req, res, next) {
  delete req.headers['if-none-match'];
  const json = res.json.bind(res);
  res.json = (body) => {
    const version = versionOfAnswer(body);
    if (!res.getHeader('ETag')) {
      if (version !== null) res.set('ETag', `"${version}"`);
      else if (req.method === 'GET') {
        const tag = listTag(body);
        if (tag) res.set('ETag', tag);
      }
    }
    return json(body);
  };
  next();
}
