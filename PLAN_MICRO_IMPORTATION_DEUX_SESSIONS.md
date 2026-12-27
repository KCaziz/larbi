# Micro-importation : correctifs du client du 26/12 — plan sur deux sessions

Sources, dans `correction 1/` :
- `remarques statut micro importation.eml` : le message du client du 26/12, 23 h 09 ;
- `FINCLUDIA_PRO_Micro_importation_Correctifs.xlsx` : 12 feuilles, 32 demandes MI-01 à MI-32 et 47 cas de recette T-01 à T-47. C'est la pièce jointe du message, un fichier identique.

Le classeur est la référence : il reprend le message point par point et le précise. Chaque demande MI a au moins un cas de recette T.

## 0. Règles du client à appliquer partout (à ne pas réinventer)

| Paramètre | Valeur retenue | Source |
|---|---|---|
| Marchandises par déplacement | 1 800 000 DA au plus, inclus, toutes factures du voyage cumulées, sans report d'un voyage sur l'autre | R1 art. 2, feuille Douane |
| Déplacements | 2 par mois au plus, par titulaire, tous dossiers confondus | R1 art. 2 |
| Droit de douane | 5 % de la valeur en douane | R2 art. 143 |
| Base de l'IFU | (valeur en douane + droits) × 1,30 | R2 art. 143 |
| IFU | 0,5 % de cette base, libératoire, payé en douane à la mise à la consommation, sans second IFU sur les ventes | R2 art. 143 |
| TVA | aucune, ni à l'importation ni à la vente (prix final sans ligne de TVA). La taxe portée sur un justificatif de frais reste dans le coût, sans crédit de TVA. | R2, R4 |
| CASNOS | annuelle, par titulaire : forfait de 24 000 DA, ou 15 % de l'assiette réglementaire validée. Jamais par voyage, jamais 15 % du chiffre d'affaires du voyage. | R3 |
| Compte | compte en devises du titulaire à la Banque extérieure d'Algérie (BEA), alimenté par ses devises propres. L'apport n'est pas une vente. | R1 art. 5 et 7 |
| Autorisation | individuelle, valable un an, renouvelable auprès du ministère du commerce extérieur. Délai de délivrance de 5 jours ouvrables. Un dépôt ne vaut pas titre. | R1 art. 6, 11 et 12 |
| Statut | auto-entrepreneur micro-importateur : nationalité algérienne, résidence en Algérie, aucune autre activité rémunérée, carte ANAE portant la micro-importation, pas de RC, registre coté et paraphé | R1 art. 3 à 6 et 10 |
| Chiffre d'affaires | ventes livrées nettes d'avoirs. Les achats invendus ne s'en déduisent pas. Les seules réductions sont les avoirs et les remboursements. | message, MI-26 |

**Contradiction réglée :** le message écrit une fois « 180 000 par voyage ». Le tableau du message, le décret R1 et le classeur disent 1 800 000 DA. On retient **1 800 000 DA**.

**Cas de contrôle du client (feuilles Douane, Lots, Factures, Bilan, voyage V01)**, à rejouer dans un test unitaire :
- **Douane :** marchandises 150 000 DA, droits 7 500 DA, IFU 1 023,75 DA, base de l'IFU 204 750 DA.
- **Ventes et marge :** ventes nettes 163 800 DA, coût des unités vendues 103 360 DA, marge 60 440 DA, résultat 49 676,25 DA.
- **Stock :** stock final 62 900 DA. Coût rendu unitaire : lot A 1 020 DA, lot B 1 360 DA.
- **Clients :** encaissements 95 000 DA, créances 68 800 DA.
- **Trésorerie :** variation −82 023,75 DA.
- **Cas du plafond :** à 1 800 000 DA de valeur en douane, droits 90 000 DA, majoration 567 000 DA, base 2 457 000 DA, IFU 12 285 DA.

## 1. Ce qui existe déjà (à réutiliser, pas à refaire)

- **Opérations :**
  - `server/src/constants/finTrade.js` : `OPERATION_KINDS = ['micro_import', 'import', 'export']`, pièces de la micro-importation, `MICRO_IMPORT_RULES` PARM-026 à 031.
  - `server/src/constants/finFiscalSocialRules.js` : `IFU_MICRO_IMPORT = { rate: 0.005, flatMargin: 0.3, goodsPerTrip: 1 800 000 DA, tripsPerMonth: 2 }`.
- **Calculs déjà faits** dans `server/src/services/finTradeView.service.js` :
  - base de l'IFU = (valeur en douane + droits) × 1,3, puis IFU, formule FS-F16 ;
  - alerte au-delà de 1 800 000 DA ;
  - rang du déplacement dans le mois.
