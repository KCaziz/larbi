# Audit complet des référentiels du client, comparé à l'application (26/12/2026)

Cet audit relit **tous les fichiers envoyés par le client** présents dans le dépôt : cahiers des charges, pièces jointes et compléments. Il compare chaque exigence à ce qui est codé, testé ou suivi dans l'application. Il complète `AUDIT_CONFORMITE_PJ_CLIENT.md` (26/12) et ne le remplace pas.

## 1. Méthode

- **Lecture :** 41 fichiers sont lus. Les classeurs Excel sont lus feuille par feuille et les documents Word paragraphe par paragraphe. Cela fait 89 713 lignes d'exigences et 19 962 identifiants distincts (ECR-, CAL-, MES-, T-, GP-, etc.).
- **Comparaison :** chaque identifiant est cherché à quatre endroits :
  - dans le code du serveur et du site ;
  - dans les tests ;
  - dans le suivi de recette (`SUIVI_RECETTE.md`) ;
  - dans l'archive de suivi `archives/test_2026-12-24.txt`.
- **Exigences sans identifiant retrouvé :** une recherche par mots-clés du libellé les classe en trois groupes : « retrouvée », « proche, à vérifier » ou « introuvable ».
- **Lignes « introuvables » :** chacune a été vérifiée à la main par une recherche ciblée dans le code.
- **Statuts utilisés :**
  - **testé :** un test cite l'exigence ;
  - **codé :** le code la cite ou la porte ;
  - **suivi :** elle est notée « fait » dans le suivi ;
  - **absent :** aucune trace, puis vérification à la main.
- **Limite :** une exigence « retrouvée par mots-clés » n'est pas prouvée à l'écran. Seules les exigences « testé » le sont.

## 2. Inventaire des fichiers du client

| Dossier | Fichiers |
|---|---|
| `cahier de charges/` | Référentiel unique Professionnels Commerce Diaspora (xlsx) ; Cahier des charges complet (xlsx, plus une copie identique « (1) ») ; Moteur budgétaire unique consolidé ; Gestion budgétaire personnelle centralisée ; Partage et gestion collective ; Référentiel maître « BLOCAGES » ; Algérie Poste CCP comparateur ; Conditions bancaires et tableaux de conditions ; Référentiel pédagogique (docx) ; Portefeuille (docx) ; Contrat (docx) |
| `public_cible/` | Les 9 cahiers par public : auto-entrepreneur, micro-importation, professions libérales, startuppeurs et startups, micro-entreprises, PME, PMI, commerce international, diaspora |
| `commerce inter/` | Paiements et garanties du commerce international (xlsx) |
| `complement/` | Formes, publics, fiscal et social 2026 (xlsx) ; codes d'activité CNRC 2026 (docx) |
| `complement 2/` | SCF (manuel et texte officiel), GAFI, juridique, gestion de projet et SWOT (5 docx) |
| `complement 3/` | Paie et RH ; Espace cabinet ; Workflow de validation comptable (3 docx) |
| `gestion de projet/` | Cahier fonctionnel (docx) et cahier développeur détaillé (xlsx) |
| Racine | Correctifs, règles et recette de l'auto-entrepreneur (docx) |

**Cités ailleurs mais absents du dépôt :**
- spécification des parcours (odt) ;
- charte graphique (odt) ;
- statut des auto-entrepreneurs ;
- captures WhatsApp.

Ils n'ont pas pu être relus. Si le client les a, il faut les déposer.

## 3. Verdict par document

| Document | Exigences | Couverture | Verdict |
|---|---|---|---|
| Référentiel unique et 9 cahiers par public | 17 727 lignes, dont environ 60 000 lignes de gabarit dans les 10 fichiers | Écrans 363 sur 363 couverts ; formules, mesures et indicateurs : environ 90 % retrouvés (voir 4) | **Conforme, avec 14 formules manquantes** |
| Cahier des charges complet | 182 | 123 testées, 56 codées, 1 non retrouvée (CAL-22, contribution du foyer, sortie du cahier personnel avec la partie « foyer ») | **Conforme** |
| Moteur budgétaire unique | 271 | 147 testées, 113 codées ; les 11 restantes sont des principes ou des exclusions | **Conforme** |
| Gestion budgétaire personnelle | 122 | 54 testées, 61 codées ; les 7 principes PB-PR sont respectés (un seul moteur, budget sans mouvement d'argent, solde total configurable, réel et prévu séparés, aide sans IA) | **Conforme** |
| Partage et gestion collective | 51 | 35 testées ; les 7 principes COL-PR sont respectés par le moteur collectif (espace distinct, données privées par défaut, référence sans copie, aucun virement) | **Conforme** |
| Référentiel maître « BLOCAGES » | 126 | Règles de crédit CR-01 à CR-08 codées (R58-116) ; les catégories E01 à E16 existent dans le référentiel des catégories ; transferts et épargne neutres | **Conforme** |
| Algérie Poste CCP | 96 | 92 codées ou testées ; les 4 lignes SRC sont des sources, pas des exigences | **Conforme** |
| Commerce international, paiements et garanties | 620 | Formules 61 sur 61 ; garanties, circuits et documents codés ; 252 cas de test T sur 276 cités dans un test (112 le 26/12 au matin, puis R61-23 à R61-25) | **Conforme sur le calcul, recette partielle** |
| Formes, publics, fiscal et social 2026 | 98 | 83 codées ou testées ; 15 lignes sont des règles « à vérifier » dans le texte du client (voir 6) | **Conforme, règles en attente** |
| Gestion de projet (cahier développeur) | 942 | 230 cas « Réussi » sur 321 ; modules, transitions et formules faits | **Conforme, recette en cours (session 1)** |
| Documents Word (complément 2 et 3, pédagogique, portefeuille, CNRC, auto-entrepreneur) | Texte libre | Relus dans l'audit du 26/12 ; les manques signalés alors (capacité d'emprunt, pénalités, règles I01 et I02, taxes de formation) sont codés depuis (R58-116 à R58-119) | **Conforme** |
| Contrat | Livrables | Catalogue de données, inventaire des composants et guide de l'administrateur livrés (`LIVRABLES/contrat/`) | **Conforme** |

