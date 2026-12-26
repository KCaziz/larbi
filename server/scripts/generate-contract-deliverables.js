#!/usr/bin/env node
// Génère deux livrables du contrat dans LIVRABLES/contrat/ (26/12/2026) :
//
//   CATALOGUE_DONNEES.md — la description de chaque table et de ses champs, lue dans
//     server/prisma/schema.prisma : un catalogue recopié à la main ment dès la migration suivante.
//   INVENTAIRE_COMPOSANTS_LICENCES.md — les composants tiers du serveur et du site, leur version
//     réellement installée et la licence que chaque paquet déclare (jamais déduite).
//
// Usage, depuis le dossier server : node scripts/generate-contract-deliverables.js
// Le guide de prise en main de l'administrateur est rédigé à la main dans le même dossier.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT = path.join(ROOT, 'LIVRABLES', 'contrat');
const today = new Date().toISOString().slice(0, 10);
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------------------
// Catalogue de données
// ---------------------------------------------------------------------------

const SCALARS = {
  String: 'texte',
  Int: 'nombre entier',
  BigInt: 'grand nombre entier',
  Float: 'nombre décimal',
  Decimal: 'nombre décimal exact',
  Boolean: 'oui / non',
  DateTime: 'date et heure',
  Json: 'données structurées (JSON)',
  Bytes: 'données binaires',
};

function parseSchema(text) {
  const lines = text.split(/\r?\n/);
  const models = [];
  let comment = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!current) {
      const start = line.match(/^model\s+(\w+)\s*\{/);
      if (start) {
        current = { name: start[1], comment: comment.join(' '), table: null, fields: [], indexes: [], uniques: [] };
        comment = [];
        continue;
      }
      if (line.startsWith('//')) comment.push(line.replace(/^\/\/\/?\s?/, ''));
      else if (line) comment = [];
      continue;
    }
    if (line === '}') {
      models.push(current);
      current = null;
      continue;
    }
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('@@map(')) current.table = line.match(/@@map\("([^"]+)"\)/)?.[1] ?? null;
    else if (line.startsWith('@@index(')) current.indexes.push(line.match(/@@index\(\[([^\]]+)\]/)?.[1] ?? line);
    else if (line.startsWith('@@unique(')) current.uniques.push(line.match(/@@unique\(\[([^\]]+)\]/)?.[1] ?? line);
    else if (line.startsWith('@@id(')) current.uniques.push(`identifiant composé : ${line.match(/@@id\(\[([^\]]+)\]/)?.[1] ?? line}`);
    else {
      const m = line.match(/^(\w+)\s+([\w]+)(\[\])?(\?)?\s*(.*)$/);
      if (!m) continue;
      const [, name, type, list, optional, rest] = m;
      const trailing = rest.match(/\/\/\s?(.*)$/)?.[1] ?? '';
      current.fields.push({ name, type, list: Boolean(list), optional: Boolean(optional), attrs: rest.replace(/\/\/.*$/, '').trim(), note: trailing });
    }
  }
  return models;
}

function describeField(field, modelNames) {
  const isRelation = modelNames.has(field.type);
  const column = field.attrs.match(/@map\("([^"]+)"\)/)?.[1] ?? field.name;
  const notes = [];
  if (/@id\b/.test(field.attrs)) notes.push('identifiant');
  if (/@unique\b/.test(field.attrs)) notes.push('unique');
  const def = field.attrs.match(/@default\((.*?)\)(?:\s|$)/)?.[1];
  if (def) notes.push(`par défaut : ${def === 'now()' ? 'date de création' : def === 'uuid()' || def === 'cuid()' ? 'identifiant généré' : def}`);
  if (/@updatedAt\b/.test(field.attrs)) notes.push('mis à jour à chaque modification');
  const len = field.attrs.match(/@db\.(?:VarChar|Char)\((\d+)\)/)?.[1];
  if (len) notes.push(`${len} caractères au plus`);
  if (/@db\.(Text|MediumText|LongText)/.test(field.attrs)) notes.push('texte long');
  if (isRelation) {
    const fk = field.attrs.match(/fields:\s*\[([^\]]+)\]/)?.[1];
    const del = field.attrs.match(/onDelete:\s*(\w+)/)?.[1];
    if (fk) notes.push(`lien par ${fk.trim()}`);
    if (del) notes.push(del === 'Cascade' ? 'supprimé avec la fiche liée' : del === 'SetNull' ? 'vidé si la fiche liée est supprimée' : `suppression : ${del}`);
  }
  if (field.note) notes.push(`commentaire du code : ${field.note}`);
  let type = SCALARS[field.type] ?? field.type;
  if (isRelation) type = field.list ? `liste de ${field.type} (pas une colonne)` : `lien vers ${field.type} (pas une colonne)`;
  else if (field.list) type = `liste de ${type}`;
  return { name: field.name, column: isRelation ? '—' : column, type, required: field.optional || field.list ? 'non' : 'oui', notes: notes.join(' ; ') };
}

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

