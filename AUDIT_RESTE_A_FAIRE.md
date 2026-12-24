# FINCLUDIA : audit complet de test.txt (24/12/2026)

Audit fait par la session 1, seule session sur test.txt et ses fichiers. Méthode : chaque ligne de test.txt qui n'est pas « fait » a été lue avec sa dernière note, classée par cause, et les décisions qui n'attendaient que le client ont été prises par défaut (voir QUESTIONS_AU_CLIENT.md, points 21 à 32).

## 1. Où on en est

| Statut | Avant l'audit | Après l'audit |
|---|---|---|
| Fait | 1 781 | 1 881 |
| Partiel | 329 | 229 |
| Ouvert | 36 | 36 |

Les 100 lignes passées à « fait » ne demandaient aucun code : leur seule attente était une décision (limite de fraîcheur 35 jours, poids de l'indice de qualité, validation des règles réglementaires, diligences du financement participatif, moteur de lecture local). Chacune porte sa note « FAIT 24/12 (R58-78) ».

**Il reste 265 lignes (229 partielles, 36 ouvertes).** Elles se répartissent ainsi.

## 2. Ce qui ne se code pas (environ 45 lignes)

- **Hébergement et exploitation (≈ 20)** : sauvegardes et restauration testée (SRV-0023, 0068, 0120, 0136, 0159, 0208), épreuves de charge et audit de sécurité externe (SRV-0029, 0037), contrats et registre des sous-traitants (SRV-0160), trois environnements et pipeline (DEC-007), coffre de secrets (SRV-0032, 0117, 0157), exigences de plateforme sans code propre (SRV-0027, 0074, 0093, 0165), base légale et revue d'impact (SRV-0094, DEC-011).
- **Deuxième phase, décidé par le client le 22/12 (≈ 25)** : courtier (DRT-009, TDB-119, BOT-073, TST-00218 à 00222), règles CIP (TST-00213, 00215, 00217), Bourse Lab (BOT-074, REC-018 et 199 à 203, TST-00226 à 00228), feuilles de temps (TST-00162 et la partie « temps » de REC-045, 061, 077, 091, 158), collaboration et API ouverte aux tiers (ORD-L4).

Ces lignes restent ouvertes tant que la phase 2 n'est pas lancée. Ce n'est pas un oubli.

## 3. Ce qui attend un événement extérieur, avec la règle par défaut déjà posée (≈ 25 lignes)

- **File d'événements durable et connecteurs comptables (SRV-0005, 0010, 0030, 0033, 0045, 0055, 0079, 0101, 0102, 0145, 0166)** : il n'existe aucun système extérieur vers lequel publier. Chaque écriture est déjà atomique, rejouable et journalisée. À construire quand le premier connecteur sera demandé.
- **Référentiels de règles par profession et par secteur (GP06-F001, GP07-F001, GP09-F001, GP10-F001)** : la fiche enregistre les données, le contrôle est calculé, la règle du référentiel reste « à vérifier ». Rien n'est présumé.
- **Valeurs des règles réglementaires** : le cadre est complet. Les valeurs sont publiées par l'administration après validation d'un expert (point 27).

## 4. Ce qu'il reste à coder : lots de travail, par ordre de valeur

| Lot | Contenu | Lignes | Effort estimé |
|---|---|---|---|
| L-A | Indicateurs : retraitements de l'EBE (19 IND), courbe en S et alerte sur le surcoût du portefeuille (11 IND), gain pédagogique (4 IND), rapprochement bancaire des encaissements (5 IND), attrition (1 IND) | 40 | 3 à 4 jours |
| L-B | Exports en arrière-plan avec « export prêt », lien signé qui expire, contrôle du contenu des fichiers (ECR-0016, 0189, 0322, 0349 ; SRV-0020, 0088, 0132, 0153, 0155, 0202, 0209) | ≈ 11 | 2 jours |
| L-C | Recherche : cabinet (REC-165, 166), diagnostic (REC-160), formation (REC-169 à 171, 173), diligence de campagne (REC-197), recherche dans l'écran RH avec droits RH (REC-142, 143, 147, 148, 150), règles et bibliothèque réglementaire (REC-115, 174, 181), simulateurs et indicateurs (REC-006, 007, 009, 012 et leurs jumeaux), accueil projets (REC-063, 079) | ≈ 25 | 2 à 3 jours |
| L-D | Concurrence : ETag sur les listes, version de la facture émise (SRV-0007, 0046, 0080, 0130, 0206, RGL-0025), instantané avec la version des formules (SRV-0031, 0146) | ≈ 8 | 1 jour |
| L-E | Gestion de projet : onglets de l'espace projet (GP-F08), architecture et idempotence de toutes les routes (GP-F20, GP-F22), modules SWOT, BMC et stock-voyage (MOD03, 05, 18) | 7 | 2 jours |
| L-F | Écrans de pilotage de budget de projet : afficher les mesures déjà calculées (MES-0076, 0085, 0086, 0089, 0090, 0105, 0106, 0110, 0113, 0119, 0124) | 11 | 1 jour |
| L-G | Formules et copilote : alerte libre sur indicateur (CAL-0098), routage du besoin (CAL-0293), applicabilité (CAL-0487), intentions et champs requis (CAL-0493, 0494), matrice de risque pays (CAL-0620), cours recommandés (CAL-0678), copilote du cabinet (BOT-033, 040, 041, 070) | 11 | 2 jours |
| L-H | Étapes guidées PAR-0049, 0061, 0093 ; import comptable avec rapprochement SCF (DEC-002) ; catalogue d'offres daté (DEC-009) ; validation de dépense diaspora (FAC-017) ; cas TST encore partiels (00198, 00199, 00149…) ; MES-0006, 0551 ; ECR-0015, 0052, 0056, 0135, 0348, 0358 | ≈ 30 | 3 jours |
| L-I | Vérifications d'exigence (MFA exigence par exigence, observabilité, couverture des essais) : SRV-0022, 0040, 0069, 0071, 0078, 0138, 0158, 0162, 0207 | 9 | 1 jour |
| L-J | Services par espace (SRV-0168 à 0188) : relevé des routes, droits, transactions ; lignes qui se ferment avec L-D et L-I | ≈ 15 | 1 jour |

**Total : environ 18 à 20 jours de travail**, si l'on code tout, dans l'ordre ci-dessus.

## 5. Ce qui est déjà garanti

- Les 1 881 lignes « fait » portent chacune une note datée et, pour la plupart, un test ou une ligne de SUIVI_RECETTE.md (R58-n, R60-n, R61-n).
- Les cas de recette du client à résultat précis sont couverts par un test ; les 147 cas au résultat générique ne sont pas testables tels quels.
- Le contrôle de cohérence (textes, routes, autorisations) passe en entier.

## 6. Mise en ligne : ce qu'il faut encore faire

1. Suite complète (résultat dans la section 7).
2. Tests de bout en bout : deux échecs connus (« account types » de l'administration ; tests navigateur qui approuvent un projet sans objectif validé).
3. L'utilisateur ajoute `SECRETS_KEY` dans le `.env` du serveur en ligne.
4. Refaire le zip, importer `mise-a-jour-base.sql` (les migrations depuis 20270412 ne sont pas en ligne), vérifier le site.

## 7. Résultat de la suite complète du 24/12

À compléter à la fin du lancement (voir le résumé de la session).
