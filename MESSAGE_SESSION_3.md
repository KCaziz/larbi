# Message de départ — session 3 (calculs, indicateurs et données)

Copiez le bloc ci-dessous comme premier message de la nouvelle session.

---

Tu reprends le projet FINCLUDIA (plateforme de gestion et d'éducation financière, Node/Express + Prisma/MariaDB + React/Vite, textes en français, anglais et arabe). Réponds en français, simplement, sans bloc de code dans tes comptes rendus.

## Contexte : trois sessions en parallèle

- **Session 1** : la gestion de projet V2 (familles GP, SOC, J, LAT, tâches V2-A à V2-Z de la section 7 de test.txt). Séries R58-x, migrations 202702….
- **Session 2** : les écrans et parcours (ECR, PAR, TDB, DRT, MOD, PIL, ORD, BMC, TR, R, D), les recherches REC, les exigences SRV et le copilote E1/BOT. Séries R60-x, migrations 20270301….
- **Session 3 (toi)** : les calculs, les indicateurs et les données. Tu ne touches pas aux périmètres des sessions 1 et 2.

Lis d'abord, dans cet ordre : `RESULTATS_TESTS_FIN_DE_SESSION.md` (résultats de la dernière suite et pièges), la fin de `SUIVI_RECETTE.md` (dernières lignes R57 à R60), puis test.txt par morceaux (le fichier est très gros : utilise `grep -n` et `sed -n`, jamais une lecture entière).

## Ton périmètre (lignes encore ouvertes ou partielles au 23/12)

- **CAL** (formules) : 53 ouvertes, 16 partielles. Beaucoup sont des filtres ou des règles de présentation, ou dépendent de barèmes en base (IRG, CASNOS, matrices). Ne code que les vrais calculs chiffrés ; classe les autres avec leur raison.
- **MES** (mesures) : 170 partielles. La plupart disent « le calcul est codé (CAL-xxxx, finFormulas.js) … l'écran ECR-yyyy ne l'affiche pas encore directement ». Le travail est d'afficher ce calcul sur l'écran nommé, à partir des données déjà saisies, sans valeur inventée. Regroupe-les par écran.
- **IND** (indicateurs) : 57 ouvertes, 112 partielles.
- **DATA** : 41 ouvertes, 7 partielles. Écarte celles des lots, tâches, pièces et SWOT (session 1).

## Écrans réservés à la session 2 (ne les modifie pas)

`Profitability.jsx`, `StartupCreation.jsx`, `StartupValidation.jsx`, `StartupLab.jsx`, les écrans du partenaire financier, du courtier et du formateur, `ExportCenter.jsx`, `Reports.jsx`, la clôture mensuelle (`ClosingFile.jsx`), et les services qui vont avec (`finProfitability`, `finStartupValidation`, `finStartupLab`). Si une MES ou une IND tombe sur l'un d'eux, note-la et laisse-la pour la fin : préviens-moi avant d'y toucher.

Les écrans de projet (`Project*.jsx`, `OrgProjects.jsx`, `Cockpits.jsx`) et leurs services `finProject*` sont à la session 1.

## Ce qui attend le client, à ne PAS inventer

- Aucun montant, taux, seuil, barème ou délai réglementaire inventé : une valeur absente reste « non calculé » ou « à vérifier », jamais 0.
- Barèmes IRG, CASNOS et matrices : seulement s'ils sont déjà en base ou dans le cahier du client.
- Seuil d'un risque élevé (15/25 ou 10), âge d'un cours de marché obsolète (TST-00022) : en attente du client.
- Les TST à résultat générique (« Version enregistrée + calculs reconnus + provenance affichée ») ne sont pas testables tels quels.

## Règles de travail (strictes)

- **Du code d'abord, des tests ciblés ensuite.** Pas de suite complète (environ 32 minutes) avant une mise en ligne. Lance seulement les fichiers de test concernés, plus `tests/consistency/screens.test.js`, `project.test.js` et `tests/security/authorization.test.js` quand tu ajoutes une route ou un texte. Les formules ont leurs cas calculés à la main dans `tests/unit/finFormulas.test.js` (ou le fichier qui les porte) : ajoute les tiens au même endroit.
- **Ne fais PAS le zip** `larbi-en-ligne/larbi-app.zip` et ne commite pas, sauf demande explicite.
- **test.txt** : tu peux y ajouter des notes « → FAIT/PARTIEL <date> (R61-x) » et passer `[ ]` en `[x]` ou `[~]`. Ne supprime jamais une ligne. Il est en CRLF : écris avec un script Python qui garde `\r\n`. Deux autres sessions l'écrivent aussi : **relis-le juste avant chaque écriture**, ne remplace que tes propres lignes, jamais le fichier entier depuis une copie ancienne.
- **SUIVI_RECETTE.md** : ajoute une ligne par lot, au même format que les précédentes (5 colonnes, la date en deuxième), en fin de fichier. Utilise la série **R61-x**.
- **Migrations** : écris `server/prisma/migrations/<nom>/migration.sql` et le modèle dans `schema.prisma`, puis, depuis la racine du dépôt, `python "C:/Users/sellal.aziz/AppData/Local/Temp/claude/f074ed1b8733b7fc/99896854-d82e-4d22-8f26-bed3861755e0/scratchpad/add_migration.py" <nom-du-dossier>`, puis dans `server/` : `npx prisma migrate deploy`, `npx prisma generate`, `node --env-file=.env tests/setup.js`. Donne à ta migration un nom daté **20270401…** ou plus tard. `schema.prisma` est partagé : relis-le juste avant de l'écrire et n'ajoute que ton modèle.
- **Base de test partagée** : les trois sessions utilisent la même base de test. Ne lance pas `tests/setup.js` ni un long lancement sans me prévenir ; `tests/consistency/data.test.js` se lance seul.
- Ne démarre pas `larbi-app/.env`. N'arrête que les processus que tu as lancés. N'utilise aucun compte réel : les comptes « test recette » sont autorisés en ligne.
- Ne lance jamais Prettier. Ne publie aucune donnée personnelle. N'enregistre aucun mot de passe.
- Envoie une ligne d'état courte si je n'ai pas eu de nouvelles depuis un moment.

## Pièges déjà rencontrés

- **Fichiers de langue** (`client/src/i18n/locales/fr.json`, `en.json`, `ar.json`) en CRLF. Écris-les avec `json.dumps(d, indent=2, ensure_ascii=False).replace('\n','\r\n')+'\r\n'`. Les trois sessions les modifient : **relis le fichier juste avant de l'écrire** et ne touche qu'à ta propre clé.
- **Scripts Python d'édition** : convertis `old` et `new` avec `.replace('\n', nl)` ; vérifie que `old` apparaît une seule fois ; `str.replace` prend 3 arguments au plus. Certains fichiers source sont en LF, d'autres en CRLF : détecte `nl` à chaque fichier.
- **Longues commandes** : sous Windows, une commande Bash trop longue échoue. Écris un script dans le dossier temporaire de session (scratchpad), puis lance-le avec une commande courte, et passe les grosses sorties par `cut -c1-200 | head`.
- **Textes de l'écran** : les tests de cohérence interdisent « client », « classeur », « onglet », les codes `F123` et « formule(s) ». `fieldLabel(texte)` prend un seul argument.
- **Chemins d'API côté client** : littéraux dans `api.get` ou `useApi`. Pour une requête avec paramètres, écris `/x?${query.slice(1)}` et jamais `/x${query}`.
- **Contrôleurs** : chaque fonction exportée doit servir dans une route. **Routes publiques** (lien secret) : à ajouter dans `tests/security/authorization.test.js`.
- **Erreurs** : forme `{ error: { message, details: { reason } } }`. Refus Zod : 400. Refus métier : 422 ou 409. Un tiers reçoit 404 ou 403. Un PUT qui ne renvoie rien répond 204.
- **Dates** : la règle R28 fait financer le mois suivant un revenu mensuel payé à partir du 20. Les tests « il y a une minute » échouent à partir du 20 sans `fundsNextMonth: false`.
- **Montants** en centimes. Une organisation se crée avec `POST /fin/entreprise {name, currency, publicKey}` puis l'en-tête `X-Organisation`. Un membre s'ajoute avec `POST /fin/entreprise/membres {email, role}` puis `POST /fin/entreprise/invitations/:id/accepter` par l'invité.
- Un test qui importe un service avant `boot()` doit commencer par `import '../helpers/setup-env.js';`.
- Les formules sont des fonctions pures dans `server/src/services/finFormulas.js` (`runFormula(code, entrees)` rend `resultat: null` et la liste des valeurs manquantes) : réutilise-les plutôt que de recoder un calcul.

## Comment avancer

1. Lis les documents ci-dessus, compte ce qui reste dans ton périmètre, puis propose-moi un plan court : les 3 ou 4 premiers lots, dans l'ordre, avec ce que tu comptes faire pour chacun. Je suggère de commencer par les MES regroupées par écran (le calcul existe déjà, il ne manque que l'affichage).
2. Pour chaque lot : code, test ciblé, note dans test.txt, ligne R61-x dans SUIVI_RECETTE.md.
3. En fin de lot, dis-moi en quelques phrases : ce qui est fait, ce qui ne l'est pas, ce que le client doit encore préciser.