- **Modèles :** `FinBusinessOperation`, `FinBusinessOperationCost` et `FinBusinessOperationPiece`. Il y a aussi les lots et les dépôts de stock (`finStockDepot.service.js`), les factures, avoirs, paiements, relances et le registre (`finRegister.service.js`), et le dossier de projet (BMC et SWOT existent comme outils du dossier).
- **Écrans :** `Trade.jsx`, `TradeFile*.jsx`, `ProjectMicro.jsx`, `Invoicing.jsx`, `OperationBank.jsx`.

Chaque session commence par vérifier, pour chacune de ses demandes, ce qui est déjà fait. Une demande déjà couverte se ferme par un test qui rejoue le cas T du client.

## 2. Session 1 — dossier du titulaire, voyages, douane, compte BEA, accueil et projet

| Réf. | Priorité | Travail |
|---|---|---|
| MI-01 | P0 | Public Micro-importation : seul type d'opération `micro_import`, fixé côté serveur. Un type forcé (`import`, `export`) est refusé, même par accès direct. Le profil AE ordinaire reste séparé. (T-01) |
| MI-02 | P0 | Fiche « Micro-importateur » au lieu de « Entreprise » : identité, adresse, carte ANAE, NIF, CASNOS, autorisation, compte BEA masqué. Ni capital, ni associés, ni RC obligatoire. Remarque du client : « La fiche de l'entreprise doit se conformer au statut ». (T-02) |
| MI-03 | P0 | Liste des conditions de la feuille Conditions dans chaque voyage, avec trois états (« À compléter », « Conforme », « Bloquant »), la preuve et sa date. Elle est préremplie depuis la fiche et revérifiée à la date de l'opération. (T-03) |
| MI-04 | P0 | Historique des autorisations : dépôt, accusé, décision, dates du titre. Rappels à J−60, J−30 et J−7. Aucun renouvellement automatique, jamais antidaté, et un dépôt ne vaut pas titre. (T-04) |
| MI-05 | P0 | Deux voyages par mois : compter les voyages distincts du titulaire, réserver le rang en transaction, recontrôler à la confirmation et au changement de date. Un voyage à cheval sur deux mois demande un choix. Les simulations sont exclues. (T-05, T-06) |
| MI-06 | P0 | Plafond par voyage : cumul en DA de toutes les factures du voyage, avec utilisé, disponible et dépassement. 1 800 000 DA est inclus. Les frais de séjour ne comptent pas. (T-07, T-08) |
| MI-07 | P0 | Change et compte BEA : DA et devise d'origine, cours d'achat, de contrôle et de douane, source, date. Le compte n'est débité qu'au paiement constaté. L'apport personnel est séparé des ventes. Un retrait vers la caisse en devises est un transfert interne. Un cours nul est refusé. Remarque du client : « mettre en place un compte BEA pour la micro-importation ». (T-09, T-10) |
| MI-08 | P0 | Marchandises : liste d'exclusion (pharmacie, produits prohibés ou sensibles…), règle de la durée de vie restante strictement supérieure à 50 %, déclaration préalable par voyage. (T-11, T-12) |
| MI-09 | P0 | Douane : droits à 5 %, TVA et autres prélèvements à zéro. L'estimation et la quittance officielle restent toutes deux visibles, et un écart doit être justifié. (T-13, T-14) |
| MI-10 | P0 | IFU libératoire selon le § 0 et la quittance à la mise à la consommation. Les frais réels ne changent ni les droits ni l'IFU. (T-15, T-16) |
| MI-11 | P0 | TVA : en mode micro-importation, prix final sans ligne de TVA collectée et sans crédit de TVA. La taxe d'un justificatif de frais reste dans le coût. (T-17) |
| MI-12 | P1 | CASNOS annuelle : une fiche par titulaire et par année, forfait 24 000 DA ou régime général à 15 % de l'assiette validée. Rapprocher l'avis, les paiements et le solde. (T-18, T-19) |
| MI-28 | P0 | Tableau de bord propre à la micro-importation : voyages, plafond restant, titre, solde BEA par devise, stocks, coût unitaire, marge réelle, encaissements, dettes, retards, filtrés par période et par voyage. Un clic sur la marge ouvre son détail, et le filtre est gardé au retour. Remarques du client : « les tableaux de bord doivent être adaptés » ; « coût rendu par unité » et « marge d'opération » renvoient aujourd'hui à la gestion budgétaire, c'est un défaut à corriger. (T-43) |
| MI-29 | P1 | Clôture du voyage et rapport annuel : invendus, créances, dettes, preuves, droits, IFU, CASNOS. Les soldes ne sont pas remis à zéro au changement d'exercice. (T-44) |
| MI-30 | P1 | Projet GP02 : rétablir les onglets BMC et SWOT, versionnés, avec l'exemple de la feuille Projet. Remarque du client : « il n'y avait pas le BMC et le SWOT ». Les outils existent dans le dossier : vérifier pourquoi ils ne s'affichent pas pour la micro-importation (mode, modèle ou public). (T-45) |
| MI-31 | P1 | GP02 en 5 étapes sur 6 semaines (A1 à A5), avec les objectifs O1 (100 % des références vérifiées) et O2 (au moins 70 % vendus avec marge positive). (T-46) |
| MI-32 | P0 | Cloisonnement : lecture, modification, pièces et exports réservés au titulaire et au profil actif, contrôlés côté serveur. Coordonnées bancaires masquées, accès refusés journalisés. (T-47) |
| Schémas comptables | — | Remarque du client : « les schémas comptables doivent répondre aux besoins de la micro-importation ». Afficher seulement les écritures de la feuille Écritures (apport, achat, douane, réception, vente, encaissement, avoir, perte, CASNOS), pas les schémas généraux. |

