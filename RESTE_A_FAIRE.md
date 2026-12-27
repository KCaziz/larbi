# FINCLUDIA — ce qui reste à faire (24/12/2026)

Ce fichier remplace test.txt au quotidien. test.txt est archivé tel quel dans `archives/test_2026-12-24.txt` : les commentaires du code qui citent « test.txt » renvoient à ce fichier archivé.

**Bilan : 49 lignes encore ouvertes** sur environ 1 970 exigences du client ; toutes les autres sont faites, avec leur note datée dans l'archive et une ligne dans SUIVI_RECETTE.md.

| Groupe | Lignes |
|---|---|
| 1. À coder | 0 |
| 2. Attend l'hébergeur ou un système extérieur | 21 |
| 3. Attend les règles du client | 6 |
| 4. Deuxième phase (décidé par le client le 22/12) | 22 |

## Règles de travail

- Une seule session travaille sur le projet.
- Tests légers : les fichiers touchés, `tests/consistency/*.test.js` et, si une route change, `tests/security/authorization.test.js` et `tests/security/p5-01-audit.test.js`. Suite complète et tests navigateur seulement sur demande.
- Ne pas arrêter le serveur du port 4000. Ne jamais lire le `.env`. La base est le conteneur Docker `larbi_mariadb_dev`.
- Pas de zip, de commit ni de mise en ligne sans demande.
- Une ligne faite est retirée de ce fichier et notée dans SUIVI_RECETTE.md (dernière ligne : **R58-119**, la suivante est R58-120).
- Migrations : la dernière est **20270524130000_whole_centimes** (une autre session utilise les heures en 183000, ex. 20270523183000_trade_pro_l1) ; la suivante est 20270525120000. Chaque migration est appliquée à la base de dev (`npm run reprise`), aux 12 bases de test (`node --env-file=.env tests/setup.js`) et ajoutée à la fin de `larbi-en-ligne/mise-a-jour-base.sql`.
- Textes de l'écran : jamais « client », « classeur », « onglet », « formule(s) », ni de texte vide.
- Toute nouvelle raison d'erreur côté serveur va dans `REASONS` de `client/src/pages/entreprise/Invoicing.jsx`, avec son texte dans `business.inv.errors` (fr, en, ar).

## Micro-importation (correctifs du client du 26/12) — état au 27/12

- **Session 1 (titulaire, voyages, douane, BEA, CASNOS, TVA, tableau, GP02) : codée et testée** (R62-01, `finMicroImportSession1.test.js`, T-01 à T-15). Migration `20270601120000_micro_import_holder`, déjà dans `mise-a-jour-base.sql`, pas encore en ligne.
- **Session 2 (achats, lots, ventes, tiers, écritures simplifiées) : voir R63-01.**
- À contrôler avant la mise en ligne, dans le navigateur : l'onglet « Fiche du micro-importateur », le tableau de bord (la marge et le coût unitaire ouvrent l'opération), le voyage avec ses conditions, le compte BEA et la CASNOS.
- Non traité, volontairement : l'exemple chiffré de la feuille « Projet » dans le Canvas de GP02 (MI-30) ; les cas T-02 et T-16 à T-19 et T-43 à T-47 du classeur n'ont pas leur test de bout en bout propre (leurs règles sont testées dans T-01 à T-15).

## Avant la prochaine mise en ligne

