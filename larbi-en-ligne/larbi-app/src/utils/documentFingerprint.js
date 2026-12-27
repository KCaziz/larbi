import { createHash } from 'node:crypto';

/**
 * RGL-0023 (24/12) — the fingerprint of a business document's content (the same one the signature module signs): who,
 * what, when, the amounts and the lines. A change to any of them gives another fingerprint.
 */
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

export function documentFingerprint(d, lines = d.lines ?? []) {
  const content = {
    id: d.id,
    business: d.businessId,
    kind: d.kind,
    docType: d.docType,
    number: d.number,
    label: d.label,
    contact: d.contactId,
    issuedAt: day(d.issuedAt),
    dueAt: day(d.dueAt),
    validUntil: day(d.validUntil),
    amountExcl: d.amountExcl,
    taxAmount: d.taxAmount,
    currency: d.currency,
    lines: [...lines].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((l) => [l.label, l.quantity, l.unitPrice, l.amount]),
  };
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}