**Fichiers de la session 1 :**
- serveur : `finTrade*.js`, `trade*.service.js`, `finTradeView.service.js`, `finTransition*`, `finFiscalSocialRules.js`, `finProjectMicro.service.js`, `finProjectDossier.js`, `finDashboards.js` (partie micro-importation), `finBusinessDashboards.service.js` ;
- écrans : `Trade.jsx`, `TradeFile*.jsx`, `OperationBank.jsx`, `ProjectMicro.jsx`, ainsi que la fiche de l'organisation.

## 3. Session 2 — achats, stock, lots, coûts, ventes, factures, tiers, comptabilité (et AE ordinaire)

| Réf. | Priorité | Travail |
|---|---|---|
| MI-13 | P0 | Facture fournisseur : référence interne, numéro d'origine, fournisseur, date, devise, échéance, lignes, pièces. Une facture peut alimenter plusieurs lots. Doublon détecté (titulaire, fournisseur, exercice, numéro normalisé), même avec un autre nom de fichier. (T-20) |
| MI-14 | P0 | Réception : lot, emplacement, provenance et bon pour chaque ligne. Seule la quantité reçue et libérée est disponible. Écarts et marchandises en attente isolés. Étiquette et bon avec les mentions de R1 art. 14. (T-21) |
| MI-15 | P0 | Coût rendu unitaire : achat, droits et frais directs sur le lot, et frais communs répartis selon une clé enregistrée (par défaut la valeur d'achat), avec le reliquat d'arrondi sur le dernier lot. Les frais de période restent hors stock. La carte « Coût rendu » ouvre ce détail, pas la gestion budgétaire. (T-22, T-23) |
| MI-16 | P1 | Prix et marge : prix conseillé = coût complet ÷ (1 − taux de marque), comparé au prix réel, avec la marge en DA et son taux, en nommant la base. Alerte si la marge est négative. La majoration forfaitaire de 30 % ne fixe aucun prix. (T-24) |
| MI-17 | P0 | Éditeur de facture de la micro-importation, ouvert depuis le client, le lot ou le voyage. Série propre (exemple : MI-V-2026-000001), numéro donné à la validation, rectification par avoir. Le retour ramène là d'où l'on vient. Remarque du client : « pour éditer une facture le site me renvoie à l'auto-entrepreneur ». (T-25, T-26) |
| MI-18 | P0 | Sortie de stock : réservation à la commande, puis sortie par lot à la remise effective, un seul mouvement par ligne livrée. Le bon, la facture et le paiement partagent la même livraison. Jamais de stock négatif, y compris quand deux utilisateurs livrent en même temps. (T-27, T-28) |
| MI-19 | P0 | « À crédit » renommé : « Comptant » par défaut, exigible le jour même, ou « À terme » avec une échéance obligatoire. Une facture non réglée reste due. Le texte explique l'effet. Remarque du client : « je n'ai pas compris ce que veut dire à crédit ». (T-29) |
| MI-20 | P0 | Suivi par facture : règlement (réglée, partielle, non réglée), exigibilité (non échue, échue) et retard séparés. Net, affectations, solde dû et pourcentage restant pour chaque client et chaque fournisseur. (T-30, T-31) |
| MI-21 | P0 | Pièce de règlement et affectations : un paiement peut solder plusieurs pièces du même tiers et de la même devise. Le reste non affecté devient une avance. Une réaffectation au-delà du montant est refusée. (T-32, T-33) |
| MI-22 | P0 | Avoir lié à la pièce : distinguer remise, retour physique et remboursement. Une facture soldée donne un crédit au tiers. Le chiffre d'affaires et le stock ne sont jamais corrigés deux fois. (T-34, T-35) |
| MI-23 | P1 | Rappels internes à J−7, J et J+1 avec lien vers la pièce, une seule fois par facture et par jalon, suspendus si la facture est soldée, annulée ou en litige. Les soldes sont visibles dans Clients, Fournisseurs, Factures et Accueil. (T-36) |
| MI-24 | P0 | Pertes et écarts : lot, quantité, coût, cause, preuve et date, confirmés par le titulaire. Casse, manquant et retour fournisseur sont distingués, et la perte entre dans le résultat. (T-37) |
| MI-25 | P0 | Écritures simplifiées produites depuis les événements validés (feuille Écritures), chacune reliée à sa pièce et à son voyage. Export pour le registre coté et paraphé. Une correction crée une ligne inverse, et un événement rejoué ne crée rien. (T-38) |
| MI-26 | P0 | Ventes et résultat : ventes livrées nettes, encaissé, marge sur les unités vendues, résultat après charges, et l'IFU de douane à part. Les invendus ne s'en déduisent pas. Contrôle sur le voyage V01 du § 0. (T-39, T-40) |
| MI-27 | P0 | Auto-entrepreneur ordinaire : même suivi par facture et par paiement (chaque facture indépendante, rapprochée sur le paiement réel des clients et des fournisseurs), sans quotas, lots de micro-importation ni IFU de douane. (T-41, T-42) |
| Traçabilité | — | Chemin complet d'une marchandise dans les deux sens : achat, douane, réception, lot, livraison, facture, paiement (route du type `GET /lots/{id}/historique`). |

**Fichiers de la session 2 :**
- serveur : `finBusiness.service.js` (documents, lignes, paiements, avoirs), `finBusinessView.service.js`, `finStock*.service.js`, `finRegister.service.js`, `finSmallEntity.service.js`, `finImportCash.service.js`, et les relances ;
- écrans : `Invoicing.jsx` et les écrans de stock, de clients et de fournisseurs, ainsi que la comptabilité.

## 4. Règles communes

- **Coordination des sessions :**
  - Ne jamais lancer de tests en même temps que l'autre session sur la même base. Les verrous sont dans le dossier temporaire `fincludia-test-slots`.
  - Fichiers partagés (`SUIVI_RECETTE.md`, `RESTE_A_FAIRE.md`, `larbi-en-ligne/mise-a-jour-base.sql`, `server/prisma/schema.prisma`, `fr.json`, `en.json`, `ar.json`) : relire juste avant d'écrire, n'ajouter que ses propres lignes, garder les fins de ligne CRLF.
- **Numéros :**
  - Session 1 : lignes de suivi R62-01, R62-02…, migrations `2027060x120000_…`.
  - Session 2 : lignes R63-01, R63-02…, migrations `2027060x183000_…`.
  - Chaque nouveau bloc SQL doit pouvoir être rejoué : `ADD COLUMN IF NOT EXISTS`, `DROP … IF EXISTS` avant d'ajouter une contrainte ou une clé étrangère.
- **Tests :**
  - Pendant le travail, tests légers seulement : les fichiers touchés, `tests/consistency/*.test.js` et, si une route change, `tests/security/authorization.test.js` et `tests/security/p5-01-audit.test.js`.
  - Chaque cas T du classeur fermé par un test porte son numéro dans le titre (par exemple « T-15 : … »).
  - Pas de suite complète ni de navigateur sans demande. Avec peu de mémoire, utiliser `--test-concurrency=1` ou `2`.
- **Textes d'écran :**
  - Jamais « client », « classeur », « onglet », « formule(s) », ni un texte vide.
  - Toute nouvelle raison d'erreur du serveur va dans `REASONS` de `Invoicing.jsx`, avec son texte dans `business.inv.errors` (fr, en, ar).
- **Sécurité et actions :**
  - Ne jamais lire le `.env`, ne pas arrêter le serveur du port 4000.
  - Pas de commit, de zip ni de mise en ligne sans demande.
- **À la fin, une seule session et sur demande :** suite complète, `SECRETS_KEY` sur le serveur en ligne, zip à plat, import du SQL, puis recette en ligne des 47 cas T.

## 5. Messages de départ

- **Session 1 :** « Tu es la session 1. Lis `PLAN_MICRO_IMPORTATION_DEUX_SESSIONS.md` et les deux fichiers de `correction 1/`, puis fais la partie Session 1, dans l'ordre du tableau (les P0 d'abord). Tests légers seulement, pas de zip. »
- **Session 2 :** « Tu es la session 2. Lis `PLAN_MICRO_IMPORTATION_DEUX_SESSIONS.md` et les deux fichiers de `correction 1/`, puis fais la partie Session 2, dans l'ordre du tableau (les P0 d'abord). Tests légers seulement, pas de zip. »
