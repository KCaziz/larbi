# Passation de la session 1 — état au 23/12/2026 au soir

Message de départ à coller dans la prochaine session 1 :

> Reprends la session 1. Lis d'abord MESSAGE_SESSION_1_SUITE.md, TRI_LIGNES_PARTIELLES.md, puis test.txt. Continue la gestion de projet commune là où elle s'est arrêtée.

## Règles qui restent valables

- Tests légers seulement : les fichiers touchés, la cohérence (`tests/consistency/data.test.js`) et, si une route change, `tests/security/authorization.test.js` et `tests/security/p5-01-audit.test.js`. Pas de suite complète ni de test navigateur sans demande.
- Ne pas arrêter le serveur du port 4000. Ne jamais lire le `.env`. La base est le conteneur Docker `larbi_mariadb_dev`.
- Pas de zip, pas de commit, pas de mise en ligne sans demande de l'utilisateur.
- test.txt (CRLF) : ne rien supprimer. Ajouter seulement « ; FAIT 23/12 (R58-n) : … » et passer `[~]`/`[ ]` en `[x]`. La session 2 écrit en même temps : relire le fichier juste avant d'écrire et ne toucher que ses propres lignes.
- SUIVI_RECETTE.md : la dernière ligne écrite est **R58-61**. La suivante est R58-62.
- Migrations de la session 1 : plage 20270409… à 20270430…. La dernière utilisée est **20270419120000_project_obligation_official_status** (appliquée à la base de dev et aux 12 bases de test, ajoutée à mise-a-jour-base.sql). La session 2 commence à 20270501….
- Chaque migration est ajoutée à `larbi-en-ligne/mise-a-jour-base.sql` avec le script `add_migration.py` du scratchpad (il peut avoir disparu : il suffit alors d'ajouter le contenu du `migration.sql` à la fin du fichier, avec l'en-tête habituel).
- Textes de l'écran : jamais « client », « classeur », « onglet », « formule(s) », ni de texte vide (le test de cohérence le vérifie).
- Une nouvelle raison d'erreur côté serveur doit être ajoutée à la liste `REASONS` de `client/src/pages/entreprise/Invoicing.jsx` avec son texte dans `business.inv.errors` (fr, en, ar).
- Courtier et Bourse Lab : phase 2, ne pas les faire.

## Ajout du 23/12, fin de nuit (R58-53 à R58-56)

- R58-53 : responsables et valideurs en vrais membres (migration 20270418120000) ; R58-54 : T0 révisé et propagation du retard aux successeurs (R05, R13).
- R58-55 : vérifications et compléments (avancement limité à la référence, horizon de trésorerie, risques consolidés, alerte de surcharge masquée en E, tableau des tâches multi-projets GET /projets/taches).
- R58-56 : droits, mandats, transitions (requalification après changement de statut, prérequis GP03→GP04 et GP04→GP05, affiliation des embauches, modèle secondaire seulement avec `confirmModels: true`).
- Gestion de projet commune : il reste environ 27 lignes (GP-F01, GP-F03, GP-F08, GP-F11, GP-F13, GP-F20, R01, R03, SOC-F001, SOC-F004, SOC-F009, SOC-F011, SOC-F014, SOC-F016, SOC-F027, SOC-F034, SOC-F046, MOD18, DATA-09, DATA-10, DATA-12, DATA-30, DATA-31, DATA-37, DATA-47, DATA-49, BMC-108).
- Le zip n'est pas refait ; le site est recompilé.

## Ajout du 23/12, nuit (R58-51, R58-52)

- R58-51 : étapes J0 à J6, LAT1, LAT2 complétées (objectif provisoire, diagnostic, planning de référence, fonds confirmés, leçons, suivi des obligations, action et prochaine revue d'une pause, preuve de l'abandon). Les tests de projet ont été adaptés : jalons datés, un facteur SWOT dans les dossiers.
- R58-52 : modules masqués selon le mode (`server/src/utils/projectModuleRules.js`, route GET /projets/:id/modules, `client/src/pages/entreprise/ProjectModules.jsx`) ; alerte et Gantt de surcharge.
- Gestion de projet commune : il reste 73 lignes sur 119 (liste : script de comptage dans TRI_LIGNES_PARTIELLES.md, chantier « Gestion de projet commune »).
- Une session 3 reprend le travail de la session 2 (SRV, RGL, BOT, MES, REC, ECR, petites familles, voir la partie 2 de TRI_LIGNES_PARTIELLES.md). La session 1 reste sur la gestion de projet commune et ne touche pas à ces familles.

## Ajout du 23/12, fin de soirée (R58-50)

