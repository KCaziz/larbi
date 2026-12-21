# Résultats de la suite complète — fin de session (22/12/2026)

Fichier pour reprendre dans une autre session. Rien n'est commité. Le zip `larbi-en-ligne/larbi-app.zip` est ancien.

## 1. Suite complète (unit + functional + security + consistency)

Lancée avec `node --test --test-concurrency=12 --test-force-exit` sur les quatre dossiers, après `node tests/setup.js` :

- 2 900 tests, 847 suites, **2 895 réussis, 5 échoués** (soit 4 causes), durée 31 min 48 s.
- Les parcours écran (`tests/e2e`) ne font pas partie de cette suite : ils ont été lancés lot par lot pendant la session (voir SUIVI_RECETTE.md, lignes R51 à R55).

## 2. Les échecs et ce qui a été fait

| Test | Cause | Correction | État |
|---|---|---|---|
| `route audit` : « toute route non publique répond 401 à un anonyme » | 7 routes à lien secret (`/api/invites-projet/:secret…`, `/api/invites-expedition/:secret…`) absentes de la liste publique du test ; la route `router.all(…/audit/clients/:sub/lecture/*)` était envoyée avec un verbe HTTP invalide (`_ALL`) et répondait 400 | liste publique complétée, `_ALL` envoyé en POST (`tests/security/authorization.test.js`) | corrigé, passe |
| `P5-01` : « chaque route réservée aux majeurs refuse un mineur » | `/outils/fiche-de-paie` et `/outils/credit` sont désormais réservées aux majeurs et n'avaient pas d'équivalent d'API dans le test | correspondance ajoutée (`tests/security/p5-01-audit.test.js`) ; un mineur reçoit bien 403 `adultsOnly` | corrigé, passe |
| `P8-23` / R9-07 et `R10-05` (revenu « déjà reçu », récurrence) | test dépendant du jour : la règle R28 dit qu'un revenu mensuel payé à partir du 20 finance le mois suivant ; le test utilise « il y a une minute » et échoue donc du 20 au 31 du mois | `fundsNextMonth: false` posé dans `finRecette10.test.js`, assertion conditionnelle au jour dans `finFirstSteps.test.js` | corrigé, passe. Ce n'est pas une régression du produit |
| `tests/security/csp.test.js` | le test réussit, puis Windows plante à la fermeture du processus (`Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)`, libuv) | aucune | à ignorer (faux échec de l'environnement) |

Après correction, les fichiers suivants ont été relancés et passent : `authorization`, `p5-01-audit`, `finFirstSteps`, `finRecette10` (et `finCopilotMore`, `finCopilotE1b`, la cohérence 51/51). **La suite complète n'a pas été relancée en entier après ces corrections** : à refaire avant la mise en ligne.

## 3. Travail livré dans cette session (non commité)

- Cabinets : C4 à C16 (diagnostic d'entrée, équipe par dossier, fin de mission, preuves de dépôt, doublons, lien pièce ↔ écriture, liasse selon le régime, paie RH, filtres du portefeuille).
- Diaspora : D3 à D9 (comparateurs apport/crédit/subvention, canaux de transfert, modes de réalisation, orientation du besoin, dispositifs publics, crédit conventionnel ou islamique, contrôleur indépendant et financeur).
- F2 espace des commissaires aux comptes ; F3 fonctions légères des partenaires (transitaire, assurance transport, assureur, taux de marché).
- E1 copilote (43 questions + mots du client pour BOT-026 à 042 + 3 entrées), E2 comparateurs, E3 carte des risques, E7 partenaires, E8 cas client (24 sur 30 à résultat précis), E9/E10 règles RGL, formules CAL (199 sur 211), calculs MES, familles SRV, REC, PAR, ECR, DEC, DRT, TDB, FAC rapprochées.
- E11 : Budget Lab (`/academie/budget-lab`), 130 modules de l'Académie rapprochés, 50 écrans de profil rapprochés, CMP-055 (stocks centralisés).
- Cachet d'entreprise (G1) : code présent (`finStamp.service.js`, zone dans Documents), non vérifié sur passeport, rapports et attestations.

## 4. Migrations à mettre en ligne (14, toutes dans `larbi-en-ligne/mise-a-jour-base.sql`)

sale_ifu_nature, owner_moves, ibs_activity, business_stamp, firm_team, firm_handover, closing_proofs, firm_regime_confirm, firm_piece_proof, project_guests, audit_space, partner_light, risk_map, academy_levels.

## 5. Reste à faire (à reprendre)

1. **Avant la mise en ligne** : relancer la suite complète (≈ 32 min), reconstruire `larbi-app.zip` (script `package.py` du scratchpad, zip à plat, sans `.env`), vérifier en ligne avec les comptes « test recette ».
2. **Gestion de projet V2** : mise de côté par l'utilisateur (section 7 de test.txt, annexe GPV2, 264 exigences, 321 tests).
3. **À valider avec le client** :
   - champs obligatoires par public avant d'émettre une facture (RGL-0003) ;
   - OCR local de fiche de paie autorisé ou non (RGL-0029) ;
   - âge à partir duquel un cours de marché est obsolète (TST-00022) ;
   - règle de l'alerte « statut à vérifier » pour un libéral (TST-00005) ;
   - publication d'une formation « Sécurité numérique » (LY11) ;
   - seuil d'un risque élevé (15/25 dans le cahier de projet, 10 dans les tableaux de bord) ;
   - texte officiel du SCF en arabe et en anglais ;
   - durée du lien d'un transporteur (30 jours) et seuil d'un cours ancien (5 jours), proposés par nous.
4. **Lignes de test.txt encore ouvertes** : TST 147 (résultat générique), REC 137, IND 121, DATA 50, CAL 20 (filtres, IRG/CASNOS, matrices), SRV 21 non vérifiées, BOT-052 et BOT-063 à 086 (facettes de recherche), TDB 3, DRT 2, ECR 5, PAR 7 ; D10, D11, E4, E5, E6 attendent le client ; G1 à vérifier.
5. **E1** : le copilote atteint environ 45 questions sur 111 ; BOT-033 (refus d'accès sans rôle paie), BOT-040/041 (cabinet, cohortes) et BOT-052 (avancement du MVP) restent partiels.

## 6. Pièges rencontrés (pour la prochaine session)

- Les tests dépendent parfois de la date du jour (règle R28 : revenu mensuel payé à partir du 20). Prévoir `fundsNextMonth: false` ou une assertion conditionnelle.
- `tests/consistency/data.test.js` échoue s'il est lancé en même temps que d'autres fichiers (base partagée) ; le lancer seul.
- Le test de contrat et le test des routes exigent : routes publiques déclarées dans `authorization.test.js`, chaque fonction de contrôleur exportée utilisée par une route, chemins d'API écrits en toutes lettres dans la page publique.
- Textes d'écran : pas les mots « client », « classeur », « onglet », « formule(s) » ; tout texte en français, anglais et arabe.
- Fichiers CRLF : convertir `old` et `new` avec `.replace('\n', nl)` dans les scripts d'édition.
