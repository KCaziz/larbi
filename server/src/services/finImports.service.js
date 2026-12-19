import { createHash } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { createContact, createDocument, createItem, underIfu } from './finBusiness.service.js';
import { importEntries } from './finLedger.service.js';
import { fractionDigits } from './invoice.service.js';
import { createContactSchema, createDocumentSchema, createItemSchema } from '../validation/finBusiness.schemas.js';

// ECR-0004 « Import CSV et Excel », ECR-0313 « Import CSV/Excel » (assistant de correspondance des colonnes et
// prévalidation), ECR-0330 « Import comptable et correspondance », ECR-0347 « Imports et synchronisations »
// (2026-12-07, test.txt section 2):
//   « Rapport accepté/rejeté, anomalies ligne par ligne, version import. » « Tester ; Corriger colonnes ; Valider
//   ingestion. » « Contrôler schéma, devises, dates, doublons et totaux ; aperçu sans écriture irréversible. »
//   « Aucun fichier : modèles CSV disponibles. » « Fichier illisible : code erreur et colonne attendue. »
//   « Import validé : vues recalculées. » « Synchronisation échouée : contrôlez les données et relancez. »
//   « Statut synchro ; latence ; écarts. »
// The file is read once (its rows come back to the screen); « Tester » and « Valider » send the rows and the
// chosen columns again, so nothing is kept before the person confirms. Re-importing the same rows creates nothing
// twice: what already exists is counted as « déjà présent ».

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_COLUMNS = 40;
const DAY = 86_400_000;

// The fields of each type: required or not, and the column names recognised for the automatic correspondence.
export const IMPORT_TYPES = {
  tiers: {
    action: 'contacts.write',
    fields: [
      { key: 'type', required: true, synonyms: ['type', 'nature', 'categorie', 'kind', 'genre', 'typetiers'] },
      { key: 'nom', required: true, synonyms: ['nom', 'name', 'raisonsociale', 'denomination', 'tiers', 'societe'] },
      { key: 'nif', synonyms: ['nif', 'taxid', 'identifiantfiscal', 'matriculefiscal'] },
      { key: 'rc', synonyms: ['rc', 'registre', 'registreducommerce', 'registrecommerce', 'nrc'] },
      { key: 'email', synonyms: ['email', 'mail', 'courriel', 'adresseemail', 'adressemail'] },
      { key: 'telephone', synonyms: ['telephone', 'tel', 'phone', 'mobile', 'portable'] },
      { key: 'adresse', synonyms: ['adresse', 'address', 'siege'] },
      { key: 'pays', synonyms: ['pays', 'country', 'codepays'] },
    ],
    example: ['client', 'Atlas Distribution', '', '', 'contact@exemple.dz', '0550000000', 'Alger', 'DZ'],
  },
  articles: {
    action: 'stock.write',
    fields: [
      { key: 'nom', required: true, synonyms: ['nom', 'name', 'article', 'designation', 'libelle', 'produit'] },
      { key: 'unite', required: true, synonyms: ['unite', 'unit', 'uom', 'unitedemesure'] },
      { key: 'reference', synonyms: ['reference', 'ref', 'code', 'sku', 'codearticle'] },
      { key: 'famille', synonyms: ['famille', 'category', 'categorie', 'groupe'] },
      { key: 'coutStandard', synonyms: ['coutstandard', 'cout', 'cost', 'prixachat', 'coutunitaire'] },
      { key: 'prixVente', synonyms: ['prixvente', 'prix', 'price', 'prixunitaire', 'tarif'] },
    ],
    example: ['Farine 25 kg', 'sac', 'FAR-25', 'Matières', '2500', '3200'],
  },
  factures: {
    action: 'documents.write',
    fields: [
      { key: 'sens', required: true, synonyms: ['sens', 'type', 'nature', 'kind', 'venteachat'] },
      { key: 'numero', required: true, synonyms: ['numero', 'number', 'facture', 'numerofacture', 'nfacture', 'piece', 'no'] },
      { key: 'date', required: true, synonyms: ['date', 'datefacture', 'dateemission', 'emission', 'issuedat'] },
      { key: 'echeance', synonyms: ['echeance', 'dateecheance', 'due', 'dueat', 'datelimite'] },
      { key: 'tiers', synonyms: ['tiers', 'client', 'fournisseur', 'nomtiers', 'contact'] },
      { key: 'libelle', required: true, synonyms: ['libelle', 'label', 'objet', 'description', 'designation'] },
      { key: 'montantHT', required: true, synonyms: ['montantht', 'ht', 'totalht', 'amountexcl', 'montanthorstaxe', 'montant'] },
      { key: 'tva', synonyms: ['tva', 'taxe', 'tax', 'montanttva', 'taxamount'] },
      { key: 'devise', synonyms: ['devise', 'currency', 'monnaie'] },
    ],
    example: ['vente', 'F-2026-001', '2026-01-15', '2026-02-14', 'Atlas Distribution', 'Livraison janvier', '100000', '19000', 'DZD'],
  },
  ecritures: {
    action: 'ledger.write',
    fields: [
      { key: 'journal', required: true, synonyms: ['journal', 'codejournal', 'jnl'] },
      { key: 'piece', required: true, synonyms: ['piece', 'numero', 'numeropiece', 'ecriture', 'reference'] },
      { key: 'date', required: true, synonyms: ['date', 'dateecriture', 'datepiece'] },
      { key: 'compte', required: true, synonyms: ['compte', 'account', 'numerocompte', 'comptegeneral'] },
      { key: 'libelle', synonyms: ['libelle', 'label', 'description'] },
      { key: 'debit', required: true, synonyms: ['debit'] },
      { key: 'credit', required: true, synonyms: ['credit'] },
    ],
    example: ['VT', 'VT-001', '2026-01-15', '411', 'Vente Atlas', '119000', '0'],
  },
};
export const IMPORT_TYPE_KEYS = Object.keys(IMPORT_TYPES);

