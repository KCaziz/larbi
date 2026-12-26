# Partage du travail restant entre deux sessions (26/12/2026)

Source : `AUDIT_CONFORMITE_PJ_CLIENT.md`, section 6. Le délai CNAS est tranché (30 jours gardés) : rien à faire.

Les deux sessions travaillent en même temps. Chacune a ses propres fichiers, ses propres numéros de suivi et ses propres noms de migration, pour ne jamais écrire au même endroit.

## Règles communes

- Tests légers : les fichiers touchés, `tests/consistency/*.test.js` et, si une route change, `tests/security/authorization.test.js` et `tests/security/p5-01-audit.test.js`. Pas de suite complète ni de test navigateur sans demande.
- Ne jamais lancer de tests en même temps que l'autre session sur la même base de test : si un test échoue de façon inattendue, relancer seul avant de conclure.
- Ne pas arrêter le serveur du port 4000. Ne jamais lire le `.env`. Base : conteneur Docker `larbi_mariadb_dev`.
- Pas de zip, de commit ni de mise en ligne sans demande.
- Fichiers partagés (`SUIVI_RECETTE.md`, `RESTE_A_FAIRE.md`, `larbi-en-ligne/mise-a-jour-base.sql`, `server/prisma/schema.prisma`, les fichiers de langue `fr.json`, `en.json`, `ar.json`) : relire juste avant d'écrire, n'ajouter ou ne modifier que ses propres lignes, garder les fins de ligne CRLF.
- Textes de l'écran : jamais « client », « classeur », « onglet », « formule(s) », ni de texte vide.

| | Session 1 | Session 2 |
|---|---|---|
| Lignes de suivi | R58-116, R58-117… | R61-17, R61-18… |
| Migrations | `20270528120000_…` puis jour suivant, heure **120000** | `20270528183000_…` puis jour suivant, heure **183000** |
| Clés de texte | `credit.capacity.*`, `business.tax.penalties.*`, `payroll.penalties.*`, `business.foreignInvestment.*` | `trade.*` et textes existants à corriger seulement |

---

## Session 1 : les règles de calcul manquantes

1. **Capacité d'emprunt (CR05 à CR08, CR10)** — fichiers : `server/src/services/finCredit.service.js`, `server/src/constants/finCredit.js`, `server/src/constants/finCreditOffers.js`, l'écran du simulateur de crédit.
   - CR05 : mensualité maximale = ratio maximal de la banque × revenu éligible − mensualités existantes (ratio par défaut : 30 % hors immobilier, `CONSUMER_DSR_HARD_MAX`).
   - CR06 : capital maximal pour cette mensualité (la fonction `capitalFor` existe, elle n'est appelée nulle part).
   - CR07 : prix du bien × quotité maximale de la banque. Les quotités sont aujourd'hui en texte dans les offres (« financement jusqu'à 85 % ») : les reprendre en nombre.
   - CR08 : le plus petit des trois (CR06, CR07, plafond de la banque). Une limite inconnue est écartée et signalée, jamais remplacée par zéro.
   - CR10 : apport minimal = prix − crédit maximal, ou le pourcentage minimal publié par la banque.
   - Test avec un cas chiffré refait à la main.
2. **Pénalités fiscales** — fichiers : `server/src/constants/finTaxRules.js`, `server/src/services/finTax.service.js`. Sur le modèle des pénalités IFU déjà en place : G8 non déposé 30 000 DA ; absence de registre 10 000 DA ; G12 bis sans paiement 2 500 / 5 000 / 10 000 DA (référentiel juridique fiscal comptable du 15/12).
3. **Pénalités CNAS** — fichiers : `server/src/constants/finEmployerRules.js`, `server/src/services/finHrFile.service.js` (échéances de paie). 5 000 DA + 20 % par mois de retard ; 1 000 DA par salarié non déclaré ; DAS tardive 15 % + 5 % par mois (document Paie et RH du 19/12, S17 à S21). Calcul affiché à titre indicatif, jamais passé en comptabilité automatiquement.
4. **Investissement étranger (I01, I02)** — fichiers : la fiche de la société (`server/src/services/finOrganization*.js` ou l'identité de l'entreprise) et son écran. Simple avertissement : 51 % au moins de capital national résident (I01) ; financement étranger d'au moins 25 % (I02). Aucun blocage.
5. **Taxes de formation et d'apprentissage, CACOBATPH :** ne rien coder. La fiche FS-F10 du document Paie et RH les exclut de cette étape ; noter « exclu par FS-F10 » dans le suivi.