- Fait : filtres des alertes et de l'analytique gardés au retour (R14) ; chronogramme en jours (D/S/M), limite par unité 730 j / 104 s / 104 m (raison `windowBeyondUnit`), durée et jalons sur le Gantt (GP-F15) ; test de bout en bout « titulaire seul » PUB-02 (D01).
- Pas de migration. Nouveau fichier `client/src/lib/useKeptFilters.js` (filtres gardés dans sessionStorage).
- Test : finProjectGovernance 13/13 ; tests de projet et cohérence 119/119 ; build OK. Pas de test navigateur.
- test.txt : 1572 faites, 534 partielles.
- À savoir : `client/src/pages/projets/projectModels.js` a des fins de ligne `\r\r\n` (déjà ainsi) ; ne pas les « réparer » au passage.

## Ajout du 23/12 au soir (R58-49)

- Fait : accueil des projets en cartes de pilotage, filtres et position gardés (GP-F07, SOC-F008) ; reprise d'un Canvas approuvé (GP-F14, SOC-F018) ; écarts révisé / réel avec preuve et horizon indicatif (SOC-F023, MOD07) ; approbation des changements selon le mode, avec délégation et comité (SOC-F036, MOD14, DATA-43, D03) ; versions du calcul des mesures et relevés (DATA-50).
- Migration `20270417120000_project_change_delegation`, appliquée en local et aux 12 bases de test, ajoutée à `mise-a-jour-base.sql`. **Le zip n'est pas refait** depuis.
- À savoir : `npm run reprise` a dit « client Prisma à jour » alors qu'il ne connaissait pas les nouvelles colonnes ; il a fallu lancer `npx prisma generate --config prisma7.config.ts`.
- Test : `tests/functional/finProjectGovernance.test.js` (9/9) ; tests de projet, cohérence, autorisations et OpenAPI 176/176.
- test.txt : 1569 faites, 537 partielles, 40 ouvertes.

## Ce qui a été fait aujourd'hui (session 1)

- Tri des 603 lignes partielles et ouvertes : **TRI_LIGNES_PARTIELLES.md** (à coder session 1 et 2, client, recette, phase 2, hors code).
- Gestion de projet commune, 15 lignes passées en fait (R58-45 à R58-48) :
  - suivi des actions de revue avec preuve (SOC-F038), revue liée à une demande de changement (DATA-42) ;
  - version du planning figé (DATA-19), type de lien fin-début / début-début / fin-fin (DATA-21) ;
  - flux du porteur rapprochés des paiements réels (SOC-F031, DATA-38) ;
  - coûts directs/indirects et TVA récupérable par ligne (SOC-F028), trésorerie prévisionnelle sur 36 mois par scénario (SOC-F029, GP-F18) ;
  - versions et date d'effet de la qualification (DATA-08), version d'origine du modèle protégée (GP-F04, SOC-F006) ;
  - mandat de projet affecté à des collaborateurs du cabinet (DATA-48).
- Migrations nouvelles, appliquées en local et ajoutées au SQL : `20270415120000_review_change_link`, `20270416120000_project_mandate_assignees` (plus 20270412 à 20270414 des jours précédents, pas encore en ligne).

## État

- test.txt : 1558 lignes faites, 548 partielles, 40 ouvertes.
- Rien n'est commité, le zip n'est pas refait, rien n'est en ligne depuis la dernière mise à jour.
- Aucune suite complète n'a été relancée depuis ces changements. Le dernier échec connu hors de mon code : « account types » dans `tests/e2e/admin-audit-journey.test.js` (bouton `fr.admin.accountTypes.add` introuvable), non regardé.

## Prochaines étapes, dans l'ordre

1. Gestion de projet commune, environ 105 lignes restantes (voir TRI_LIGNES_PARTIELLES.md, chantier « Gestion de projet commune ») :
   - les cinq points prévus (GP-F14, GP-F07, SOC-F008, SOC-F023, SOC-F036, DATA-50) sont faits (R58-49) ;
   - R14, GP-F15 et D01 sont faits (R58-50) ;
   - restent les autres lignes du chantier dans TRI_LIGNES_PARTIELLES.md.
2. Recherche (54 lignes) : objets manquants, filtres par statut et période, tri, pagination.
3. Cas de recette TST (36 lignes) : petits calculs manquants.
4. Indicateurs : courbe en S et alerte « estimation > budget » (19 lignes), taux d'activité RH, score initial et gain en formation.
5. Compléments d'écrans ECR (13 lignes), feuilles de temps (6 lignes, fonction entière à créer : à confirmer avec le client).