const norm = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

// ---- reading the file ------------------------------------------------------------------------

/** A CSV line, quotes respected (« a;"b;c";d »). */
function splitCsvLine(line, separator) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === separator) {
      cells.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  cells.push(cell.trim());
  return cells;
}

function decodeText(buffer) {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  // A file saved by a spreadsheet in Windows-1252 shows replacement characters in UTF-8.
  const text = utf8.includes('�') ? new TextDecoder('windows-1252').decode(buffer) : utf8;
  return text.replace(/^﻿/, '');
}

export function parseCsv(buffer) {
  const text = decodeText(buffer);
  if (/[\u0000-\u0008\u000E-\u001F]/.test(text.slice(0, 2000))) throw new HttpError(415, 'Unreadable file', { reason: 'unreadableFile' });
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return { colonnes: [], lignes: [] };
  const first = lines[0];
  const separator = [';', '\t', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = lines.map((l) => splitCsvLine(l, separator));
  return { colonnes: rows[0], lignes: rows.slice(1), separateur: separator === '\t' ? 'tab' : separator };
}

const cellText = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('result' in value) return cellText(value.result);
    if ('text' in value) return String(value.text);
    if (Array.isArray(value.richText)) return value.richText.map((r) => r.text).join('');
    return '';
  }
  return String(value).trim();
};

export async function parseXlsx(buffer) {
  const { default: ExcelJS } = await import('exceljs'); // loaded when used, not at startup (2026-12-12)
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new HttpError(415, 'Unreadable file', { reason: 'unreadableFile' });
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return { colonnes: [], lignes: [] };
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells = [];
    for (let c = 1; c <= Math.min(row.cellCount, MAX_IMPORT_COLUMNS); c += 1) cells.push(cellText(row.getCell(c).value));
    if (cells.some((x) => x !== '')) rows.push(cells);
  });
  return { colonnes: rows[0] ?? [], lignes: rows.slice(1), feuille: sheet.name };
}

