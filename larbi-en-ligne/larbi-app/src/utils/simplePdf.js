/**
 * ECR-0016 / ECR-0189 / ECR-0322 (24/12) — a PDF produced by the server, with no library: one title, lines of text,
 * A4 pages in Helvetica (the 14 standard PDF fonts need no embedding). The standard fonts only hold the Latin-1
 * characters: any other character (Arabic, for instance) is replaced by « ? » and the document says so on its first
 * page, so a reader is never shown a wrong text in silence. The CSV, Excel and JSON exports keep every character.
 */
const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 40;
const SIZE = 8;
const LEADING = 11;
const MAX_CHARS = 135;

const LATIN1 = /^[\x20-\x7e\xa0-\xff]*$/;

/** Keeps a line in Latin-1 (« ? » for the rest) and escapes what PDF strings need. */
function pdfText(text) {
  const kept = Array.from(String(text ?? ''))
    .map((c) => (LATIN1.test(c) ? c : c === '\t' ? ' ' : '?'))
    .join('');
  return kept.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/** Cuts a long line so it stays inside the page. */
function wrap(line) {
  const out = [];
  let rest = String(line ?? '');
  while (rest.length > MAX_CHARS) {
    out.push(rest.slice(0, MAX_CHARS));
    rest = `  ${rest.slice(MAX_CHARS)}`;
  }
  out.push(rest);
  return out;
}

export function hasNonLatin(lines) {
  return lines.some((l) => !LATIN1.test(String(l ?? '').replace(/\t/g, ' ')));
}

/**
 * Builds the PDF. `lines` are the body lines; `title` is drawn bold on the first page; `footer` (a fingerprint, a date)
 * is written at the bottom of each page with its number.
 */
export function textPdf(title, lines, { footer = '', watermark = '' } = {}) {
  const notice = hasNonLatin([title, ...lines]) ? ['Note: characters outside Latin-1 are shown as « ? » in this PDF; the CSV, Excel and JSON keep them.', ''] : [];
  const body = [...notice, ...lines].flatMap(wrap);
  const perPage = Math.floor((PAGE_H - 2 * MARGIN - 30) / LEADING);
  const pages = [];
  for (let i = 0; i < Math.max(1, body.length); i += perPage) pages.push(body.slice(i, i + perPage));

  const objects = [];
  const add = (content) => {
    objects.push(content);
    return objects.length;
  };
  const catalog = add(null);
  const pagesId = add(null);
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  pages.forEach((pageLines, index) => {
    let y = PAGE_H - MARGIN;
    const ops = [];
    // SRV-0020 / SRV-0088 (24/12): the watermark, light grey and across the page, under the text.
    if (watermark) ops.push(`q 0.86 g BT /F2 22 Tf 0.766 0.643 -0.643 0.766 ${MARGIN + 40} ${PAGE_H / 4} Tm (${pdfText(watermark.slice(0, 70))}) Tj ET Q`);
    if (index === 0) {
      ops.push(`BT /F2 12 Tf ${MARGIN} ${y} Td (${pdfText(title)}) Tj ET`);
      y -= 24;
    }
    for (const line of pageLines) {
      ops.push(`BT /F1 ${SIZE} Tf ${MARGIN} ${y} Td (${pdfText(line)}) Tj ET`);
      y -= LEADING;
    }
    ops.push(`BT /F1 7 Tf ${MARGIN} ${MARGIN - 15} Td (${pdfText(`${footer}${footer ? ' - ' : ''}page ${index + 1} / ${pages.length}`)}) Tj ET`);
    const stream = Buffer.from(ops.join('\n'), 'latin1');
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream.toString('latin1')}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`));
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objects.forEach((content, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${content}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** The lines of a CSV (« ; » or « , » separated, quotes removed), each row joined by « | ». */
export function csvToLines(csv) {
  const text = String(csv ?? '').replace(/^﻿/, '');
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((row) => {
      const sep = row.includes(';') ? ';' : ',';
      return row
        .split(sep)
        .map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"').trim())
        .join(' | ');
    });
}
