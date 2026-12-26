# Audit de conformité : pièces jointes du client contre le site (26/12/2026)

Contrôle de chaque document envoyé par le client, confronté au code du site (serveur et écrans), aux tests et au suivi (SUIVI_RECETTE.md, archives/test_2026-12-24.txt, RESTE_A_FAIRE.md, plan.txt).

Règle d'arbitrage demandée : quand deux documents se contredisent, c'est le plus récent qui s'applique. Les messages directs du client (WhatsApp, captures 1.jpeg à 3.jpeg) comptent comme des documents à leur date.

Légende : **CONFORME** (la règle est dans le code, avec sa valeur exacte) · **ÉCART** (le code applique autre chose) · **MANQUE** (la règle n'est pas codée) · **HORS CODE** (relève de l'hébergeur, d'un expert ou de la phase 2).

---

## 0. Inventaire et ordre d'application

| Date | Document | Volume extrait |
|---|---|---|
| 04/10 | Conditions_bancaires_par_thematiques_et_segments.xlsx ; Tableaux_conditions_bancaires_mise_en_forme.xlsx | 238 + 190 lignes |
| 08/10 | Spécification des parcours fonctionnels.odt ; Cahier_des_Charges_Complet.xlsx | 2 484 + 2 150 lignes |
| 17/10 | FINCLUDIA contrat.docx ; ALGERIE_POSTE_CCP_REFERENTIEL_COMPARATEUR.xlsx ; REFERENTIEL_MAITRE_EXCEL_BLOCAGES_AZIZ.xlsx ; Charte graphique.odt | 241 + 408 + 2 559 + 36 |
| 26–27/10 | Partage_Gestion_Collective ; Cahier_des_Charges_Complet (1) ; Consolidé Moteur Budgétaire Unique ; Gestion Budgétaire Personnelle | 282 + 2 150 + 1 048 + 528 |
| 22–23/11 | Référentiel Pédagogique.docx ; Portefeuille.docx ; Référentiel Unique Professionnels Commerce Diaspora.xlsx | 21 398 + 2 478 + 17 885 |
| 07/12 | 9 cahiers par public (public_cible/01 à 09) | 66 770 lignes |
| 12/12 | complement/ : codes CNRC 2026 ; Référentiel Formes Publics Fiscal Social 2026 ; Statut auto-entrepreneurs | 10 768 + 354 + 3 662 |
| 15/12 | complement 2/ : Manuel schémas SCF ; Pays à risque GAFI/UE ; Référentiel juridique fiscal comptable 2026 ; Référentiel gestion de projet SWOT/SMART ; SCF officiel | 1 896 + 711 + 1 589 + 2 046 + 4 875 |
| 19/12 | complement 3/ : Paie RH ; Espace Cabinet ; Workflow validation comptable | 200 + 150 + 189 |
| 20/12 | FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs_Regles_et_Recette.docx | 281 |
| 21/12 | gestion de projet/ : cahier fonctionnel ; cahier développeur détaillé | 522 + 1 132 |
| 25/12 | commerce inter/ : Paiements, garanties, commerce international | 1 180 |

Au total, environ 170 000 lignes extraites. Les 9 cahiers par public et le référentiel unique de novembre sont générés : sur 81 000 lignes à identifiant, environ 13 000 seulement ont un contenu distinct (le reste répète les mêmes règles d'un écran à l'autre). L'audit a été mené sur le contenu distinct.

---

## 1. Synthèse

| Résultat | Nombre de points | Où |
|---|---|---|
| CONFORME | tous les documents, hors les points ci-dessous | sections 2 à 5 |
| ÉCART tranché | 1 | délai de la déclaration CNAS : 30 jours gardés (décision du 26/12), section 4.1 |
| MANQUE à coder | 4 blocs | capacité d'emprunt (CR05 à CR08, CR10), pénalités fiscales et sociales, taxes de formation et d'apprentissage, règles d'investissement étranger (I01, I02) |
| Livrables du contrat à produire | 3 | catalogue de données, inventaire des composants tiers, guide de prise en main |
| Traçabilité faible (code présent, cas de recette non rattachés par leur numéro) | 3 lots | 246 cas du commerce international, 306 cas de gestion de projet, 6 cas de calcul des cahiers par public |
| HORS CODE (hébergeur, client, phase 2) | 49 lignes | RESTE_A_FAIRE.md (21 hébergeur, 6 règles du client, 22 phase 2) |

Aucune valeur chiffrée vérifiée n'est fausse dans le site. Les écarts sont des règles absentes, pas des règles mal appliquées, sauf le délai CNAS, qui est un choix déjà fait par vous le 16/12 et que la règle « le plus récent gagne » remet en cause.

---

## 2. Documents d'octobre (budget personnel, crédit, comparateur, charte, contrat)

### 2.1 Conditions bancaires (04/10) — CONFORME
- Toutes les valeurs des deux classeurs se retrouvent dans les données du comparateur, y compris les frais de carte (1 790 ; 14 000 ; 29,41 ; 420,17 ; 840,34 ; 426,89 DA), dans la migration `20261006204702_comparator_data`.

### 2.2 Spécification des parcours (08/10) — sans objet
- Ses identifiants C01 à C40 sont des plages de réutilisation (« C09-C12 : réutiliser… »), pas des exigences vérifiables. Les parcours eux-mêmes sont repris par les documents plus récents.

### 2.3 Cahier des charges complet (08/10 et 26/10) — CONFORME
- 29 formules CAL sur 30 citées dans le code. La 30e est remplacée par le cahier consolidé du 26/10 (plus récent).

### 2.4 Référentiel maître « blocages » (17/10)
- **CONFORME :**
  - les 13 constantes de l'onglet 25 (âge adulte 19, âge minimal 13, taux d'effort maximal 30 % hors immobilier, vigilance dette 20 %, réserve 1/3/6 mois, enveloppe 80 % et 100 %, données périmées 30 jours, offre à revoir 30 jours, offre exclue 60 jours, confiance minimale 0,60) dans `finAlerts.js` et `finHealth.js` ;
  - SNMG 24 000 DA, CNAS 9 % / 25 % / 0,5 % ;
  - barème IRG des tranches (0 / 23 / 27 / 30 / 33 / 35 %) ;
  - santé financière, barème B en 7 dimensions (25/20/20/15/10/5/5). La dimension « stabilité des revenus » a été remplacée par « respect des budgets » sur décision P8-01, conformément au cahier consolidé du 26/10, plus récent ;
  - préparation au financement : poids 30/20/15/15/10/10 et paliers 80 / 65 / 50 ;
  - les 25 intentions de l'assistant (CB01 à CB25) et les 20 modèles d'objectifs (G01 à G20), tous présents ;
  - les 44 revenus et 125 dépenses : remplacés par les 125 catégories du cahier consolidé du 26/10 (plus récent), reprises mot pour mot avec leur couleur (125 sur 125, vérifié ligne par ligne).