/** The proposed correspondence: each field takes the first column whose name it recognises. */
export function guessMapping(type, columns) {
  const names = columns.map(norm);
  const used = new Set();
  const mapping = {};
  for (const field of IMPORT_TYPES[type].fields) {
    const index = names.findIndex((n, i) => !used.has(i) && (n === norm(field.key) || field.synonyms.includes(n)));
    mapping[field.key] = index >= 0 ? index : null;
    if (index >= 0) used.add(index);
  }
  return mapping;
}

/** « Fichier illisible : code erreur et colonne attendue. » */
export async function readImportFile(prisma, ctx, buffer, originalName, type) {
  if (buffer.length > MAX_IMPORT_BYTES) throw new HttpError(413, 'File too large', { reason: 'fileTooLarge' });
  const isXlsx = buffer.length > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  const parsed = isXlsx ? await parseXlsx(buffer) : parseCsv(buffer);
  if (parsed.colonnes.length === 0 || parsed.lignes.length === 0) throw new HttpError(422, 'Nothing to read', { reason: 'emptyFile' });
  if (parsed.lignes.length > MAX_IMPORT_ROWS) throw new HttpError(422, 'Too many rows', { reason: 'tooManyRows', max: MAX_IMPORT_ROWS });
  const width = Math.min(MAX_IMPORT_COLUMNS, Math.max(parsed.colonnes.length, ...parsed.lignes.map((r) => r.length)));
  const pad = (r) => Array.from({ length: width }, (_, i) => String(r[i] ?? '').slice(0, 500));
  const fingerprint = sha256(buffer);
  const previous = await prisma.finBusinessImport.findFirst({ where: { businessId: ctx.business.id, sha256: fingerprint }, orderBy: { createdAt: 'desc' } });
  const colonnes = pad(parsed.colonnes).map((c, i) => c || `#${i + 1}`);
  return {
    fichier: { nom: String(originalName ?? 'import').slice(0, 200), empreinte: fingerprint, format: isXlsx ? 'xlsx' : 'csv', feuille: parsed.feuille ?? null, separateur: parsed.separateur ?? null },
    colonnes,
    lignes: parsed.lignes.map(pad),
    correspondance: type ? guessMapping(type, colonnes) : null,
    dejaImporte: previous ? { le: previous.createdAt, type: previous.type, statut: previous.status } : null,
  };
}

// ---- reading the values ------------------------------------------------------------------------