## 4. Le référentiel unique, famille par famille

| Famille | Total | Suivies ou testées | Retrouvées par mots-clés | Proches, à vérifier | Absentes |
|---|---|---|---|---|---|
| Écrans (ECR) | 381 | 227 | 154 couverts par l'audit des publics | — | 0 |
| Formules (CAL) | 852 | 326 | 433 | 66 | 26, dont 14 vrais manques (voir 5) |
| Indicateurs (IND) | 968 | 355 | 570 | 19 | 24 (rendez-vous non honorés surtout) |
| Mesures à l'écran (MES) | 699 | 181 | 434 | 72 | 12, liées aux formules manquantes |
| Comparateurs (CMP) | 89 | 32 | 33 | 23 | 1 |
| Recherches (REC) | 224 | 139 | 23 | 49 | 8, plus 5 ouvertes (modules absents) |
| Règles (RGL) | 156 | 84 | 41 | 26 | 5 |
| Parcours (PAR) | 199 | 130 | 67 | — | 2 |
| Tableaux de bord (TDB) | 142 | 109 | 32 | — | 1 ouvert |
| Simulateurs (SIM) | 180 | 180 | — | — | 0 |
| Copilote (BOT) | 111 | 109 | — | — | 1 ouvert (Bourse Lab, phase 2) |
| Droits (DRT) | 37 | 24 | 12 | — | 1 ouvert (courtier, phase 2) |
| Factures, conventions, publics (FAC, CNV, PUB) | 43 | 40 | 3 | — | 0 |
| Production (SRV) | 209 | 85 faites | — | 45 partielles | 15 ouvertes (hébergeur) |
| Cas de test (TST) | 272 | 171 | — | — | 65 non cités dans un test |

**Les familles de gabarit**

Le client a généré pour chaque écran les mêmes listes :
- champs (CHP) ;
- états (ETAT) ;
- flux (FLX) ;
- actions (ACT) ;
- notifications (NOT) ;
- routes (API) ;
- navigation (NAV) ;
- événements (EVT) ;
- données (DON) ;
- paramètres (PARM).

Cela fait environ 60 000 lignes. Elles ne sont jamais suivies une à une. J'ai contrôlé des échantillons tirés au hasard :
- champs : 40 sur 40 retrouvés à l'écran ;
- actions : 37 sur 40 retrouvées ;
- notifications : 40 sur 40 retrouvées.

**Deux écarts de forme, qui ne sont pas des manques :**
- **Routes :** le client propose `/api/v1/…` et `/application/ecrans/…`, alors que l'application utilise ses propres routes (`/api/fin/…`). Les fonctions existent, seul le nom des chemins diffère.
- **Événements :** les événements « *.v1 » supposent une file d'événements. Elle n'existe pas : elle dépend de l'hébergeur, laissé de côté.

## 5. Manques réels trouvés par cet audit

Ces formules n'ont aucune trace dans le code ni dans les textes d'écran. Elles avaient échappé au rapprochement du 20/12, qui était plus lâche.

