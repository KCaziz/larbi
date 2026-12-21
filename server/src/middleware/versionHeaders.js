// SRV-0007 / 0046 / 0080 / 0130 / 0206 (2026-12-23): optimistic locking the HTTP way.
// - A change (PUT / PATCH) whose body has a `version` field may carry the version it was read at in
//   `If-Match: "3"` instead (validateBody does it, only for a schema that has that field, so a route
//   that reads `If-Match` itself — the projects — is not touched). The existing check does the rest:
//   an older version is refused with a 409.
// - An answer that is one object carrying a `version` (itself, or alone inside a wrapper such as
//   `{ action: {...} }`) also says it in an `ETag` header, so a client can send it back as `If-Match`.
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

export function versionHeaders(req, res, next) {
  delete req.headers['if-none-match'];
  const json = res.json.bind(res);
  res.json = (body) => {
    const version = versionOfAnswer(body);
    if (version !== null && !res.getHeader('ETag')) res.set('ETag', `"${version}"`);
    return json(body);
  };
  next();
}