## En attente du client (ne pas coder sans réponse)

- Délai de traitement (SLA) : 35 jours provisoires (33 lignes IND).
- Poids du score de qualité (25 lignes IND).
- Retraitements de l'EBE (19 lignes IND).
- Référentiel de règles des modèles GP06, GP07, GP09, GP10 (4 lignes).
- Paie hors de la recherche : à confirmer (4 lignes REC).
- Seuil de risque « élevé » : 15/25 dans le projet, 10 dans les tableaux de bord.
- Statuts incompatibles avec l'embauche.
- Contenu des étapes du financement participatif.

## Ce qui reste de la session 2 (écrans, parcours, copilote, mesures) — état au 23/12/2026 au soir

Écrit par la session 2. Les lignes ci-dessous sont celles de ses familles ; la session 1 peut les reprendre.

### Repères
- SUIVI_RECETTE.md : la dernière ligne de la session 2 est **R60-59** (la suivante est R60-60). Depuis le 23/12 au soir, la session 2 est reprise par une nouvelle discussion (l'ancienne fait tourner les tests navigateur).
- Migrations de la session 2 : plage 20270501… et suivantes. La dernière utilisée est **20270508120000_payroll_frozen_totals** (avant : 20270507 registre des anomalies comptables, 20270506 historique du revenu récurrent, 20270505 alertes d'indicateurs, 20270501 rôle formateur, 20270502 achat rattaché à une prestation, 20270503 parcours du financement participatif, 20270504 remboursements d'emprunt). Toutes sont dans `larbi-en-ligne/mise-a-jour-base.sql` et appliquées aux bases de test, pas encore en ligne.
- Avant la mise en ligne : définir `SECRETS_KEY` dans le `.env` du serveur (sinon la clé vient de `JWT_SECRET`, et un changement rend illisibles les fichiers chiffrés, les données RH et la double authentification).
- Aucune suite complète n'a été relancée après les lots R60-34 à R60-55 ; seuls les tests des fichiers touchés, la cohérence (écrans, données, contrat des routes) et les autorisations ont tourné, tous au vert.

### Fait le 23/12 au soir par la nouvelle session 2 (R60-56 à R60-59)
- R60-57 — Copilote : étapes de création (BOT-012), prochaine action (BOT-023), coût rendu unitaire après réception (BOT-087).
- R60-58 — Recherche : fourchette de montant, tri, statut et montant de chaque résultat, pages ; nouveaux objets cherchables (état de stock, lots, réceptions, livraisons, sites et ateliers, contrôles qualité, jalons de la start-up). 17 REC faites, 10 complétées en partiel. Raison nouvelle `amountRangeInverted`.
- R60-59 — Mesures : MES-0269 (mouvements du revenu récurrent), 0605 (compatibilité des offres), 0593 (routage du besoin), 0465 (contrôle d'ensemble des livres), 0473 (registre des anomalies et taux de correction), 0554 (totaux de paie figés à la validation). Restent : MES-0551 (bulletin rectificatif versionné), 0247/0250/0290/0391 (budget versionné avec révision approuvée), 0005/0006/0025 (pas de date de collecte ni de liste d'étapes du diagnostic), 0656 (attend le client).
- Copilote : coût unitaire des derniers ordres (BOT-019, 098), contrôles du passeport (BOT-022, 099), personnes disponibles (BOT-049), besoin de trésorerie du voyage (BOT-103), Incoterm (BOT-104), change à 5 % (BOT-105), créance export prouvée (BOT-088, 107). Fichiers : `finCopilotMore.service.js`, `passportReadiness` dans `finPassport.service.js`, `Tools.jsx`, textes `business.tools.copilot.*`. Pas de migration.

### Fait aujourd'hui (R60-34 à R60-55)
- Rôle formateur, couverture des échéances vue par le financeur, achats rattachés aux prestations, parcours d'étapes du financement participatif (libellés en attente du client).
- Rentabilité ouverte à la micro-entreprise ; remboursements d'emprunt et cumul payé ; acheter ou louer avec flux actualisés.
- Alertes sur n'importe quel indicateur (seuil de la personne, une alerte par franchissement, accusé de lecture, données de plus de 30 jours ignorées — décision de l'utilisateur).
- État des livres sur la trésorerie, rotation du stock sur l'écran Stocks de la PMI, discipline des clôtures sur le passeport de l'auto-entrepreneur, apport relatif et reste à financer dans le comparateur de dispositifs, âge de la source dans le bulletin réglementaire.
- Copilote : commerce extérieur, goulot, commandes, factures finançables, dossiers partagés, coût d'acquisition, effet d'une levée, rentabilité des missions.