function catalogue() {
  const models = parseSchema(readFileSync(path.join(ROOT, 'server', 'prisma', 'schema.prisma'), 'utf8')).sort((a, b) => a.name.localeCompare(b.name));
  const names = new Set(models.map((m) => m.name));
  const columns = models.reduce((sum, m) => sum + m.fields.filter((f) => !names.has(f.type)).length, 0);
  const out = [
    '# Catalogue de données',
    '',
    `> Généré le ${today} par \`node scripts/generate-contract-deliverables.js\` (dossier server), depuis \`server/prisma/schema.prisma\`. Ne pas modifier à la main : relancer le script après chaque migration.`,
    '',
    `La base contient **${models.length} tables** et **${columns} colonnes**. Base : MariaDB (compatible MySQL). Les montants sont enregistrés en unités mineures (centimes) sauf mention contraire dans le commentaire de la table.`,
    '',
    'Pour chaque table : son nom dans la base, le commentaire laissé dans le code source (en anglais, tel quel), puis chaque champ. Un « lien vers » une autre table n\'est pas une colonne : c\'est la relation, portée par la colonne citée dans « lien par ».',
    '',
    '## Sommaire',
    '',
    ...models.map((m) => `- [${m.name}](#${m.name.toLowerCase()}) — \`${m.table ?? m.name}\``),
    '',
  ];
  for (const m of models) {
    out.push(`## ${m.name}`, '', `Table : \`${m.table ?? m.name}\``, '');
    if (m.comment) out.push(`Commentaire du code : ${cell(m.comment)}`, '');
    out.push('| Champ | Colonne | Type | Obligatoire | Précisions |', '| --- | --- | --- | --- | --- |');
    for (const f of m.fields.map((x) => describeField(x, names))) out.push(`| ${cell(f.name)} | ${cell(f.column)} | ${cell(f.type)} | ${f.required} | ${cell(f.notes)} |`);
    if (m.uniques.length) out.push('', `Unicité : ${m.uniques.map((u) => cell(u)).join(' ; ')}.`);
    if (m.indexes.length) out.push('', `Index de recherche : ${m.indexes.map((u) => cell(u)).join(' ; ')}.`);
    out.push('');
  }
  writeFileSync(path.join(OUT, 'CATALOGUE_DONNEES.md'), `${out.join('\n')}\n`, 'utf8');
  return { tables: models.length, columns };
}

// ---------------------------------------------------------------------------
// Inventaire des composants tiers et de leurs licences
// ---------------------------------------------------------------------------

// Licences qui imposent une obligation (publication des modifications, mention) à signaler.
const OBLIGATIONS = /GPL|LGPL|MPL|EPL|CDDL|AGPL|EUPL|CC-BY-SA/i;

function installed(dir, name) {
  const manifest = path.join(dir, 'node_modules', ...name.split('/'), 'package.json');
  if (!existsSync(manifest)) return { version: null, licence: null };
  const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
  const licence = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? (Array.isArray(pkg.licenses) ? pkg.licenses.map((l) => l.type ?? l).join(' OR ') : null);
  return { version: pkg.version ?? null, licence: licence ?? null, homepage: pkg.homepage ?? null };
}