- **MANQUE — capacité d'emprunt.** Les formules CR05 à CR08 et CR10 sont écrites et expliquées à l'écran, mais aucun calcul ne les produit :
  - CR05 : mensualité maximale = ratio maximal × revenu − mensualités existantes ;
  - CR06 : capital maximal correspondant à cette mensualité (la fonction `capitalFor` existe dans `finCredit.service.js` mais n'est appelée nulle part) ;
  - CR07 : capital selon la quotité de financement de la banque (prix × quotité) ;
  - CR08 : le minimum des trois limites ;
  - CR10 : l'apport minimal (prix − crédit maximal).
  - Aujourd'hui, le simulateur calcule la mensualité (CR02), les taux d'effort (CR03, CR04) et le coût total (CR09), mais ne dit pas « vous pouvez emprunter au plus X ». Les quotités sont pourtant dans les offres (« financement jusqu'à 85 % → apport ≥ 15 % »), en texte seulement.

### 2.5 Comparateur Algérie Poste (17/10) — CONFORME
- 174 identifiants sur 174, et 100 valeurs numériques sur 100.

### 2.6 Charte graphique (17/10) — CONFORME
- Les 6 couleurs officielles (#055686, #10A9B6, #4FE5D3, #102A43, #FFFFFF, #EFFBFA) et le dégradé officiel (`--brand-gradient`).
- Le slogan « La finance, enfin plus claire. » et la signature « Comprendre. Simuler. Décider. Avancer. ».
- À noter : le document donne aussi une signature courte « Comprendre. Décider. Avancer. » dans son récapitulatif. Le site garde la version longue, celle du titre du document.

### 2.7 Contrat (17/10) — livrables à produire (HORS CODE de l'application)
- Présents : code source et dépôt Git, scripts et migrations de base, zip de déploiement, README de démarrage et de tests, secrets hors du code (aucun mot de passe en clair trouvé), garanties de sécurité (en-têtes, limitation de débit, journal).
- **À produire avant la livraison finale (articles 3, 8 et 17) :**
  - le catalogue de données (description des tables et des champs) ;
  - l'inventaire des composants tiers avec leurs licences ;
  - la mini-formation ou le guide de prise en main pour l'administrateur.

### 2.8 Gestion budgétaire personnelle, moteur consolidé, partage collectif (26–27/10) — CONFORME
- Les formules F001 à F057, toutes codées et testées (dont le facteur hebdomadaire 52/12).
- Cahier consolidé : 69 formules, 20 alertes (AL-), 32 calculateurs et 20 tests QA, tous rattachés au code ou aux tests.
- 125 catégories sur 125 (voir 2.4).
- Familles ACC- : 11 sur 19 et 9 sur 10 citées par leur numéro. Les autres ne sont pas retrouvées par leur numéro ; à vérifier dans un second passage, le code peut les couvrir sous un autre nom. **Vérifié le 26/12 (session 2, R61-17)** : les blocs non cités sont tous sur l'accueil du budget personnel sous un autre nom ; leurs numéros sont ajoutés en commentaire ; écarts de détail signalés à la session 1.

---

## 3. Documents de novembre (formation, Invest Lab, référentiel unique)

### 3.1 Référentiel pédagogique (22/11) — CONFORME
- Les 130 titres de modules sont présents dans l'Académie.

### 3.2 Portefeuille (21–22/11) — CONFORME
- Les 1 298 cellules distinctes du document (cours, dividendes, OAT, sukuk, épargne, devises, métaux) sont toutes reprises dans les données de l'Invest Lab (`investLabData.js`), sans exception.
- La Bourse Lab (portefeuille fictif et ses scénarios) reste en phase 2, comme décidé le 22/12.

### 3.3 Référentiel unique Professionnels, Commerce, Diaspora (23/11)
- Ses familles détaillées (IND, SRV, REC, BOT, MES, ECR, RGL, CAL, PAR…) ont été traitées ligne par ligne dans test.txt (archivé le 24/12). Il reste 49 lignes, toutes hors code ou phase 2 (RESTE_A_FAIRE.md).

---

## 4. Documents de décembre

### 4.1 Paie et RH (19/12)
- **CONFORME :** taux CNAS 25 % / 9 % / 0,5 % par branche ; SNMG 24 000 DA ; barème IRG annuel et abattements ; DAC trimestrielle sous 10 salariés ; IRG au 20 ; DAS au 30/01 ; déclaration d'embauche sous 10 jours ; écritures 631 / 635 / 431 / 442 / 421 ; bulletin rectificatif versionné ; rôles et accès du cabinet sur mandat seulement ; G29 et TFP dans les obligations.
- **ÉCART à trancher — délai de la déclaration mensuelle CNAS.** Le document du 19/12 écrit « 15 jours après période ». Le site applique 30 jours, réponse directe du client du 16/12, que vous avez choisie. Avec la règle « le plus récent gagne », ce serait 15 jours. **Décision du 26/12 : on garde 30 jours.** La réponse directe du client du 16/12 prime ici sur le document du 19/12.
- **MANQUE :**
  - le montant des taxes de formation et d'apprentissage (1 % + 1 %) : seule l'échéance est suivie ;
  - CACOBATPH (12,21 % et 0,75 %), pour le BTPH ;
  - les pénalités CNAS (5 000 DA + 20 % par mois, 1 000 DA par salarié non déclaré, DAS tardive 15 % + 5 % par mois).
  - Remarque : la fiche FS-F10 du même document exclut explicitement CACOBATPH et les taxes de formation du périmètre actuel. Ces deux points peuvent donc rester en l'état si vous confirmez cette exclusion.

### 4.2 Espace cabinet et workflow de validation comptable (19/12) — CONFORME
- Séparation des visas, relecteur et expert distincts, quatre yeux, liasse selon le régime, mandat en vigueur obligatoire, preuve de dépôt, conflit de version, « déposé ≠ payé » avec suivi du paiement partiel, temps passé par mission, rôle du commissaire aux comptes.
- Aucun connecteur Jibaya'tic : le dépôt reste manuel, ce que le document autorise.

### 4.3 Auto-entrepreneur, correctifs et recette (20/12) — CONFORME
- Le test `finAeCorrectifs.test.js` rejoue la section 5 à l'identique (6 sur 6) : CA net 92 000 ; achats 42 000 ; marge 50 000 soit 54,35 % ; créances 158 000 ; dettes 49 500 ; trésorerie 154 000 (banque 134 000, caisse 20 000) ; entrées 167 000 et sorties 113 000 ; excédent 14 000 ; IFU 10 000 ; clôture (T11) et changement de statut (T12).
- IFU vérifié à la main : base 2,4 M → 12 000 ; base 500 000 → minimum 10 000 ; 6 M → non éligible. Plafond 5 M DA.
- Les messages plus récents du client sont appliqués : chiffre d'affaires sur l'encaissé net des avoirs et remboursements, paliers d'alerte 70 / 80 / 90 / 100 % puis dépassement, schémas comptables masqués pour l'auto-entrepreneur.
- Le cas de projet T10 (200 000 / 80 000) n'a pas de test qui le cite par son numéro.

### 4.4 Statut auto-entrepreneurs (12/12) — CONFORME
- Les 1 564 activités ANAE du document, code et libellé, sont identiques à la liste du site (1 564 sur 1 564, aucun libellé différent).
- Le reste du document est l'offre commerciale d'un cabinet tiers (prix des dossiers) : rien à appliquer au site.

### 4.5 Codes CNRC 2026 (12/12) — CONFORME
- 2 132 codes sur 2 132, libellés identiques.

### 4.6 Référentiel formes, publics, fiscal, social (12/12) et référentiel juridique, fiscal, comptable (15/12)
- **CONFORME :** IFU général 5 % / 12 %, minimum 30 000, plafond 8 M ; IFU auto-entrepreneur ; IBS 19 / 23 / 26 % ; TVA 19 / 9 % ; CASNOS 15 % avec ses bornes et forfait auto-entrepreneur 24 000 ; pénalités IFU (dépôt 10 / 20 / 25 %, paiement 10 % + 3 % par mois, plafond 25 %) ; calendrier IFU 30/06, 15/09, 15/12, 20/01 ; micro-importation 0,5 % sur marge forfaitaire 30 %, 1,8 M DA par voyage, 2 voyages par mois ; taxe de domiciliation 0,5 % et 1 %, minimum 20 000 DA ; calendrier G8, G50, G50 ter, acomptes IBS (20/03, 20/06, 20/11), G4, G11, G13, G1, G12, G12 bis ; label startup 4 + 2 ans ; IRG vérifié sur l'exemple du document (1 100 000 DA → 226 800 DA).
- Ces valeurs datées remplacent les paramètres « à confirmer » des cahiers par public du 07/12 (PARM-002 à PARM-007, PARM-028, PARM-029), conformément à la règle du plus récent.
- **MANQUE :**
  - pénalités fiscales : G8 non déposé 30 000 DA ; absence de registre 10 000 DA ; G12 bis sans paiement 2 500 / 5 000 / 10 000 DA ;
  - investissement étranger : règles I01 (51 % national résident) et I02 (au moins 25 % de financement étranger), absentes du code.

### 4.7 SCF officiel (15/12) — CONFORME
- 336 comptes sur 336, libellés exacts.
- Les 160 lignes des états financiers (bilan, compte de résultat, tableau des flux, variation des capitaux propres, annexe) sont toutes présentes.

### 4.8 Manuel des schémas comptables (15/12) — CONFORME
- 185 schémas, tous équilibrés ; tous les titres et tous les montants se retrouvent dans le manuel.

### 4.9 GAFI, UE et accords commerciaux (15/12) — CONFORME, pays par pays
- Appel à l'action du GAFI : 3 pays ; liste grise : 18 ; liste UE : 26 par section ; 5 retraits et 3 ajouts annoncés ; 27 membres de l'UE ; GZALE 17 ; accords bilatéraux Tunisie et Jordanie ; ZLECAf 55 pays, 54 signataires, 49 ratifications, 23 cités avec la divergence du Soudan du Sud.

### 4.10 Référentiel gestion de projet SWOT, SMART, chronogramme (15/12) — CONFORME
- Bibliothèque de modèles versionnée, version d'origine gardée par le projet ; obligation unique par dossier, règle et période ; une échéance officielle ne suit jamais un jalon déplacé ; TOWS ; SMART avec « non mesurable » ; chronogramme en jours, semaines ou mois depuis T0 ; liens entre facteur, stratégie, objectif et tâche.
- Cas de recette GP-T01 à GP-T16 : 12 rattachés à un test par leur numéro. GP-T01, GP-T05, GP-T12 et GP-T13 sont couverts par des tests sans leur numéro (« an official due date is never moved », règles SMART).

### 4.11 Gestion de projet, cahiers du 21/12 — CONFORME sur les calculs
- Formules : `finProjectCalculs.test.js` rejoue CAL-002 à CAL-057 avec les valeurs attendues du client (49 sur 49). CAL-001, 007, 008, 009, 010 et 053 existent dans le code sous un autre nom (score d'urgence, coût final, objectifs non mesurables).
- **Traçabilité faible :** sur 321 cas de recette, 15 seulement sont cités par leur numéro dans un test. Le classeur de pilotage livré le 23/12 compte 168 « Réussi » et 153 « Non exécuté ».

### 4.12 Commerce international (25/12)
- **CONFORME :** les 199 exigences et les 61 formules sont citées dans le code, les tests ou plan.txt. Contrôlés à la main : tolérance de quantité (CDI-F011), délai de présentation (CDE-F011), avance déduite une seule fois (TLI-F010, en partie).
- **Traçabilité faible :** 30 cas de recette sur 276 sont cités par leur numéro dans un test.
- **Reste dans plan.txt :** 27 règles TRD-REG à confirmer par l'administrateur, et 58 textes d'écran qui affichent encore un symbole de formule (÷ × =), contraire à la règle « pas de formule à l'écran ».

---

## 5. Cahiers générés par public (07/12)

- **Paramètres (50) :** ceux du fiscal et du social sont remplacés par les référentiels datés de décembre (voir 4.6). Les autres sont des choix laissés à chaque organisation (marge cible, seuil de concentration, autonomie cible…), sans valeur à imposer : le site ne colore pas un indicateur sans seuil, conformément à ces paramètres.
- **Règles RGL (156) :** traitées dans test.txt ; aucune ligne RGL ne reste ouverte.
- **Tests de calcul (48 cas distincts, répétés dans les 9 cahiers) :** 42 sont rejoués par un test avec la valeur attendue du client (marge 53 000, créance 55 000, BFR 1 000 000, seuil 3 000 000, mensualité 19 332,80, DSO 6 jours, DPO 10 jours, autonomie 7,5 mois, coût rendu 3 200, stock 384 000, budget diaspora 1 550 000…). Six n'ont pas de test qui reprend les chiffres du client, alors que le calcul existe dans le code : taux de marge brute (62,35 %), coût total chargé (255 000), besoin avant vente (630 000), reste à financer (4 100 000), liquidité générale (1,33) et DSCR (1,33).
- **Familles génériques** (CHP, ACT, FLX, ETAT, NOT, API, EVT, DON, NAV, CNV, REF) : ce sont des gabarits répétés d'écran en écran. Leurs routes `/v1/espaces/…` sont des propositions, différentes des routes réelles du site ; elles n'ont jamais été détaillées une par une.

---

## 6. Ce qui reste à faire, par priorité

**Mise à jour du 26/12 (session 1) :** les points 2, 3, 4 et 5 sont faits (capacité d'emprunt, pénalités fiscales et CNAS, I01 et I02, exclusion FS-F10 confirmée). Lignes de suivi R58-116 à R58-119. Restent les points 6 à 9, répartis dans PLAN_DEUX_SESSIONS.md (session 2).

1. **Délai CNAS :** tranché le 26/12, on garde 30 jours. Rien à faire.
2. **Capacité d'emprunt (CR05 à CR08, CR10) :** calculer le crédit maximal selon le revenu, la quotité et le plafond de la banque, puis l'apport minimal. C'est le seul calcul du cœur « crédit » qui manque.
3. **Pénalités :** fiscales (G8 30 000 DA, registre 10 000 DA, G12 bis 2 500 / 5 000 / 10 000 DA) et sociales CNAS. Les pénalités IFU sont déjà faites, sur le même modèle.
4. **Investissement étranger :** règles I01 et I02, en simple avertissement sur la fiche de la société.
5. **Taxes de formation et d'apprentissage, CACOBATPH :** seulement si vous ne confirmez pas l'exclusion de la fiche FS-F10.
6. **Tests à rattacher :** les 6 cas de calcul sans test (section 5), puis les numéros des cas de recette du commerce international et de la gestion de projet, pour que la recette du client puisse se lire test par test. **Fait le 26/12 (session 2, R61-17)** : les 6 cas ont leur test (`tests/unit/finWorkbookCases.test.js`) ; numéros des cas dans les titres des tests : commerce international 30 → 103 sur 276, gestion de projet 15 → 147 sur 321 ; classeur de pilotage refait (230 « Réussi » sur 321). Les autres cas n'ont pas de test qui cite leur exigence exacte.
7. **Textes d'écran :** retirer les 58 symboles de formule restants (plan.txt). **Fait le 26/12 (session 2, R61-17)** : les 58 textes avec ÷ ou × réécrits en phrase dans les trois langues. Restent 38 textes avec seulement « = », surtout des notations (« 1 EUR = 150 DA », « 1 = oui »). **Mis à jour le 26/12 (R61-19)** : les 25 qui étaient de vrais calculs sont réécrits en phrase ; restent 13 notations, gardées volontairement.
8. **Livrables du contrat :** catalogue de données, inventaire des composants tiers et licences, guide de prise en main. **Fait le 26/12 (session 2, R61-17)** : dans `LIVRABLES/contrat/` (catalogue et inventaire générés par `server/scripts/generate-contract-deliverables.js`, guide rédigé).
9. **Avant la mise en ligne (inchangé) :** suite complète et tests navigateur, `SECRETS_KEY` sur le serveur, zip, import de `mise-a-jour-base.sql`.

---

La suite est répartie entre deux sessions dans `PLAN_DEUX_SESSIONS.md`.