### À coder (ne dépend que de nous)
1. **Copilote (BOT, 36 partielles)** : questions qui ouvrent l'écran sans reprendre le chiffre. Les plus simples :
   - faits en R60-56 : BOT-019, 022, 049, 088, 098, 099, 103, 104, 105, 107 ;
   - faits en R60-57 : BOT-012, 023, 087 ;
   - réponses par module BOT-026 à BOT-042 (facturation, trésorerie, BFR, crédit, leasing, paie, congés, stock, veille, clôture…).
2. **Mesures (MES, 26 partielles)** :
   - MES-0005, 0006, 0025 : le diagnostic initial et le centre des actions n'ont pas de date de collecte ni de liste d'étapes ;
   - MES-0269 : décomposition du revenu récurrent mensuel (nouveau, expansion, réduction, perdu) ;
   - MES-0465 : contrôle d'ensemble de la balance ; MES-0473 : historique des anomalies hors cabinet ;
   - MES-0551, 0554 : bulletin de paie rectificatif versionné et total figé à la validation (demande un modèle) ;
   - MES-0593 : routage du besoin selon montant, durée et garanties ; MES-0605 : compatibilité automatique des offres ;
   - MES-0247, 0250, 0290, 0391 : variation de budget « révisé approuvé − initial » : il faudrait des budgets versionnés avec approbation des révisions ;
   - les MES des écrans de projet ECR-0177 à 0182 (budget, marge à terminaison, jalons à temps, indice de retard) sont pour la session 1.
