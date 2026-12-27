import { createHash } from 'node:crypto';

/**
 * plan.txt lot L2, decision D6 (2026-12-24): the bank messages a company receives from its bank, imported as text. The file
 * is kept with its hash (the same message is never imported twice) and the key fields of five formats are read:
 * MT700 (documentary credit issued), MT707 (its amendment), MT760 (guarantee issued), MT767 (its amendment) and pacs.008
 * (customer credit transfer). Every other message is attached as a piece and its fields entered by hand.
 * Nothing is sent to a bank: reading a message is not acting on it. Amounts come out in minor units, like the application.
 */
export const MESSAGE_FORMATS = ['MT700', 'MT707', 'MT734', 'MT754', 'MT4xx', 'MT760', 'MT767', 'MT765', 'MT769', 'pacs.008', 'pacs.009', 'csv', 'other'];
export const PARSED_FORMATS = ['MT700', 'MT707', 'MT760', 'MT767', 'pacs.008'];

export const normalise = (text) => String(text ?? '').replace(/\r\n?/g, '\n').trim();
export const sha256Of = (text) => createHash('sha256').update(normalise(text), 'utf8').digest('hex');

/** The format of a message: its MT number in block 2, or the ISO 20022 namespace. */
export function detectFormat(text) {
  const t = normalise(text);
  const iso = t.match(/urn:iso:std:iso:20022:tech:xsd:(pacs\.00[89])/);
  if (iso) return iso[1];
  if (/<FIToFICstmrCdtTrf>/.test(t)) return 'pacs.008';
  const block2 = t.match(/\{2:[IO](\d{3})/);
  const mt = block2?.[1] ?? null;
  if (!mt) return null;
  if (['700', '707', '734', '754', '760', '767', '765', '769'].includes(mt)) return `MT${mt}`;
  if (mt.startsWith('4')) return 'MT4xx';
  return 'other';
}

/** The tags of block 4 of an MT message: { '20': '…', '32B': '…' } (the first occurrence of each). */
export function mtTags(text) {
  const t = normalise(text);
  const start = t.indexOf('{4:');
  const body = start >= 0 ? t.slice(start + 3) : t;
  const tags = {};
  const re = /(?:^|\n):(\d{2}[A-Z]?):([\s\S]*?)(?=\n:\d{2}[A-Z]?:|\n-\}|$)/g;
  let m;
  while ((m = re.exec(body))) if (!(m[1] in tags)) tags[m[1]] = m[2].trim();
  return tags;
}

// « EUR10000,50 » → { currency: 'EUR', amount: 1000050 } (minor units).
export function mtAmount(value) {
  const m = String(value ?? '').match(/^([A-Z]{3})\s*([\d.,]+)/);
  if (!m) return null;
  const major = Number(m[2].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(major) ? { currency: m[1], amount: Math.round(major * 100) } : null;
}

// « 270630 » (YYMMDD) → '2027-06-30'.
export function mtDate(value) {
  const m = String(value ?? '').match(/^(\d{2})(\d{2})(\d{2})/);
  return m ? `20${m[1]}-${m[2]}-${m[3]}` : null;
}

const firstLine = (v) => (v ? String(v).split('\n')[0].trim() : null);
const xml = (t, tag) => t.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`))?.[1]?.trim() ?? null;

/** The key fields of a message, or {} for a format read by hand. */
export function parseMessage(format, text) {
  const t = normalise(text);
  if (format === 'pacs.008' || format === 'pacs.009') {
    const amt = t.match(/<IntrBkSttlmAmt\s+Ccy="([A-Z]{3})">([\d.]+)<\/IntrBkSttlmAmt>/);
    return {
      reference: xml(t, 'MsgId'), endToEnd: xml(t, 'EndToEndId'), uetr: xml(t, 'UETR'),
      currency: amt?.[1] ?? null, amount: amt ? Math.round(Number(amt[2]) * 100) : null, valueDate: xml(t, 'IntrBkSttlmDt'),
      debtor: t.match(/<Dbtr>\s*<Nm>([^<]*)<\/Nm>/)?.[1] ?? null, creditor: t.match(/<Cdtr>\s*<Nm>([^<]*)<\/Nm>/)?.[1] ?? null,
    };
  }
  if (!PARSED_FORMATS.includes(format)) return {};
  const g = mtTags(t);
  const amount = mtAmount(g['32B']);
  const common = { reference: firstLine(g['20']), currency: amount?.currency ?? null, amount: amount?.amount ?? null };
  if (format === 'MT700') {
    const tol = String(g['39A'] ?? '').match(/^(\d+)\/(\d+)/);
    return {
      ...common, form: firstLine(g['40A']), issuedAt: mtDate(g['31C']), expiresAt: mtDate(g['31D']), latestShipment: mtDate(g['44C']),
      tolerancePct: tol ? Number(tol[1]) / 100 : 0, presentationDays: Number(String(g['48'] ?? '').match(/^\d+/)?.[0] ?? '') || null,
      applicant: firstLine(g['50']), beneficiary: firstLine(g['59']),
    };
  }
  if (format === 'MT707') return { ...common, related: firstLine(g['21']), amendment: Number(g['26E']) || null, expiresAt: mtDate(g['31E']), latestShipment: mtDate(g['44C']) };
  if (format === 'MT760') return { ...common, form: firstLine(g['22D']), type: firstLine(g['22K']), expiresAt: mtDate(g['31E']), applicant: firstLine(g['50']), beneficiary: firstLine(g['59']), rules: firstLine(g['40D']) };
  return { ...common, related: firstLine(g['21']), amendment: Number(g['26E']) || null, expiresAt: mtDate(g['31E']) }; // MT767
}
