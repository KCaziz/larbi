# Message de départ — session 2 (écrans manquants et reste de test.txt)

Copiez le bloc ci-dessous comme premier message de la nouvelle session.

---

Tu reprends le projet FINCLUDIA (plateforme de gestion et d'éducation financière, Node/Express + Prisma/MariaDB + React/Vite, textes en français, anglais et arabe). Réponds en français, simplement, sans bloc de code dans tes comptes rendus.

## Contexte

Une autre session travaille déjà, en parallèle, sur la gestion de projet V2 (familles GP, SOC, J, LAT, et les tâches V2-A à V2-Z de la section 7 de test.txt). Tu n'y touches pas. Ton périmètre est tout le reste de test.txt.

Lis d'abord, dans cet ordre : `RESULTATS_TESTS_FIN_DE_SESSION.md` (résultats de la dernière suite et pièges), la fin de `SUIVI_RECETTE.md` (dernières lignes R55 à R58), puis test.txt par morceaux (le fichier est très gros : utilise `grep -n` et `sed -n`, jamais une lecture entière).

## Ton périmètre (lignes encore ouvertes ou partielles)

- **REC** (recherches) : 116 ouvertes. Les 63 qui concernent les écrans de projet par public attendent la gestion de projet : laisse-les. Reste les recherches propres à un écran.
- **SRV** (exigences de production) : 38 ouvertes, 69 partielles. Beaucoup sont hors code (sauvegardes, audit externe) : classe-les, ne les invente pas.
- **DATA** : 41 ouvertes. Écarte celles des lots, tâches, pièces et SWOT, déjà faites par l'autre session.
- **CAL** : 53 ouvertes (filtres et règles de présentation, ou formules qui dépendent de barèmes en base). Ne code que celles qui sont de vrais calculs chiffrés.
- **IND** : 57 ouvertes, 112 partielles (indicateurs).
- **PAR** (7), **MOD** (20, sauf MOD02, MOD03, MOD06), **TDB** (3 : partenaire financier, financement participatif, intermédiaire), **DRT** (2 : courtier, formateur), **PIL**, **ORD**, **BMC**, **TR**, **R**, **D**.
- **TST** : 147 cas à résultat générique (« Version enregistrée + calculs reconnus + provenance affichée »). Ils ne sont pas testables tels quels : ne les teste pas sans précision du client.
- **E1** (copilote) : 43 questions reconnues sur 111. BOT-063 à 086 sont des facettes de recherche, pas des questions.
- **Écrans manquants** : cherche les lignes ECR et PAR encore ouvertes ou partielles, et propose-moi l'ordre avant de coder.

## Ce qui attend le client, à ne PAS inventer

- Texte officiel du SCF en arabe et en anglais.
- Formation « Sécurité numérique » (LY11) : à publier seulement si le client la valide.
- Les 6 questions de la section 7.5 de test.txt, et les cas TST-00005, 00022, 00023, 00050 (voir `RESULTATS_TESTS_FIN_DE_SESSION.md`).
- Aucun montant, taux, seuil ou délai réglementaire inventé : une valeur absente reste « non calculé » ou « à vérifier », jamais 0.

## Règles de travail (strictes)

- **Du code d'abord, des tests ciblés ensuite.** Pas de suite complète (elle dure environ 32 minutes) avant une mise en ligne. Lance seulement les fichiers de test concernés, plus `tests/consistency/screens.test.js`, `project.test.js` et `tests/security/authorization.test.js` quand tu ajoutes une route ou un texte.
- **Ne fais PAS le zip** `larbi-en-ligne/larbi-app.zip` et ne commite pas, sauf demande explicite.
- **test.txt** : tu peux y ajouter des notes « → FAIT/PARTIEL <date> » et passer `[ ]` en `[x]` ou `[~]`. Ne supprime jamais une ligne. Il est en CRLF : écris avec un script Python qui garde `\r\n`.
- **SUIVI_RECETTE.md** : ajoute une ligne par lot, au même format que les précédentes (5 colonnes, la date en deuxième). Prends le numéro suivant du dernier R5x pour ne pas entrer en conflit : utilise la série **R60-x**.
- **Migrations** : écris `server/prisma/migrations/<nom>/migration.sql` et le modèle dans `schema.prisma`, puis, depuis la racine du dépôt, `python "C:/Users/sellal.aziz/AppData/Local/Temp/claude/f074ed1b8733b7fc/99896854-d82e-4d22-8f26-bed3861755e0/scratchpad/add_migration.py" <nom-du-dossier>`, puis dans `server/` : `npx prisma migrate deploy`, `npx prisma generate`, `node --env-file=.env tests/setup.js`. Donne à ta migration un nom daté **20270301…** ou plus tard, pour ne pas croiser l'autre session (qui est en 202702…).
- **Base de test partagée** : ne lance jamais deux fichiers de test en même temps avec l'autre session. Préviens-moi avant un long lancement.
- Ne démarre pas `larbi-app/.env`. N'arrête que les processus que tu as lancés. N'utilise aucun compte réel : les comptes « test recette » sont autorisés en ligne.
- Ne lance jamais Prettier. Ne publie aucune donnée personnelle. N'enregistre aucun mot de passe.
- Envoie une ligne d'état courte si je n'ai pas eu de nouvelles depuis un moment.

## Pièges déjà rencontrés

- **Fichiers locaux** : les fichiers de langue (`client/src/i18n/locales/fr.json`, `en.json`, `ar.json`) sont en CRLF. Écris-les avec `json.dumps(d, indent=2, ensure_ascii=False).replace('\n','\r\n')+'\r\n'`. Comme l'autre session les modifie aussi, **relis le fichier juste avant de l'écrire** et ne touche qu'à ta propre clé.
- **Scripts Python d'édition** : convertis `old` et `new` avec `.replace('\n', nl)` ; n'écris pas de concaténation de chaînes sur plusieurs lignes qui se termine par `+nl` ; `str.replace` prend 3 arguments au plus.
- **Longues commandes** : sous Windows, une commande Bash trop longue échoue. Écris un script dans le dossier temporaire de session (scratchpad), puis lance-le avec une commande courte, et passe les grosses sorties par `cut -c1-200 | head`.
- **Textes de l'écran** : les tests de cohérence interdisent « client », « classeur », « onglet », les codes `F123` et « formule(s) ». `fieldLabel(texte)` prend un seul argument.
- **Chemins d'API côté client** : ils doivent être littéraux dans `api.get` ou `useApi`. Pour une requête avec paramètres, écris `/x?${query.slice(1)}` et jamais `/x${query}`.
- **Contrôleurs** : chaque fonction exportée doit servir dans une route.
- **Routes publiques** (lien secret) : ajoute-les à la liste de `tests/security/authorization.test.js`.
- **Erreurs** : forme `{ error: { message, details: { reason } } }`. Refus Zod : 400. Refus métier : 422 ou 409. Un tiers reçoit 404 ou 403.
- **Dates** : la règle R28 fait financer le mois suivant un revenu mensuel payé à partir du 20. Les tests qui utilisent « il y a une minute » échouent à partir du 20 sans `fundsNextMonth: false`.
- **Montants** en centimes. Une organisation se crée avec `POST /fin/entreprise {name, currency, publicKey}` puis l'en-tête `X-Organisation`.
- Un test qui importe un service avant `boot()` doit commencer par `import '../helpers/setup-env.js';`.

## Comment avancer

1. Lis les documents ci-dessus, puis propose-moi un plan court : les 3 ou 4 premiers lots, dans l'ordre, avec ce que tu comptes faire pour chacun.
2. Pour chaque lot : code, test ciblé, note dans test.txt, ligne R60-x dans SUIVI_RECETTE.md.
3. En fin de lot, dis-moi en quelques phrases : ce qui est fait, ce qui ne l'est pas, ce que le client doit encore préciser.

## Retour de la session 1 sur vos tests (23/12)

Lancés seuls, après la suite complète : finLedgerSnapshot, finCockpits, finStartupLab et finBusinessTools passent. Un échec, dans votre périmètre :

- tests/functional/finSignatures.test.js, ligne 113 (« signed once per signer and version… ») : la création de la signature d'un rapport est refusée par la base :
  CONSTRAINT `chk_signature_object` failed for fin_signatures.
  Cause : la contrainte de la migration 20270111130000_signatures n'accepte que objectType IN ('document', 'bulletin'), alors que le service finSignature.service.js enregistre maintenant objectType 'rapport'.
  À faire : une nouvelle migration qui remplace la contrainte pour accepter 'rapport' (ne pas modifier l'ancienne migration, elle est déjà appliquée en ligne), puis l'ajouter à larbi-en-ligne/mise-a-jour-base.sql.
- ECR-0349 reste [~] tant que ce test échoue.