function inventory() {
  const rows = [];
  for (const [part, folder] of [['serveur', 'server'], ['site', 'client']]) {
    const dir = path.join(ROOT, folder);
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    for (const [use, deps] of [['production', pkg.dependencies ?? {}], ['développement', pkg.devDependencies ?? {}]]) {
      for (const [name, wanted] of Object.entries(deps)) rows.push({ part, use, name, wanted, ...installed(dir, name) });
    }
  }
  rows.sort((a, b) => a.part.localeCompare(b.part) || a.use.localeCompare(b.use) || a.name.localeCompare(b.name));
  const licences = new Map();
  for (const r of rows) licences.set(r.licence ?? 'non déclarée', (licences.get(r.licence ?? 'non déclarée') ?? 0) + 1);
  const flagged = rows.filter((r) => r.licence && OBLIGATIONS.test(r.licence));
  const unknown = rows.filter((r) => !r.licence);
  const out = [
    '# Inventaire des composants tiers et de leurs licences',
    '',
    `> Généré le ${today} par \`node scripts/generate-contract-deliverables.js\` (dossier server), depuis les \`package.json\` du serveur et du site et les paquets réellement installés. Ne pas modifier à la main.`,
    '',
    `**${rows.length} composants directs**, ${licences.size} licences distinctes. La version indiquée est celle installée, c'est-à-dire celle qui est livrée. Les composants de « développement » servent à construire et tester l'application ; ils ne sont pas mis en ligne avec le site.`,
    '',
    'Les composants sont utilisés tels quels, sans modification de leur code.',
    '',
    '## Licences à signaler',
    '',
    flagged.length
      ? 'Ces licences imposent des obligations en cas de modification ou de redistribution du composant lui-même. Le composant n\'est pas modifié : ces obligations ne s\'appliquent pas au code propre de FINCLUDIA. Une licence double (« OR ») permet de retenir la branche permissive.'
      : 'Aucune licence à obligation de redistribution.',
    '',
    ...flagged.map((r) => `- \`${r.name}\` ${r.version} (${r.part}, ${r.use}) — **${r.licence}**`),
    ...(unknown.length ? ['', '## Licence non déclarée par le paquet', '', ...unknown.map((r) => `- \`${r.name}\` (${r.part}, ${r.use}) — ${r.version ? 'aucun champ de licence dans le paquet' : 'paquet non installé'}`)] : []),
    '',
    '## Répartition par licence',
    '',
    '| Licence | Composants |',
    '| --- | --- |',
    ...[...licences.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([l, n]) => `| ${cell(l)} | ${n} |`),
    '',
    '## Liste complète',
    '',
    '| Partie | Usage | Composant | Version installée | Version demandée | Licence |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.part} | ${r.use} | \`${r.name}\` | ${r.version ?? 'non installé'} | ${cell(r.wanted)} | ${cell(r.licence ?? 'non déclarée')} |`),
    '',
    'Services extérieurs utilisés par l\'application (pas des composants de code) : la base MariaDB, l\'envoi de courriels par le serveur de messagerie configuré dans le `.env`, les notifications du navigateur (Web Push). Leurs conditions sont celles de l\'hébergeur et des fournisseurs choisis.',
  ];
  writeFileSync(path.join(OUT, 'INVENTAIRE_COMPOSANTS_LICENCES.md'), `${out.join('\n')}\n`, 'utf8');
  return { total: rows.length, licences: licences.size, flagged: flagged.length, unknown: unknown.length };
}

const c = catalogue();
const i = inventory();
console.log(`LIVRABLES/contrat/CATALOGUE_DONNEES.md : ${c.tables} tables, ${c.columns} colonnes`);
console.log(`LIVRABLES/contrat/INVENTAIRE_COMPOSANTS_LICENCES.md : ${i.total} composants, ${i.licences} licences, ${i.flagged} à signaler, ${i.unknown} sans licence déclarée`);
