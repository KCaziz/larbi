# Passation de la session 1 — état au 23/12/2026 au soir

Message de départ à coller dans la prochaine session 1 :

> Reprends la session 1. Lis d'abord MESSAGE_SESSION_1_SUITE.md, TRI_LIGNES_PARTIELLES.md, puis test.txt. Continue la gestion de projet commune là où elle s'est arrêtée.

## Règles qui restent valables

- Tests légers seulement : les fichiers touchés, la cohérence (`tests/consistency/data.test.js`) et, si une route change, `tests/security/authorization.test.js` et `tests/security/p5-01-audit.test.js`. Pas de suite complète ni de test navigateur sans demande.
- Ne pas arrêter le serveur du port 4000. Ne jamais lire le `.env`. La base est le conteneur Docker `larbi_mariadb_dev`.
- Pas de zip, pas de commit, pas de mise en ligne sans demande de l'utilisateur.
- test.txt (CRLF) : ne rien supprimer. Ajouter seulement « ; FAIT 23/12 (R58-n) : … » et passer `[~]`/`[ ]` en `[x]`. La session 2 écrit en même temps : relire le fichier juste avant d'écrire et ne toucher que ses propres lignes.
- SUIVI_RECETTE.md : la dernière ligne écrite est **R58-48**. La suivante est R58-49.
- Migrations de la session 1 : plage 20270409… à 20270430…. La dernière utilisée est **20270416120000_project_mandate_assignees**. La session 2 commence à 20270501….
- Chaque migration est ajoutée à `larbi-en-ligne/mise-a-jour-base.sql` avec le script `add_migration.py` du scratchpad (il peut avoir disparu : il suffit alors d'ajouter le contenu du `migration.sql` à la fin du fichier, avec l'en-tête habituel).
- Textes de l'écran : jamais « client », « classeur », « onglet », « formule(s) », ni de texte vide (le test de cohérence le vérifie).
- Une nouvelle raison d'erreur côté serveur doit être ajoutée à la liste `REASONS` de `client/src/pages/entreprise/Invoicing.jsx` avec son texte dans `business.inv.errors` (fr, en, ar).
- Courtier et Bourse Lab : phase 2, ne pas les faire.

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
   - reprise d'un Canvas approuvé (GP-F14) ;
   - vue de pilotage et filtres (GP-F07, SOC-F008) ;
   - écarts planning référence / révisé / réel avec preuve (SOC-F023) ;
   - approbation selon la délégation (SOC-F036) ;
   - DATA-50 : la version de calcul de chaque mesure est affichée (1.0) mais pas conservée avec un historique.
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
- SUIVI_RECETTE.md : la dernière ligne de la session 2 est **R60-55** (la suivante est R60-56).
- Migrations de la session 2 : plage 20270501… et suivantes. La dernière utilisée est **20270505120000_indicator_alerts** (avant : 20270501 rôle formateur, 20270502 achat rattaché à une prestation, 20270503 parcours du financement participatif, 20270504 remboursements d'emprunt). Toutes sont dans `larbi-en-ligne/mise-a-jour-base.sql` et appliquées aux bases de test, pas encore en ligne.
- Avant la mise en ligne : définir `SECRETS_KEY` dans le `.env` du serveur (sinon la clé vient de `JWT_SECRET`, et un changement rend illisibles les fichiers chiffrés, les données RH et la double authentification).
- Aucune suite complète n'a été relancée après les lots R60-34 à R60-55 ; seuls les tests des fichiers touchés, la cohérence (écrans, données, contrat des routes) et les autorisations ont tourné, tous au vert.

### Fait aujourd'hui (R60-34 à R60-55)
- Rôle formateur, couverture des échéances vue par le financeur, achats rattachés aux prestations, parcours d'étapes du financement participatif (libellés en attente du client).
- Rentabilité ouverte à la micro-entreprise ; remboursements d'emprunt et cumul payé ; acheter ou louer avec flux actualisés.
- Alertes sur n'importe quel indicateur (seuil de la personne, une alerte par franchissement, accusé de lecture, données de plus de 30 jours ignorées — décision de l'utilisateur).
- État des livres sur la trésorerie, rotation du stock sur l'écran Stocks de la PMI, discipline des clôtures sur le passeport de l'auto-entrepreneur, apport relatif et reste à financer dans le comparateur de dispositifs, âge de la source dans le bulletin réglementaire.
- Copilote : commerce extérieur, goulot, commandes, factures finançables, dossiers partagés, coût d'acquisition, effet d'une levée, rentabilité des missions.

### À coder (ne dépend que de nous)
1. **Copilote (BOT, 36 partielles)** : questions qui ouvrent l'écran sans reprendre le chiffre. Les plus simples :
   - pièces du passeport (BOT-022, BOT-099) ;
   - écart de coût unitaire (BOT-019, BOT-098) ;
   - étapes de création (BOT-012), prochaine action (BOT-023) ;
   - créance export avec un test sur données (BOT-088, BOT-107) ; coût rendu (BOT-087) ;
   - change à 5 %, Incoterm, besoin de trésorerie du voyage (BOT-103 à 105) ;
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