3. **Écrans (ECR, 13 partielles)** :
   - ECR-0154 et ECR-0135 : numéro de version de la grille du quiz et version figée des indicateurs (laissés de côté, faible gain) ;
   - ECR-0026 et ECR-0197 : la clé de répartition des frais fixes n'est pas définie (client) ;
   - ECR-0358 : multi-devise du simulateur d'import ;
   - ECR-0015, 0016, 0189, 0322, 0349 : exports asynchrones, PDF produit par le serveur, exports programmés (tâche de fond et choix d'une bibliothèque PDF) ;
   - ECR-0052, ECR-0071 (part restante), ECR-0348 : envoi planifié (tâche de fond) ; ECR-0056 : courriel ou SMS des notifications.
4. **Recherche (REC, 61 partielles et 7 ouvertes)** : 25 lignes de projet attendent l'indexation de leurs objets (dépenses, budgets, feuilles de temps, indicateurs) ; 7 lignes portent sur des modules absents (forum, marchés pédagogiques, bourse fictive, mise en relation) ; la RH et la paie restent hors de la recherche (à confirmer).
5. **Petites familles** : PAR-0049, 0061, 0093 ; DEC-002, 006, 009, 011 (DEC-007 : trois environnements, hors code) ; ORD-L4 (collaboration et API de la gestion de projet, à décider avec le client).

### Ne pas coder sans décision
- **Hébergeur (SRV, 16 ouvertes et une partie des 77 partielles)** : sauvegardes, reprise, test de charge, audit externe, déploiement. L'utilisateur a dit de ne pas y toucher pour le moment. Les lignes « services par module » (SRV-0168 à 0188) sont à vérifier écran par écran.
- **Règles réglementaires (RGL, 49 partielles et 2 ouvertes)** : le cadre (barèmes versionnés, révision puis approbation) est en place ; les valeurs doivent être validées par un expert. RGL-0003 et RGL-0029 attendent le client.
- **Phase 2** : courtier (DRT-009, TDB-119, BOT-073) et Bourse Lab (BOT-074).
- **Client** : contenu des étapes du financement participatif (TDB-117), objectifs « Finance » par profil (MES-0174), mentions de facture du décret 05-468, OCR « sans IA ».

## Ajout du 23/12, nuit (R58-59 à R58-61) — session 1
- R58-59 : SOC-F011 (obligations proposées par les règles, bouton « Ajouter au projet », impérative jamais « sans objet ») et SOC-F014 (SWOT interne/externe, confiance, preuve).
- R58-60 : GP-F01, SOC-F001 (lien « Nouveau projet » sur le tableau de bord, responsable et T0 préremplis, aperçu puis confirmation) ; GP-F03, SOC-F004 (démarrage du dossier composé : modèle combiné, extensions, aperçu serveur POST /entreprise/projets/:id/dossier/apercu, confirmation explicite ; extension incompatible refusée : « employeur » pour PUB-02, « devises » sans fonction fx — EXTENSION_LIMITS, valeurs par défaut à confirmer ; obligations sans doublon).
- R58-61 : SOC-F016, GP-F13 : J3 exige au moins un objectif validé (un projet sans objectif n'est plus approuvé). 9 fichiers de tests de projet ont reçu un objectif validé dans leurs dossiers.
- Pas de nouvelle migration (la dernière reste 20270419120000_project_obligation_official_status). Build client fait. Zip à refaire avant la mise en ligne. Port 4000 pas redémarré.
- Test navigateur project-dossier-journey.test.js adapté (clic « Voir l'aperçu » puis « Créer ») mais NON relancé ; un test navigateur qui approuve un projet sans objectif validé échouera maintenant (noSmart).
- Tests passés : finProjectWork + Dossier + Combined + autorisations + p5-01 + data + OpenAPI 79/79 ; 9 fichiers J3 77/77.
- RESTE (gestion de projet commune) : BMC-108 (seuil, coût, responsable, échéance du test de chaque hypothèse : ajouter ces champs à hypothesisSchema et à l'écran), SOC-F009 (états vides : 0 confirmé / donnée manquante / sans objet), GP-F11 (rappel de revue non envoyé), GP-F08 (onglets de l'espace projet selon le mode), GP-F20 (architecture cible : instance distincte, isolation), MOD18 (écran stock/voyage distinct de GP02).

## Mise à jour de la session 2 (24/12)

Dernière ligne de suivi de la session 2 : **R60-62**. Dernière migration de la session 2 : **20270509120000_quiz_grading_version** ; la prochaine libre est 20270510120000.

Fait depuis la section précédente :
- R60-60 recherche : lignes de budget de projet, affectations, éléments HSE, actions de risque et relances sont cherchables ; 12 lignes REC fermées.
- R60-61 copilote : 19 lignes BOT fermées (comparer les financements, acheter un équipement, chiffres du thème joints aux questions de thème).
- R60-62 quiz : numéro de version de la grille de correction (ECR-0154), gardé sur chaque tentative et affiché au résultat.
- Mesures : rien de plus à fermer chez moi. Les mesures de projet (MES-0076 à 0124) sont des écrans de la session 1.

Deux contrôles de cohérence échouent à cause de travaux en cours qui ne sont pas à la session 2 :
- la route GET /fin/entreprise/projets/taches de ProjectsTaskBoard.jsx n'est pas au contrat des routes (session 1) ;
- le texte firm.pilotProgress.title manque en français (fichier AccountingFirm.jsx, autre session).

Reste à la session 2 : seulement ce qui attend le client ou l'hébergeur. Avant la mise en ligne : SECRETS_KEY dans le .env du serveur, puis la suite complète.


## Point du 24/12 (fin de journée) — seule session au travail

Fait aujourd'hui (R58-79 à R58-86) : retraitements de l'EBITDA, rapprochement bancaire des encaissements, churn clients, exports en arrière-plan avec lien signé, antivirus des fichiers déposés, recherche RH avec droits, onglets Tâches / Documents / Décisions / Clôture du dossier de projet, rejeu idempotent sur toutes les écritures de projet, SWOT du portefeuille, fiche BMC allégée, onze mesures de budget de projet, ETag des listes, version des formules dans les instantanés, copilote par droit, formations recommandées par niveau, matrice d'exposition par pays et instrument, conditions d'application des règles, orientation du besoin de financement par garantie.

Dernière ligne de suivi : R58-86. Dernière migration : 20270513120000_reg_rule_conditions (déjà dans mise-a-jour-base.sql). Prochaine migration libre : 20270514120000.

Reste dans test.txt (141 partielles, 36 ouvertes) :
- SRV (84) : file d'événements, métriques, liens signés, chiffrement, double authentification, sauvegardes — surtout de l'hébergement ; vérifications de routes SRV-0168 à SRV-0188 non faites.
- REC (30) : filtres de recherche manquants (REC-003, 006, 007), imports et correspondances du cabinet (REC-165, 166), filtres des financeurs (REC-169 à 173).
- ECR (11), RGL (11), MES (6), DEC (5), PAR (3 : étapes guidées en écran propre), TDB-119, FAC-017, CAL-0661.
- Deuxième phase décidée par le client : courtier (DRT-009, TDB-119, BOT-073), Bourse Lab (BOT-074, TST-00226 à 00228), feuilles de temps (TST-00162), API ouverte aux tiers (ORD-L4).

Avant la mise en ligne : suite complète avec les tests navigateur, corriger l'échec « account types » de l'administration et les tests navigateur qui approuvent un projet sans objectif validé ; SECRETS_KEY dans le .env en ligne ; refaire le zip ; importer mise-a-jour-base.sql.