1. Lancer la suite complète, tests navigateur compris (dont `project-dossier-journey.test.js`, adapté au parcours « Voir l'aperçu » puis « Créer », jamais relancé) ; corriger l'échec connu « account types » de l'administration.
2. Ajouter `SECRETS_KEY` dans le `.env` du serveur en ligne (longue valeur aléatoire, à ne jamais changer).
3. Refaire le zip, importer `larbi-en-ligne/mise-a-jour-base.sql` (les migrations depuis 20270412 ne sont pas en ligne), vérifier le site.

## 1. À coder (0)

| Ligne | État | Exigence | Ce qui manque |
|---|---|---|---|

## 2. Attend l'hébergeur ou un système extérieur (21)

Sauvegardes, coffre de secrets, file d'événements vers un système extérieur : rien à publier tant qu'aucun connecteur n'est demandé. Chaque écriture est déjà atomique, rejouable et journalisée.

| Ligne | État | Exigence | Ce qui manque |
|---|---|---|---|
| SRV-0094 | partiel | Confidentialité et conservation | durée de conservation et gel légal des documents du coffre (lots F et G), suppression et rectification ; le délégué à la sécurité et la base légale sont du ressort de l’exploitant, hors code. |
| SRV-0010 | partiel | Connecteurs autorisés, mapping, schémas versionnés, quarantaine erreurs | imports de fichiers avec détection de doublon et rapport d'erreurs ; pas de connecteur comptable externe, de quarantaine ni de file d'événements durable (outbox) |
| SRV-0023 | pas fait | Chiffrement, sauvegardes, restauration testée, reprise après sinistre | HORS CODE 22/12 : sauvegardes, restauration testée et objectifs de reprise relèvent de l'hébergement, pas de l'application |
| SRV-0027 | pas fait | Axe capacité non confondu scoring solvabilité, poids et méthode transparents | exigence de plateforme ou de module (« Services … : transactions, validations, permissions, audit… »), couverte par les lignes de même thème ci-dessus ; aucun code propre identifié |
| SRV-0029 | pas fait | Tests de charge, filtrage fichiers malveillants, contrôle accès, audit externe | HORS CODE 22/12 : épreuves de charge et audit externe de sécurité, à faire avant une ouverture au public |
| SRV-0032 | partiel | Stockage coffre fort, rotation, révocation et scopes minimaux pour prestataires comptables, bancaires et servi | en-têtes de sécurité, limitation de débit et secrets en variables d'environnement ; pas de coffre de secrets ni d'audit externe |
| SRV-0033 | partiel | Table d’échanges, statut de synchronisation, reprise sur erreur, rapprochement des clés externes et mécanisme  | imports de fichiers avec détection de doublon et rapport d'erreurs ; pas de connecteur comptable externe, de quarantaine ni de file d'événements durable (outbox) ; 24/12 (R58-93) : la file d'événements, le statut de chaque envoi, la reprise sur erreur et l'… |
| SRV-0037 | pas fait | Mesurer temps de réponse, conflits de version, file d’événements, latence des tableaux et alertes. | HORS CODE 22/12 : épreuves de charge et audit externe de sécurité, à faire avant une ouverture au public |
| SRV-0055 | partiel | Imports comptables | imports de fichiers avec détection de doublon et rapport d'erreurs ; pas de connecteur comptable externe, de quarantaine ni de file d'événements durable (outbox) |
| SRV-0068 | pas fait | Reprise & sauvegardes | HORS CODE 22/12 : sauvegardes, restauration testée et objectifs de reprise relèvent de l'hébergement, pas de l'application |
| SRV-0074 | pas fait | Données initiales production | exigence de plateforme ou de module (« Services … : transactions, validations, permissions, audit… »), couverte par les lignes de même thème ci-dessus ; aucun code propre identifié |
| SRV-0093 | pas fait | Déploiement exploitation | exigence de plateforme ou de module (« Services … : transactions, validations, permissions, audit… »), couverte par les lignes de même thème ci-dessus ; aucun code propre identifié |
| SRV-0101 | partiel | Excel/CSV/ERP/banque | imports de fichiers avec détection de doublon et rapport d'erreurs ; pas de connecteur comptable externe, de quarantaine ni de file d'événements durable (outbox) |
| SRV-0117 | partiel | Gestion secrets et chiffrement | en-têtes de sécurité, limitation de débit et secrets en variables d'environnement ; pas de coffre de secrets ni d'audit externe |
| SRV-0120 | pas fait | Sauvegardes et reprise | HORS CODE 22/12 : sauvegardes, restauration testée et objectifs de reprise relèvent de l'hébergement, pas de l'application |
| SRV-0136 | pas fait | Sauvegardes et reprise | HORS CODE 22/12 : sauvegardes, restauration testée et objectifs de reprise relèvent de l'hébergement, pas de l'application |
| SRV-0157 | partiel | Protection OWASP, chiffrement en transit/repos, secret manager, sauvegardes | en-têtes de sécurité, limitation de débit et secrets en variables d'environnement ; pas de coffre de secrets ni d'audit externe |
| SRV-0159 | pas fait | RPO/RTO validés, procédure restauration, test de reprise | HORS CODE 22/12 : sauvegardes, restauration testée et objectifs de reprise relèvent de l'hébergement, pas de l'application |
| SRV-0160 | pas fait | Contrats, due diligence, registre sous-traitants, périmètre délégué | HORS CODE 22/12 : contrats et registre des sous-traitants, à tenir par l'exploitant |
| SRV-0208 | pas fait | Sauvegarde chiffrée, restauration testée | HORS CODE 22/12 : sauvegardes, restauration testée et objectifs de reprise relèvent de l'hébergement, pas de l'application |
| DEC-007 | pas fait | Architecture 3 environnements dev/recette/prod; migration DB, sauvegardes, pipeline CI, métriques, surveillanc | HORS CODE 22/12 : trois environnements, pipeline, sauvegardes et homologation relèvent de l'hébergement et de l'exploitation |

## 3. Attend les règles du client (6)

La fiche et le contrôle existent ; la règle par profession ou par secteur reste « à vérifier » jusqu'à ce que le client valide son référentiel (rien n'est présumé).