À la fin : ligne de suivi, mise à jour de la section 6 de `AUDIT_CONFORMITE_PJ_CLIENT.md` (marquer « fait » sans rien supprimer).

---

## Session 2 : traçabilité, textes d'écran et livrables du contrat

1. **Les 6 cas de calcul des cahiers par public sans test** — nouveau fichier `server/tests/unit/finWorkbookCases.test.js`, qui appelle les fonctions existantes avec les chiffres du client :
   - marge brute 85 000 − 32 000 → 62,35 % ;
   - coût total chargé 200 000 + 40 000 + 15 000 → 255 000 ;
   - besoin de trésorerie avant vente 1 500 000 − 870 000 → 630 000 ;
   - reste à financer 7 500 000 − 3 400 000 → 4 100 000 ;
   - liquidité générale 2 000 000 / 1 500 000 → 1,33 ;
   - DSCR 2 000 000 / 1 500 000 → 1,33.
   - Si une de ces fonctions manque, la signaler à la session 1 au lieu de la créer dans un fichier qu'elle modifie.
2. **Numéros des cas de recette** — dans les tests existants du commerce international et de la gestion de projet, ajouter en commentaire ou dans le titre du test le numéro du cas qu'il couvre (T-xxx, GP-Txx, GPxx-Txxx), pour que la recette se lise test par test. Seulement les tests qui couvrent vraiment le cas ; ne pas changer leur logique.
   - Commerce international : 30 cas sur 276 sont rattachés aujourd'hui.
   - Gestion de projet : 15 sur 321. Mettre à jour le classeur de pilotage avec `LIVRABLES/remplir_classeur_pilotage.py`.
3. **Les 58 textes d'écran avec un symbole de formule (÷, × , =)** — liste dans `plan.txt` (ligne 674). Les réécrire en phrase dans `fr.json`, `en.json`, `ar.json`, sans toucher aux clés de la session 1.
4. **Les trois livrables du contrat** (articles 3, 8 et 17), dans un dossier `LIVRABLES/contrat/` :
   - le catalogue de données : chaque table et ses champs, tiré de `schema.prisma` (un script qui le génère, pour pouvoir le refaire) ;
   - l'inventaire des composants tiers et de leurs licences, tiré des `package.json` du serveur et du site ;
   - un guide de prise en main pour l'administrateur (connexion, gestion des comptes, comparateur, référentiels, sauvegarde du `.env`, mise en ligne).
5. **Familles ACC-** du cahier de gestion budgétaire : 8 identifiants sur 19 et 1 sur 10 ne sont pas retrouvés par leur numéro. Vérifier s'ils sont couverts sous un autre nom ; sinon les signaler à la session 1.

À la fin : ligne de suivi, mise à jour de la section 6 de `AUDIT_CONFORMITE_PJ_CLIENT.md` (marquer « fait » sans rien supprimer).

---

## Après les deux sessions (une seule session, sur demande)

1. Suite complète, tests navigateur compris ; corriger l'échec connu « account types » de l'administration.
2. Ajouter `SECRETS_KEY` dans le `.env` du serveur en ligne.
3. Refaire le zip, importer `larbi-en-ligne/mise-a-jour-base.sql`, vérifier le site.

## Messages de départ

- **Session 1 :** « Tu es la session 1. Lis PLAN_DEUX_SESSIONS.md et fais la partie Session 1, dans l'ordre. Tests légers seulement, pas de zip. »
- **Session 2 :** « Tu es la session 2. Lis PLAN_DEUX_SESSIONS.md et AUDIT_CONFORMITE_PJ_CLIENT.md, puis fais la partie Session 2, dans l'ordre. Tests légers seulement, pas de zip. »
