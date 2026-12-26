# Inventaire des composants tiers et de leurs licences

> Généré le 2026-12-26 par `node scripts/generate-contract-deliverables.js` (dossier server), depuis les `package.json` du serveur et du site et les paquets réellement installés. Ne pas modifier à la main.

**45 composants directs**, 10 licences distinctes. La version indiquée est celle installée, c'est-à-dire celle qui est livrée. Les composants de « développement » servent à construire et tester l'application ; ils ne sont pas mis en ligne avec le site.

Les composants sont utilisés tels quels, sans modification de leur code.

## Licences à signaler

Ces licences imposent des obligations en cas de modification ou de redistribution du composant lui-même. Le composant n'est pas modifié : ces obligations ne s'appliquent pas au code propre de FINCLUDIA. Une licence double (« OR ») permet de retenir la branche permissive.

- `mariadb` 3.5.5 (serveur, développement) — **LGPL-2.1-or-later**
- `web-push` 3.6.7 (serveur, production) — **MPL-2.0**
- `dompurify` 3.5.1 (site, production) — **(MPL-2.0 OR Apache-2.0)**

## Répartition par licence

| Licence | Composants |
| --- | --- |
| MIT | 30 |
| Apache-2.0 | 5 |
| OFL-1.1 | 3 |
| (MPL-2.0 OR Apache-2.0) | 1 |
| BSD-2-Clause | 1 |
| BSD-3-Clause | 1 |
| ISC | 1 |
| LGPL-2.1-or-later | 1 |
| MIT-0 | 1 |
| MPL-2.0 | 1 |

## Liste complète

| Partie | Usage | Composant | Version installée | Version demandée | Licence |
| --- | --- | --- | --- | --- | --- |
| serveur | développement | `mariadb` | 3.5.5 | ^3.5.5 | LGPL-2.1-or-later |
| serveur | développement | `prisma` | 7.10.1 | ^7.10.0 | Apache-2.0 |
| serveur | production | `@prisma/adapter-mariadb` | 7.10.1 | 7.10.1 | Apache-2.0 |
| serveur | production | `@prisma/client` | 7.10.1 | ^7.10.1 | Apache-2.0 |
| serveur | production | `bcryptjs` | 3.0.3 | ^3.0.3 | BSD-3-Clause |
| serveur | production | `compression` | 1.8.2 | 1.8.2 | MIT |
| serveur | production | `cookie-parser` | 1.4.7 | ^1.4.7 | MIT |
| serveur | production | `cors` | 2.8.6 | ^2.8.5 | MIT |
| serveur | production | `dotenv` | 16.6.1 | ^16.4.5 | BSD-2-Clause |
| serveur | production | `exceljs` | 4.4.0 | ^4.4.0 | MIT |
| serveur | production | `express` | 4.22.3 | ^4.21.0 | MIT |
| serveur | production | `express-rate-limit` | 8.7.0 | ^8.7.0 | MIT |
| serveur | production | `file-type` | 22.1.1 | ^22.1.1 | MIT |
| serveur | production | `helmet` | 7.2.0 | ^7.1.0 | MIT |
| serveur | production | `jsonwebtoken` | 9.0.3 | ^9.0.3 | MIT |
| serveur | production | `morgan` | 1.12.1 | ^1.10.0 | MIT |
| serveur | production | `multer` | 2.5.0 | ^2.4.0 | MIT |
| serveur | production | `nodemailer` | 10.6.0 | 10.6.0 | MIT-0 |
| serveur | production | `sanitize-html` | 2.18.2 | ^2.17.7 | MIT |
| serveur | production | `web-push` | 3.6.7 | ^3.6.7 | MPL-2.0 |
| serveur | production | `zod` | 4.6.7 | ^4.6.5 | MIT |
| site | développement | `@types/react` | 19.3.0 | ^19.2.18 | MIT |
| site | développement | `@types/react-dom` | 19.3.0 | ^19.2.7 | MIT |
| site | développement | `@vitejs/plugin-react` | 6.1.1 | ^6.1.1 | MIT |
| site | développement | `oxlint` | 1.83.0 | ^1.81.0 | MIT |
| site | développement | `vite` | 8.3.0 | ^8.3.0 | MIT |
| site | production | `@dnd-kit/core` | 6.3.1 | ^6.3.1 | MIT |
| site | production | `@dnd-kit/sortable` | 10.0.0 | ^10.0.0 | MIT |
| site | production | `@dnd-kit/utilities` | 3.2.2 | ^3.2.2 | MIT |
| site | production | `@fontsource-variable/inter` | 5.3.0 | ^5.3.0 | OFL-1.1 |
| site | production | `@fontsource-variable/sora` | 5.3.0 | ^5.3.0 | OFL-1.1 |
| site | production | `@fontsource/ibm-plex-sans-arabic` | 5.3.0 | ^5.3.0 | OFL-1.1 |
| site | production | `@tiptap/pm` | 3.31.3 | ^3.31.3 | MIT |
| site | production | `@tiptap/react` | 3.31.3 | ^3.31.3 | MIT |
| site | production | `@tiptap/starter-kit` | 3.31.3 | ^3.31.3 | MIT |
| site | production | `dompurify` | 3.5.1 | ^3.5.1 | (MPL-2.0 OR Apache-2.0) |
| site | production | `i18next` | 26.4.2 | ^26.4.2 | MIT |
| site | production | `i18next-browser-languagedetector` | 8.2.1 | ^8.2.1 | MIT |
| site | production | `lucide-react` | 1.47.0 | ^1.47.0 | ISC |
| site | production | `pdfjs-dist` | 6.5.438 | ^6.5.438 | Apache-2.0 |
| site | production | `react` | 19.3.0 | ^19.2.8 | MIT |
| site | production | `react-dom` | 19.3.0 | ^19.2.8 | MIT |
| site | production | `react-i18next` | 17.0.14 | ^17.0.14 | MIT |
| site | production | `react-router-dom` | 7.18.7 | ^7.18.7 | MIT |
| site | production | `tesseract.js` | 7.0.0 | ^7.0.0 | Apache-2.0 |

Services extérieurs utilisés par l'application (pas des composants de code) : la base MariaDB, l'envoi de courriels par le serveur de messagerie configuré dans le `.env`, les notifications du navigateur (Web Push). Leurs conditions sont celles de l'hébergeur et des fournisseurs choisis.