| Formule | Ce qu'elle calcule | Mesures d'écran concernées |
|---|---|---|
| CAL-0076 | Complétude du profil initial | MES-0001, 0002, 0004, 0178, 0239, 0263 |
| CAL-0094 | Indice de progression accompagné, pondéré sur six critères | MES-0021, 0166, 0175 (seule la progression d'un programme existe) |
| CAL-0144 | Trésorerie après financement | MES-0134, 0375 |
| CAL-0199 | Trésorerie libérée par une baisse du délai clients | MES-0362 |
| CAL-0217 | Délai moyen de clôture mensuelle | MES-0469 |
| CAL-0250 | Provision indicative des congés payés | — |
| CAL-0306 | Financement confirmé ÷ financement visé | MES-0659 |
| CAL-0313 | Taux d'affectation (affectés ÷ éligibles) | MES-0630 (peut-être couvert par les licences d'institution, à vérifier) |
| CAL-0332 | Couverture des charges fixes, en mois | — |
| CAL-0334 | Trésorerie après provisions | — |
| CAL-0482 | Impact suivi d'une action | — |
| CAL-0519 | Trésorerie d'un scénario pondéré | — |
| CAL-0578 | Dette financière nette ÷ EBITDA | — |
| CAL-0684 | Rétention brute du revenu (GRR) ; seule la rétention nette existe | — |

**Mis à jour le 26/12 (R61-21) :** les 14 formules sont codées dans le catalogue de calcul et utilisables dans le calculateur. Deux sont branchées sur les données de l'organisation : la dette nette ÷ EBE (nouveau ratio) et le délai moyen de clôture (écran de progression). Les 12 autres attendent des données que l'application ne saisit pas encore.

**Autres manques :**
- **Rendez-vous non honorés** (professions libérales, IND-0136 et 8 indicateurs liés) : l'application n'a pas de module de rendez-vous.
- **Chronogrammes du commerce international** (52 lignes PL, fenêtres de J0 à S8 par circuit) :
  - la liste des pièces et des jalons par circuit existe ;
  - le planning par semaine (début, fin, responsable, statut « à planifier », « en cours », « accepté », « bloqué ») n'existe pas.
  - C'est donc partiel.
  - **Mis à jour le 26/12 (R61-22) :** le chronogramme est construit sur la fiche de l'opération (fenêtres J0 à S8, états de la feuille, activités hors fenêtre).

**Vérifié et couvert, alors que l'identifiant n'apparaît pas :**
- CAL-0174 (revenu moyen par client) est couvert par CAL-0550 (ARPA) ;
- RGL-0018 (concentration du premier client) et RGL-0145 (suivi d'expédition) existent sous d'autres noms.

## 6. Hors code, ou en attente d'une décision

- **Hébergeur (21 lignes) :** sauvegardes, reprise, file d'événements, tâches planifiées, exports en tâche de fond, envois par courriel ou SMS. Laissés de côté sur votre demande.
- **Règles à valider par un expert ou le client :** les paramètres réglementaires sont en place mais restent « provisoires » jusqu'à confirmation. Cela concerne environ 40 lignes RGL, 27 règles du commerce international et les lignes F08, F13 à F20 et I05 à I12 du fichier fiscal 2026. Exemple : la taxe de domiciliation de 0,5 % ou 1 %, que le texte du client marque lui-même « à vérifier ».
- **TVA :** le client doit envoyer un exemple précis (RGL-0093, TVA par acte).
- **Phase 2, d'après la réponse du client :** courtier, Bourse Lab, feuilles de temps, API ouverte aux tiers, commentaires et mentions dans les projets.
- **Questions encore ouvertes :**
  - règles du régulateur du financement participatif ;
  - exonération de 8 ans ;
  - compte en dinars dans les parcours d'importation.

## 7. Traçabilité de la recette

- **Cas de test du référentiel (TST) :** 171 sur 272 sont cités dans un test. Les 97 lignes à confirmer ont été relancées par la session 1 le 23/12 : 396 tests, 0 échec.
- **Commerce international (cas T) :** 252 sur 276 sont cités dans un test après R61-25 (le premier comptage, 103, ignorait les plages comme « T-091 à T-099 »). Les contrôles T-068, T-075, T-082, T-085, T-104, T-108, T-110 et T-135 ont été ajoutés au serveur. Les 24 autres (liste dans `REPRISE_SESSION_2.md`) demandent une donnée ou une règle que l'application ne gère pas encore (licences, assurance-crédit, procès-verbal de service fait, attestation de transfert, horloges par réalisation, règles « V » non approuvées) ou un test d'écran.
- **Gestion de projet :** 230 cas « Réussi » sur 321 dans le classeur de pilotage du 26/12.

## 8. Ce qui reste, par priorité

1. **Coder les 14 formules manquantes** (section 5) et les afficher sur leurs écrans. C'est le seul vrai manque du cahier qui ne dépend de personne.
2. **Chronogrammes du commerce international :** un planning par semaine sur la fiche d'une opération, à partir de la liste des jalons qui existe déjà.
3. **Recette du commerce international :** les 24 cas T restants demandent d'abord une décision du client sur les données à gérer (voir `REPRISE_SESSION_2.md`).
4. **Rendez-vous non honorés :** à décider avec le client. Il faut un petit module de rendez-vous pour les professions libérales, ou bien retirer ces indicateurs.
5. **Validation des règles provisoires** par le client ou son expert, puis activation dans l'administration.
6. **Avant la mise en ligne :** lancer la suite complète, définir `SECRETS_KEY`, refaire le zip et importer `mise-a-jour-base.sql`.
