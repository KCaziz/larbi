// R60-11 (SRV-0071, 0162): publishes the automated test sets — what each file checks, how many cases — as JEUX_ESSAIS.md at
// the root of the repository, so a reviewer reads the sets without opening the code. Counts come from the files themselves.
//   npm run test:sets
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FAMILIES = [
  ['unit', 'Règles et formules (tests unitaires)'],
  ['functional', 'Parcours serveur (tests fonctionnels)'],
  ['security', 'Sécurité et autorisations'],
  ['consistency', 'Cohérence du code, des textes et de la base'],
];
const CALL = /^\s*(describe|test|it)(?:\.\w+)?\(\s*(['"`])((?:\\.|(?!\2)[^\\])*)\2/gm;

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.test.js') ? [path.join(dir, e.name)] : []));
const clean = (text) => text.replace(/\\(['"`])/g, '$1').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

const out = ['# Jeux d\'essais automatisés', '', 'Généré par `npm run test:sets` à partir des fichiers de test. Les nombres sont ceux des cas écrits dans chaque fichier.', ''];
let grand = 0;
for (const [family, label] of FAMILIES) {
  const rows = files(path.join(root, 'tests', family))
    .sort()
    .map((file) => {
      const source = readFileSync(file, 'utf8');
      const calls = [...source.matchAll(CALL)];
      const cases = calls.filter((c) => c[1] !== 'describe');
      const titles = calls.filter((c) => c[1] === 'describe').map((c) => clean(c[3]));
      return { name: path.relative(path.join(root, 'tests'), file).replace(/\\/g, '/'), count: cases.length, title: titles[0] ?? (cases[0] ? clean(cases[0][3]) : '') };
    });
  const total = rows.reduce((s, r) => s + r.count, 0);
  grand += total;
  out.push(`## ${label} — ${rows.length} fichiers, ${total} cas`, '', '| Fichier | Cas | Ce qu\'il vérifie |', '|---|---:|---|', ...rows.map((r) => `| ${r.name} | ${r.count} | ${r.title.slice(0, 140)} |`), '');
}
out.splice(2, 0, `Au total : ${grand} cas écrits.`, '');
writeFileSync(path.resolve(root, '..', 'JEUX_ESSAIS.md'), out.join('\n'), 'utf8');
console.log(`JEUX_ESSAIS.md: ${grand} cases`);