| Ligne | État | Exigence | Ce qui manque |
|---|---|---|---|
| SRV-0012 | partiel | Finalité, information, consentement/autorisation, droits, conservation, vérification ANPDP | RÉPONSE PROPOSÉE 24/12 : durée fixée par chaque organisation, 10 ans suggérés pour les pièces comptables, à faire confirmer par le juriste du client (point 20 de QUESTIONS_AU_CLIENT.md). |
| SRV-0019 | partiel | IRG/CNAS/salaires/temps selon règles datées approuvées | paramètres réglementaires administrables et marqués « provisoire, à confirmer » ; pas de circuit à quatre étapes (projet, révision juridique, approbation, publication) ni de retour arrière → 23/12 (R60-5) : les barèmes IRG, CNAS et salaires peuvent maintena… |
| GP06-F001 | partiel | Qualification — Choisir activité/formalité réelle | rubrique enregistrée et contrôle calculé par le serveur sur le cas chiffré du cahier ; reste : la règle du régime applicable n’est pas lue dans le référentiel. ; PARTIEL 23/12 (relu) : la fiche enregistre les données et la règle reste « à vérifier » ; la le… |
| GP07-F001 | partiel | Exercice — Vérifier profession et pièces | rubrique enregistrée et contrôle calculé par le serveur sur le cas chiffré du cahier ; reste : les prérequis par profession ne sont pas lus dans un référentiel validé. ; PARTIEL 23/12 (relu) : la fiche enregistre les données et la règle reste « à vérifier »… |
| GP09-F001 | partiel | Faisabilité — Qualifier site et capacité | rubrique enregistrée et contrôle calculé par le serveur sur le cas chiffré du cahier ; reste : les critères sectoriels ne sont pas lus dans un référentiel. ; PARTIEL 23/12 (relu) : la fiche enregistre les données et la règle reste « à vérifier » ; la lectur… |
| GP10-F001 | partiel | Qualification — Distinguer résidence et statut | rubrique enregistrée et contrôle calculé par le serveur sur le cas chiffré du cahier ; reste : les contrôles sectoriels ne sont pas lus dans un référentiel. ; PARTIEL 23/12 (relu) : la fiche enregistre les données et la règle reste « à vérifier » ; la lectu… |

## 4. Deuxième phase (22)

Courtier, Bourse Lab, règles CIP, feuilles de temps, API ouverte aux tiers : à ne pas faire avant le lancement de la phase 2.