export function parseDay(text) {
  const t = String(text ?? '').trim();
  let y;
  let m;
  let d;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(t);
  if (match) [, y, m, d] = match.map(Number);
  else {
    match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
    if (!match) return null;
    [, d, m, y] = match.map(Number);
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** « 1 234,56 », « 1.234,56 », « 1,234.56 », « 1234.5 » → minor units; null when unreadable or too precise. */
export function parseMoney(text, decimals) {
  let t = String(text ?? '').replace(/[\s  ]/g, '');
  if (t === '') return undefined;
  if (t.includes(',') && t.includes('.')) {
    const last = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
    t = t.slice(0, last).replace(/[.,]/g, '') + '.' + t.slice(last + 1);
  } else t = t.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const [, frac = ''] = t.split('.');
  if (frac.length > decimals) return null;
  return Math.round(Number(t) * 10 ** decimals);
}

const KIND_OF = { client: 'client', clients: 'client', c: 'client', customer: 'client', fournisseur: 'supplier', fournisseurs: 'supplier', f: 'supplier', supplier: 'supplier' };
const SENS_OF = { vente: 'sale', ventes: 'sale', v: 'sale', sale: 'sale', client: 'sale', achat: 'purchase', achats: 'purchase', a: 'purchase', purchase: 'purchase', fournisseur: 'purchase' };

const TIERS_FIELDS = { kind: 'type', name: 'nom', taxId: 'nif', tradeRegister: 'rc', email: 'email', phone: 'telephone', address: 'adresse', country: 'pays' };
const ITEM_FIELDS = { name: 'nom', unit: 'unite', reference: 'reference', category: 'famille', standardCost: 'coutStandard', listPrice: 'prixVente' };
const DOC_FIELDS = { kind: 'sens', number: 'numero', issuedAt: 'date', dueAt: 'echeance', label: 'libelle', amountExcl: 'montantHT', taxAmount: 'tva', currency: 'devise' };

const firstIssue = (result, fields) => {
  const issue = result.error.issues[0];
  const path = String(issue?.path?.[0] ?? '');
  return { champ: fields[path] ?? null, raison: 'invalid' };
};

// ---- checking (« Tester », nothing written) -------------------------------------------------------

/** The report of an import: line by line, nothing written. Lines are numbered as in the file (header = 1). */
export async function checkImport(prisma, ctx, { type, correspondance, lignes }) {
  const def = IMPORT_TYPES[type];
  if (!def) throw new HttpError(422, 'Unknown import type', { reason: 'unknownImportType' });
  const missing = def.fields.filter((f) => f.required && (correspondance[f.key] === null || correspondance[f.key] === undefined));
  if (missing.length) throw new HttpError(422, 'Columns missing', { reason: 'missingColumns', colonnes: missing.map((f) => f.key) });
  const value = (row, key) => {
    const index = correspondance[key];
    return index === null || index === undefined ? '' : String(row[index] ?? '').trim();
  };
  const businessId = ctx.business.id;
  const decimals = fractionDigits(ctx.business.currency);
  const rejects = [];
  const accepted = [];
  let duplicates = 0;
  const reject = (ligne, champ, raison, valeur) => rejects.push({ ligne, champ, raison, valeur: valeur === undefined ? null : String(valeur).slice(0, 80) });

  if (type === 'ecritures') {
    // ECR-0330: the accounting rules of the books (journals, accounts, balance of each piece, closed months,
    // correspondence of another chart of accounts) are those of the existing import.
    const cols = ['journal', 'piece', 'date', 'compte', 'libelle', 'debit', 'credit'];
    const clean = (s) => s.replace(/[;\r\n]/g, ' ');
    const csv = [cols.join(';'), ...lignes.map((row) => cols.map((c) => (c === 'date' ? parseDay(value(row, c)) ?? clean(value(row, c)) : clean(value(row, c)))).join(';'))].join('\n');
    const report = await importEntries(prisma, ctx, { content: csv, apply: false });
    const keys = report.pieces.map((p) => `import:${p.journal}|${p.number}|${p.date}`.slice(0, 80));
    const known = new Set((await prisma.finLedgerEntry.findMany({ where: { businessId, sourceKey: { in: keys } }, select: { sourceKey: true } })).map((k) => k.sourceKey));
    duplicates = keys.filter((k) => known.has(k)).length;
    const fieldOf = { journal: 'journal', piece: 'piece', date: 'date', account: 'compte', amount: 'debit', closedPeriod: 'date' };
    for (const r of report.rejets) {
      if (r.reason === 'missingColumns' || r.reason === 'empty') continue;
      rejects.push({ ligne: r.line, champ: fieldOf[r.reason] ?? null, raison: r.reason, valeur: r.value ?? r.piece ?? null });
    }
    return {
      type,
      lignes: lignes.length,
      acceptees: report.pieces.filter((p) => p.balanced).reduce((s, p) => s + p.lines.length, 0),
      rejetees: rejects.length,
      doublons: duplicates,
      rejets: rejects.slice(0, 500),
      apercu: report.pieces.slice(0, 10).map((p) => ({ journal: p.journal, piece: p.number, date: p.date, libelle: p.label, debit: p.debit, credit: p.credit, equilibree: p.balanced })),
      totaux: { pieces: report.pieces.length, debit: report.totaux.debit, credit: report.totaux.credit, ecart: report.totaux.ecart },
      aCreer: { tiers: 0 },
      valide: rejects.length === 0 && report.pieces.length > 0,
    };
  }

  const seen = new Set();
  const toCreateContacts = new Set();
  let totals = { montantHT: 0, tva: 0 };
  const [contacts, items, documents] = await Promise.all([
    type === 'tiers' || type === 'factures' ? prisma.finBusinessContact.findMany({ where: { businessId, deletedAt: null }, select: { id: true, kind: true, name: true } }) : [],
    type === 'articles' ? prisma.finBusinessItem.findMany({ where: { businessId }, select: { name: true } }) : [],
    type === 'factures' ? prisma.finBusinessDocument.findMany({ where: { businessId, docType: 'invoice', number: { not: null } }, select: { kind: true, number: true } }) : [],
  ]);
  const contactKey = (kind, name) => `${kind}|${name.toLowerCase()}`;
  const contactIndex = new Map(contacts.map((c) => [contactKey(c.kind, c.name), c.id]));
  const itemNames = new Set(items.map((i) => i.name.toLowerCase()));
  const docNumbers = new Set(documents.map((d) => `${d.kind}|${d.number.toLowerCase()}`));

  lignes.forEach((row, i) => {
    const ligne = i + 2;
    if (row.every((c) => String(c ?? '').trim() === '')) return;
    if (type === 'tiers') {
      const kind = KIND_OF[norm(value(row, 'type'))];
      if (!kind) return reject(ligne, 'type', 'kind', value(row, 'type'));
      const body = { kind, name: value(row, 'nom') };
      for (const [field, key] of Object.entries(TIERS_FIELDS)) if (!['kind', 'name'].includes(field) && value(row, key) !== '') body[field] = field === 'country' ? value(row, key).toUpperCase() : value(row, key);
      const result = createContactSchema.safeParse(body);
      if (!result.success) {
        const issue = firstIssue(result, TIERS_FIELDS);
        return reject(ligne, issue.champ, issue.raison, issue.champ ? value(row, issue.champ) : undefined);
      }
      const key = contactKey(kind, body.name);
      if (contactIndex.has(key) || seen.has(key)) {
        duplicates += 1;
        return;
      }
      seen.add(key);
      return accepted.push({ ligne, body: result.data });
    }
    if (type === 'articles') {
      const body = { name: value(row, 'nom'), unit: value(row, 'unite') };
      if (value(row, 'reference')) body.reference = value(row, 'reference');
      if (value(row, 'famille')) body.category = value(row, 'famille');
      for (const [field, key] of [['standardCost', 'coutStandard'], ['listPrice', 'prixVente']]) {
        const amount = parseMoney(value(row, key), decimals);
        if (amount === null) return reject(ligne, key, 'amount', value(row, key));
        if (amount !== undefined) body[field] = amount;
      }
      const result = createItemSchema.safeParse(body);
      if (!result.success) {
        const issue = firstIssue(result, ITEM_FIELDS);
        return reject(ligne, issue.champ ?? (body.name ? 'unite' : 'nom'), issue.raison, issue.champ ? value(row, issue.champ) : undefined);
      }
      const key = body.name.toLowerCase();
      if (itemNames.has(key) || seen.has(key)) {
        duplicates += 1;
        return;
      }
      seen.add(key);
      return accepted.push({ ligne, body: result.data });
    }
    // factures
    const kind = SENS_OF[norm(value(row, 'sens'))];
    if (!kind) return reject(ligne, 'sens', 'kind', value(row, 'sens'));
    const issuedAt = parseDay(value(row, 'date'));
    if (!issuedAt) return reject(ligne, 'date', 'date', value(row, 'date'));
    let dueAt = null;
    if (value(row, 'echeance')) {
      dueAt = parseDay(value(row, 'echeance'));
      if (!dueAt) return reject(ligne, 'echeance', 'date', value(row, 'echeance'));
      if (dueAt < issuedAt) return reject(ligne, 'echeance', 'dueBeforeIssue', value(row, 'echeance'));
    }
    const currency = (value(row, 'devise') || ctx.business.currency).toUpperCase();
    if (currency !== ctx.business.currency) return reject(ligne, 'devise', 'currency', value(row, 'devise'));
    const amountExcl = parseMoney(value(row, 'montantHT'), decimals);
    if (amountExcl === null || amountExcl === undefined) return reject(ligne, 'montantHT', 'amount', value(row, 'montantHT'));
    const taxAmount = parseMoney(value(row, 'tva'), decimals);
    if (taxAmount === null) return reject(ligne, 'tva', 'amount', value(row, 'tva'));
    // Under the IFU a sale carries no VAT (createDocument refuses it): the check says so before the import.
    if (kind === 'sale' && taxAmount > 0 && underIfu(ctx.business)) return reject(ligne, 'tva', 'noVatUnderIfu', value(row, 'tva'));
    const body = { docType: 'invoice', kind, number: value(row, 'numero'), label: value(row, 'libelle'), issuedAt, dueAt, amountExcl, taxAmount: taxAmount ?? 0, currency };
    const result = createDocumentSchema.safeParse(body);
    if (!result.success) {
      const issue = firstIssue(result, DOC_FIELDS);
      return reject(ligne, issue.champ, issue.raison, issue.champ ? value(row, issue.champ) : undefined);
    }
    const key = `${kind}|${body.number.toLowerCase()}`;
    if (docNumbers.has(key) || seen.has(key)) {
      duplicates += 1;
      return;
    }
    seen.add(key);
    const tiers = value(row, 'tiers');
    const contactKind = kind === 'sale' ? 'client' : 'supplier';
    if (tiers && !contactIndex.has(contactKey(contactKind, tiers))) toCreateContacts.add(contactKey(contactKind, tiers));
    totals = { montantHT: totals.montantHT + amountExcl, tva: totals.tva + (taxAmount ?? 0) };
    return accepted.push({ ligne, body: result.data, tiers: tiers ? { kind: contactKind, name: tiers.slice(0, 160) } : null });
  });

  return {
    type,
    lignes: lignes.length,
    acceptees: accepted.length,
    rejetees: rejects.length,
    doublons: duplicates,
    rejets: rejects.slice(0, 500),
    apercu: accepted.slice(0, 10).map((a) => ({ ligne: a.ligne, ...a.body, ...(a.tiers ? { tiers: a.tiers.name } : {}) })),
    totaux: type === 'factures' ? totals : null,
    aCreer: { tiers: toCreateContacts.size },
    valide: rejects.length === 0 && accepted.length > 0,
    // Internal: what « Valider » creates (never sent back).
    _accepted: accepted,
    _contactIndex: contactIndex,
  };
}

const publicReport = ({ _accepted, _contactIndex, ...report }) => report;

export async function previewImport(prisma, ctx, body) {
  return publicReport(await checkImport(prisma, ctx, body));
}

// ---- applying (« Valider l'ingestion ») -------------------------------------------------------------

async function managersOf(prisma, businessId) {
  return prisma.finOrganizationMember.findMany({ where: { businessId, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
}

export async function applyImport(prisma, ctx, body) {
  const report = await checkImport(prisma, ctx, body);
  if (report.rejetees > 0 && (body.type === 'ecritures' || !body.seulementAcceptees)) {
    throw new HttpError(422, 'The file has errors', { reason: 'importInvalid', rejets: report.rejets.slice(0, 50) });
  }
  const nothingNew = report.type === 'ecritures' ? report.totaux.pieces > 0 && report.doublons === report.totaux.pieces : report.acceptees === 0;
  if (nothingNew) throw new HttpError(422, 'Nothing new to import', { reason: 'nothingToImport', doublons: report.doublons });
  const failures = [];
  let created = 0;
  let contactsCreated = 0;
  if (body.type === 'ecritures') {
    const cols = ['journal', 'piece', 'date', 'compte', 'libelle', 'debit', 'credit'];
    const at = (row, key) => {
      const index = body.correspondance[key];
      return index === null || index === undefined ? '' : String(row[index] ?? '').trim().replace(/[;\r\n]/g, ' ');
    };
    const csv = [cols.join(';'), ...body.lignes.map((row) => cols.map((c) => (c === 'date' ? parseDay(at(row, c)) ?? at(row, c) : at(row, c))).join(';'))].join('\n');
    const done = await importEntries(prisma, ctx, { content: csv, apply: true });
    created = done.creees;
  } else {
    const contactIndex = report._contactIndex;
    for (const row of report._accepted) {
      try {
        if (body.type === 'tiers') await createContact(prisma, ctx, row.body, { origin: 'imported' });
        else if (body.type === 'articles') await createItem(prisma, ctx, row.body);
        else {
          let contactId = null;
          if (row.tiers) {
            const key = `${row.tiers.kind}|${row.tiers.name.toLowerCase()}`;
            contactId = contactIndex.get(key) ?? null;
            if (!contactId) {
              contactId = (await createContact(prisma, ctx, { kind: row.tiers.kind, name: row.tiers.name }, { origin: 'imported' })).id;
              contactIndex.set(key, contactId);
              contactsCreated += 1;
            }
          }
          await createDocument(prisma, ctx, { ...row.body, contactId }, { origin: 'imported' });
        }
        created += 1;
      } catch (err) {
        failures.push({ ligne: row.ligne, champ: null, raison: err?.details?.reason ?? 'refused', valeur: null });
      }
    }
  }
  const rejects = [...report.rejets, ...failures];
  const status = rejects.length === 0 ? 'applique' : created > 0 ? 'partiel' : 'echoue';
  const batch = await prisma.$transaction(async (tx) => {
    const saved = await tx.finBusinessImport.create({
      data: {
        businessId: ctx.business.id,
        type: body.type,
        fileName: body.fichier.nom,
        sha256: body.fichier.empreinte,
        format: body.fichier.format,
        rowsCount: body.lignes.length,
        accepted: report.acceptees,
        rejected: rejects.length,
        duplicates: report.doublons,
        created,
        status,
        mapping: body.correspondance,
        rejects: rejects.slice(0, 200),
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'import.applied', objectType: 'import', objectId: saved.id, details: { type: body.type, created, rejected: rejects.length, duplicates: report.doublons, contactsCreated } });
    return saved;
  });
  const managers = await managersOf(prisma, ctx.business.id);
  const params = { organisation: ctx.business.name, type: body.type, created, rejected: rejects.length };
  if (status === 'applique') {
    for (const { userId } of managers) if (userId !== ctx.member.userId) await createNotification(prisma, userId, { type: 'import_done', params, link: '/entreprise', referenceId: batch.id });
  } else {
    const people = new Set([ctx.member.userId, ...managers.map((m) => m.userId)]);
    for (const userId of people) await createNotification(prisma, userId, { type: 'import_failed', params, link: '/entreprise', referenceId: batch.id });
  }
  return { import: batchView(batch), rapport: { ...publicReport(report), rejets: rejects.slice(0, 500), creees: created, tiersCrees: contactsCreated } };
}

const batchView = (b) => ({
  id: b.id,
  type: b.type,
  fichier: b.fileName,
  format: b.format,
  empreinte: b.sha256,
  lignes: b.rowsCount,
  acceptees: b.accepted,
  rejetees: b.rejected,
  doublons: b.duplicates,
  creees: b.created,
  statut: b.status,
  le: b.createdAt,
  rejets: Array.isArray(b.rejects) ? b.rejects.slice(0, 50) : [],
});

/** ECR-0347 « Statut synchro ; latence ; écarts »: per type, the last import, its age, its gaps; the history. */
export async function importsView(prisma, ctx) {
  const rows = await prisma.finBusinessImport.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  const now = Date.now();
  return {
    types: IMPORT_TYPE_KEYS.map((type) => {
      const last = rows.find((r) => r.type === type) ?? null;
      return {
        type,
        autorise: (ctx.permissions ?? []).includes(IMPORT_TYPES[type].action),
        champs: IMPORT_TYPES[type].fields.map((f) => ({ cle: f.key, obligatoire: Boolean(f.required) })),
        dernier: last ? { le: last.createdAt, statut: last.status, creees: last.created, ecarts: last.rejected } : null,
        latenceJours: last ? Math.floor((now - last.createdAt.getTime()) / DAY) : null,
      };
    }),
    historique: rows.map(batchView),
    limites: { octets: MAX_IMPORT_BYTES, lignes: MAX_IMPORT_ROWS },
  };
}

/** « Aucun fichier : modèles CSV disponibles. » */
export function importTemplate(type) {
  const def = IMPORT_TYPES[type];
  if (!def) throw new HttpError(404, 'Not found');
  return '﻿' + [def.fields.map((f) => f.key).join(';'), def.example.join(';')].join('\r\n') + '\r\n';
}