| Ligne | État | Exigence | Ce qui manque |
|---|---|---|---|
| BOT-073 | partiel | Selon autorisation | le menu « Courtage et orientation » ouvre la partie Financement (orientation du besoin) ; pas de module de courtage avec prestataires et mandats |
| BOT-074 | pas fait | Selon autorisation | 23/12 : réponse du client du 22/12 : Bourse Lab en deuxième phase, ne pas construire maintenant. |
| TST-00162 | pas fait | Présences et feuilles de temps : un utilisateur autorisé renseigne ou importe les données, contrôle les sortie | pas de pointage ni de feuilles de temps dans l’application |
| TST-00213 | partiel | Vérification statut CIP partenaire : un utilisateur autorisé renseigne ou importe les données, contrôle les so | plateforme « à vérifier » ; aucune règle CIP fournie |
| TST-00215 | partiel | Fiche campagne information pédagogique : un utilisateur autorisé renseigne ou importe les données, contrôle le | fiche de campagne ; information pédagogique non testée |
| TST-00217 | partiel | Rapports et obligations CIP : un utilisateur autorisé renseigne ou importe les données, contrôle les sorties e | rapport de campagne ; obligations CIP non fournies |
| TST-00218 | pas fait | Profil et habilitation de l’intermédiaire : un utilisateur autorisé renseigne ou importe les données, contrôle | module courtier non précisé par le client |
| TST-00219 | pas fait | Mandat client et accord de transmission : un utilisateur autorisé renseigne ou importe les données, contrôle l | module courtier non précisé |
| TST-00220 | pas fait | Pipeline de mise en relation : un utilisateur autorisé renseigne ou importe les données, contrôle les sorties  | mise en relation non précisée |
| TST-00221 | pas fait | Comparaison des produits du partenaire : un utilisateur autorisé renseigne ou importe les données, contrôle le | module courtier non précisé |
| TST-00222 | pas fait | Honoraires / commissions et divulgation : un utilisateur autorisé renseigne ou importe les données, contrôle l | module courtier non précisé |
| TST-00226 | partiel | Rendement, volatilité et diversification : un utilisateur autorisé renseigne ou importe les données, contrôle  | rendement sur coût fictif ; volatilité et diversification non testées |
| TST-00227 | pas fait | Dividendes, obligations et sukuk : un utilisateur autorisé renseigne ou importe les données, contrôle les sort | dividendes, obligations et sukuk non simulés |
| TST-00228 | pas fait | Scénarios fictifs de stress : un utilisateur autorisé renseigne ou importe les données, contrôle les sorties e | scénarios de stress non simulés |
| REC-018 | pas fait | Marchés et instruments pédagogiques | TRI 22/12 (R60-29) : le module cherché n'existe pas dans l'application (forum, marchés pédagogiques, bourse fictive, mise en relation ou courtage) ; rien à coder tant que le client n'a pas précisé ce module (voir BOT-074 et DRT-009). |
| REC-200 | pas fait | Recherche de intermediation boursiere externe | TRI 22/12 (R60-29) : le module cherché n'existe pas dans l'application (forum, marchés pédagogiques, bourse fictive, mise en relation ou courtage) ; rien à coder tant que le client n'a pas précisé ce module (voir BOT-074 et DRT-009). |
| REC-201 | pas fait | Recherche de catalogue de titres fictifs | TRI 22/12 (R60-29) : le module cherché n'existe pas dans l'application (forum, marchés pédagogiques, bourse fictive, mise en relation ou courtage) ; rien à coder tant que le client n'a pas précisé ce module (voir BOT-074 et DRT-009). |
| REC-202 | pas fait | Recherche de ordres simules | TRI 22/12 (R60-29) : le module cherché n'existe pas dans l'application (forum, marchés pédagogiques, bourse fictive, mise en relation ou courtage) ; rien à coder tant que le client n'a pas précisé ce module (voir BOT-074 et DRT-009). |
| REC-203 | pas fait | Recherche de allocation et risque pedagogique | TRI 22/12 (R60-29) : le module cherché n'existe pas dans l'application (forum, marchés pédagogiques, bourse fictive, mise en relation ou courtage) ; rien à coder tant que le client n'a pas précisé ce module (voir BOT-074 et DRT-009). |
| DRT-009 | pas fait | Courtier / intermédiaire | 23/12 : réponse du client du 22/12 : deuxième phase, ne pas construire maintenant. |
| TDB-119 | pas fait | Mise en relation | 23/12 : réponse du client du 22/12 : lié au courtier, deuxième phase. |
| ORD-L4 | partiel | L4 : collaboration, reporting avancé et API | le rapport selon le public et le mode est livré (R58-17) ; aucune collaboration (commentaires, mentions) ni API ouverte aux tiers n’existe dans le code de la gestion de projet ; à décider avec le client et la session 1. |
