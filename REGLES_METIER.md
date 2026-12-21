# Règles métier — Gestion budgétaire FINCLUDIA

Référentiel unique des règles de calcul de la gestion budgétaire personnelle. Chaque règle donne sa **source** (document du client), les **écrans** qui l'appliquent et le **test** qui la vérifie. Une règle appliquée à un seul écran alors que d'autres affichent le même chiffre est un défaut : c'est l'origine de la plupart des retours de recette (R16, R28, R31).

Établi le 2026-12-03 à partir des documents du client, dans cet ordre de priorité (le plus récent prime) :

1. **Réponses du client en recette** — `test.txt`, consignées dans `SUIVI_RECETTE.md` (R1 à R31).
2. **Réponses écrites aux questions** — 2026-10-28 (C1 à C5, D1 à D4) et 2026-11-02 (H), consignées dans `TASKS.md`.
3. **Cahier consolidé** — `FINCLUDIA_Cahier_des_Charges_Consolide_Moteur_Budgetaire_Unique_.xlsx`, onglets 01, 04, 07, 08, 10B, 11, 14, 16, 21, 24.
4. **Gestion budgétaire centralisée** — `FINCLUDIA_Gestion_Budgetaire_Personnelle_Centralisee.xlsx`, onglets 01, 03, 04, 06B, 10, 13 (formules PB-F001 à PB-F027).
5. **Référentiel maître** — `FINCLUDIA_REFERENTIEL_MAITRE_EXCEL_BLOCAGES_AZIZ.xlsx`, onglets 09, 10, 12.
6. **Cahier complet** — `FINCLUDIA_Cahier_des_Charges_Complet.xlsx`, onglet 05, écran C12.

**Vérification automatique** : `server/tests/functional/finCoherence.test.js` lit tous les écrans sur 8 profils types et contrôle les invariants I1 à I7 listés au §13.

**Abréviations des écrans** :

| Abréviation | Écran |
|---|---|
| ACC | Accueil |
| AUJ | Aujourd'hui |
| SYN | Synthèse (rapport mensuel et courbes) |
| CPT | Mes comptes et page d'un compte |
| MVT | Mouvements |
| BUD | Budget |
| CAL | Calendrier |
| FU | Fonds d'urgence |
| RS | Réserve de sécurité |
| SF | Santé financière |

---

## 1. Principes

| ID | Règle | Source |
|---|---|---|
| RM-01 | Un seul moteur pour tous. Le profil (lycéen, étudiant, salarié…) ne change que la couche éducative, jamais les calculs ni le menu. | PB-PR-01/02, ARC-01/02 |
| RM-02 | Une donnée non renseignée est **« non calculé »**, jamais 0, tant qu'aucun écran ne peut donner le chiffre. Le même chiffre ne doit pas être « non calculé » sur un écran et connu sur un autre (invariant I7). | PB-PR-03 |
| RM-03 | Le **compte est la source de vérité** : chaque mouvement réel débite ou crédite exactement un compte (« Espèces » par défaut). | PB-PR-04, ARC-04 |
| RM-04 | Un **budget est une allocation**, jamais un mouvement d'argent. Seule une transaction réelle modifie un solde. | PB-PR-05, ARC-05, PB-F026 |
| RM-05 | Le **réel, le prévu et le planifié sont séparés** : un revenu attendu ou une échéance ne touche pas le solde avant confirmation. | PB-PR-08, 08_Transactions (statut) |
| RM-06 | Le **fictif** (portefeuille, objectif ou mouvement fictif) n'entre jamais dans le solde, le patrimoine, la santé financière ou une capacité. | ARC-06 |
| RM-07 | **Le même chiffre partout.** Un écran n'a pas de calcul propre : l'Accueil, la Synthèse, Aujourd'hui, la page d'un compte et la Santé financière lisent le même moteur (synthèse de période). | ACC-02 « aucun calcul propre » ; audit du 2026-12-03 |

## 2. Comptes et soldes

| ID | Règle | Source | Écrans | Test |
|---|---|---|---|---|
| RM-10 | **Solde d'un compte** = solde de départ + revenus − dépenses + virements reçus − virements envoyés (réalisés, à la date du jour). | PB-F001 | CPT, MVT, ACC | finAccount |
| RM-11 | **Solde total** = somme des comptes « inclus dans le total » et d'actif. Les passifs (carte de crédit, prêt) n'y sont jamais ajoutés. | PB-F002, PB-PR-07 | ACC, CPT, MVT, SYN | I4 |
| RM-12 | Inclusion dans le total par défaut, selon le type : oui pour espèces, compte courant, CCP, épargne (modifiable), mobile (modifiable) ; non pour investissement, carte de crédit, prêt, créance. | 07_Comptes AC-01 à AC-10 | création de compte | — |
| RM-13 | Un compte **tenu à part** du total n'apparaît que lorsqu'on le choisit seul. Il est alors calculé entièrement : revenus, dépenses, flux, budgets. | R9-06, R16-01 | ACC, SYN, MVT | I2 (P6) |
| RM-14 | **Le compte choisi est le même sur tous les écrans** (Accueil, Synthèse, Mouvements…). « Tous les comptes » = les comptes du solde total. | R17-05 | ACC, SYN, MVT, AUJ | I2 |
| RM-15 | Un **virement** entre deux comptes du total ne change pas le solde total. Il n'est jamais un revenu ni une dépense, et n'a pas de catégorie : il n'est jamais « à catégoriser ». | PB-F025, PB-PR-06, R31-02 | tous | I3, finRecette31 |
| RM-16 | **Carte de crédit** : les achats augmentent le passif, le règlement le réduit. La carte n'est pas ajoutée au cash. | PB-F027, AC-07 | CPT | P7 |
| RM-18 | Un compte **archivé** n'interfère dans aucun calcul : ni son solde, ni ses revenus, dépenses et revenu initial, sur tous les mois. Ses mouvements sont conservés. **Désarchivé, il réapparaît et chaque chiffre redevient exactement celui d'avant.** | validé par le client le 2026-12-03 | ACC, SYN, CAL, MVT, BUD | W4 |
| RM-19 | **Plusieurs devises** : les chiffres d'un total sont ceux de la devise de la personne ; les mouvements dans une autre devise sont comptés à part, jamais convertis ni additionnés, et l'écran le dit. Un compte en devise se lit seul, dans sa devise (courbe comprise). | 08_Transactions « pas de conversion implicite », audit 2026-12-03 | ACC, SYN, CPT | W11 |
| RM-17 | **Position nette** = actifs inclus au patrimoine − passifs inclus au patrimoine (distincte du solde total). | PB-F003 | CPT | finAccount |

## 3. Revenus

| ID | Règle | Source | Écrans | Test |
|---|---|---|---|---|
| RM-20 | **Revenus d'une période** = revenus **réalisés** de la période, plus les virements **reçus d'un compte hors du périmètre** (part « Transferts », R33). Un virement entre deux comptes du total se compense et n'y est pas. Un revenu déclaré mais pas reçu n'y est pas : il est « encore attendu ». Les « revenus d'activité » (sans transferts) servent à la santé financière et au taux d'épargne. | PB-F004 v2, C1 diag. n°2, R33 | ACC, SYN, AUJ, CPT | I1 |
| RM-21 | **Revenu initial** : le solde de départ d'un compte (réel, d'actif, compté dans le total ou choisi seul) est un revenu de la période de sa date d'ouverture. Il est compté dans les revenus, le flux et le taux d'épargne. Un solde de départ négatif est un revenu initial négatif. | R16-01 (client : « fait tous les calculs à partir du solde de départ ») | ACC, SYN, AUJ, CPT, SF | finRecette16, I1/I2 |
| RM-22 | **Revenu qui finance le mois suivant** : un revenu mensuel versé à partir du 20 (case cochée par défaut, modifiable) compte dans le mois qu'il finance, dès son premier jour. Le budget, l'Accueil, la Synthèse, le rapport, la page du compte, le calendrier (réel de la période) et la santé financière l'appliquent tous. Reçu en retard (après le 1er du mois financé), il compte quand il arrive. | R28-01, R31-01/03/06 | tous | finRecette31, I1, P1, P7 |
| RM-23 | Un revenu qui finance le mois suivant n'est **pas « encore attendu »** dans le mois où il tombe. Aujourd'hui le garde à confirmer à son arrivée, avec la mention « compté pour le mois suivant ». | R31-06, audit 2026-12-03 | ACC, BUD, AUJ | finRecette31 |
| RM-24 | **Une seule source pour les revenus réguliers** : un revenu suivi dans le calendrier est le revenu déclaré, le même. Le corriger d'un côté le corrige de l'autre ; déclarer un nom déjà suivi reprend la récurrence. | R29-01 | CAL, revenus | finIncomeUnifiedR29 |
| RM-25 | **Encore attendu** = revenus déclarés de la période non encore confirmés. Il est affiché à part (« Flux prévu »), jamais ajouté aux revenus. | R10-05, R18-14 | ACC, BUD | finRecette17 |
| RM-26 | Un salaire tombant un jour non ouvré : « jour ouvré précédent » (présélectionné), « suivant » ou « date exacte ». | C4 | CAL | — |
| RM-27 | Normalisation au mois : hebdomadaire × 52/12, trimestriel ÷ 3, semestriel ÷ 6, annuel ÷ 12. | F001 | revenus, BUD | unit |

## 4. Dépenses, épargne, virements

| ID | Règle | Source | Écrans | Test |
|---|---|---|---|---|
| RM-30 | **Dépenses d'une période** = dépenses **réalisées**, plus les virements **émis vers un compte hors du périmètre** (part « Transferts », R33). Un virement entre deux comptes du total se compense. Les « dépenses d'activité » (sans transferts) servent à la santé financière. | PB-F005 v2, R33 | ACC, SYN, CPT | I1/I2 |
| RM-31 | **L'épargne n'est pas une dépense.** Un virement vers un compte d'épargne, ou un mouvement sur une catégorie « objectif », est de l'épargne : il est hors des dépenses sur **tous** les écrans, y compris la page du compte. | AC-04, 11_Analyse « séparer transfert vers épargne et dépense », audit 2026-12-03 | ACC, SYN, CPT | I2 (P5) |
| RM-32 | **Épargne nette** = versements vers l'épargne − retraits. **Taux d'épargne** = épargne nette / revenus de la même période (si revenus > 0). | F007, F008 | ACC, SYN, SF | finSavings |
| RM-33 | **Dépenses essentielles** = dépenses des catégories marquées « essentielle » (modifiable par catégorie). | AN-F001 | RS, FU | finReserve |
| RM-34 | Une **dépense prévue** ne touche ni le solde ni les dépenses réelles ; elle est comptée dans le « prévu ». | PB-PR-08 | ACC, BUD | P7 |

## 5. Flux net et rapport mensuel

| ID | Règle | Source | Écrans | Test |
|---|---|---|---|---|
| RM-40 | **Flux net** = revenus − dépenses de la période. Avec un seul côté connu, l'autre compte pour 0. | PB-F006, R10-12 | ACC, SYN, AUJ, CPT | I1 |
| RM-41 | **Le rapport se vérifie** : solde au début + flux net + épargne mise de côté ou reprise + virements avec des comptes hors du solde + reçu pour le mois suivant = solde à la fin. Chaque ligne est affichée. Le solde au début retire le revenu initial des comptes ouverts dans le mois et le salaire reçu d'avance pour ce mois. | R16, R31, audit 2026-12-03 | SYN | I3 |
| RM-42 | **Chaque point des courbes est expliqué** : revenus − dépenses = flux, dont revenu initial, dont revenu reçu d'avance ; « aucun mouvement » pour un mois vide. | R31-03 | SYN | finRecette31 |
| RM-43 | Sections du rapport mensuel R-01 à R-12 (résumé, comptes, dépenses, budgets, méthode, scénarios, objectifs, fonds d'urgence, dettes, patrimoine, qualité, formation). | 14_Synthese_Rapports | SYN | finReport |
| RM-44 | Tendance = (période − période précédente) / \|période précédente\|, si la base ≠ 0. | PB-F023 | SYN, ACC | unit |

## 6. Budgets

| ID | Règle | Source | Écrans | Test |
|---|---|---|---|---|
| RM-50 | Un budget est rattaché **à un compte ou au solde total**. | test.txt R14 | BUD | finRecette14 |
| RM-51 | **Ressources totales** = solde des comptes du budget au début (si « reprendre le solde ») + revenus de la période (reçus + encore attendus). | R13-03, R17-01 | BUD | I6 |
| RM-52 | Le **revenu reçu avant la période pour la financer** (salaire du 27) est affiché en **revenus de la période** et retiré du solde au début. Le total ne change pas. | R31-01 | BUD | finRecette31 |
| RM-53 | **Reste à affecter** = ressources totales − total prévu de ce budget − ce qu'allouent les **autres budgets du même compte** sur la même période (au prorata des jours communs, aucun si les périodes se touchent seulement) − contributions prévues aux objectifs (fonds d'urgence compris) − provisions. Les mensualités de dette déjà dans les budgets ne sont pas retirées deux fois. La soustraction est affichée. Tous les budgets d'un même compte et d'une même période affichent le même reste. | PB-F009, C2, R28-02, R31-01 | BUD | I6 |
| RM-54 | **Une catégorie va dans son enveloppe, quel que soit le compte** qui l'a payée. Une dépense d'une autre catégorie du même groupe va dans l'enveloppe du groupe quand le budget n'en a qu'une pour ce groupe. | R16-05 (remplace R13-01, R14) | BUD, CPT | finRecette16 |
| RM-55 | **Budget restant d'une enveloppe** = alloué − dépenses éligibles + report ; il peut être négatif. Le taux peut dépasser 100 %. Aucune dépense n'est bloquée. | PB-F008, PB-F010, 10B | BUD | finBudget |
| RM-56 | **Report** = max(0 ; reste). Un dépassement n'est reporté (en moins) que si la personne le choisit. | C1 | BUD | finBudget |
| RM-57 | **Budget journalier** = max(0, restant) / jours restants ; le dépassement est affiché à part. Moyenne par jour = dépenses / jours écoulés (≥ 1) ; projection = moyenne × jours de la période. | PB-F011 à PB-F013 | BUD | finBudget |
| RM-58 | Un budget créé après des dépenses les agrège aussitôt ; le modifier ou le supprimer ne touche aucune transaction. | 10B | BUD | finBudget |
| RM-59 | Deux budgets du même nom sont refusés sur la même période ; d'un mois à l'autre, le même nom est accepté (budget reconduit). | R29-06 | BUD | finBudgetR28 |
| RM-61 | **Répartir selon 50/30/20 (ou 80/20)** : sur les revenus de la période du budget, besoins 50 %, envies 30 %, épargne 20 % ; chaque enveloppe garde son poids dans sa poche, une enveloppe « Épargne / investissement » est proposée s'il n'y en a pas ; rien n'est modifié avant « Appliquer » (ARC-08). | R32 (client : « je ne trouve pas comment le répartir ») |
| RM-60 | Une période qui n'est pas un nombre entier de mois ne rapporte pas les revenus mensuels : aucun reste à affecter n'est inventé. | PB-F009 | BUD | finBudget |

## 7. Objectifs

| ID | Règle | Source | Écrans |
|---|---|---|---|
| RM-70 | Progression = capital affecté / cible (affichage plafonné à 100 %, excédent à part) ; reste = max(0, cible − capital) ; mois minimum = ceil(reste / contribution), sinon non calculable. | PB-F014 à PB-F016 | objectifs, ACC |
| RM-71 | Modèles GO-01 à GO-17, plus « Autre objectif » (nom, icône, couleur, montant, date). | D1 | objectifs |
| RM-72 | Un objectif rattaché à un compte suit le solde de ce compte — sur **tous** les écrans (Accueil, Aujourd'hui, Synthèse, page Objectifs). | P8-12, audit 2026-12-03 | objectifs, FU, ACC, AUJ, SYN |
| RM-73 | Au plus 3 objectifs prioritaires sur l'Accueil, par priorité de l'utilisateur. | ACC-13 | ACC |

## 8. Fonds d'urgence et réserve de sécurité — deux choses distinctes

| ID | Règle | Source | Écrans | Test |
|---|---|---|---|---|
| RM-80 | Le **fonds d'urgence** est un objectif (GO-01). Mois couverts = **capital de l'objectif** / dépenses essentielles d'un mois ; cible = dépenses essentielles × cible en mois ; manque = max(0, cible − capital). | PB-F017 à PB-F019, GO-01 | FU, SYN R-08 | finReserve |
| RM-81 | La **réserve de sécurité** est un **objectif** (modèle GO-18, proposé à la création d'un objectif et affiché dans « Objectifs & sécurité ») : montant visé = **salaire mensuel × 2, 3, 4, 5 ou 6 mois** (au choix, modifiable) ; mois couverts = capital de l'objectif ÷ salaire mensuel ; manque = max(0, visé − capital). Formules RS-01 à RS-03. | client, 2026-12-05 (remplace la lecture R31 « toute l'épargne des comptes d'épargne ») | RS, ACC (carte), objectifs | finRecette32 |
| RM-82 | **Salaire mensuel** = les revenus déclarés comme salaire, ramenés au mois ; à défaut, l'ensemble des revenus déclarés (dit à l'écran). Le capital de la réserve est celui de son objectif (ses contributions, ou son compte s'il en a un) : les autres comptes d'épargne n'y sont pas ajoutés. | client, 2026-12-05 | RS | finRecette32 |
| RM-83 | Un compte nommé comme le fonds (« Fonds d'urgence ») alors que l'objectif n'est rattaché à aucun compte : le rattachement est **proposé**, jamais fait à la place de la personne. | R31-04 | FU | finRecette31 |
| RM-84 | Cible en mois par défaut selon le profil : lycéen 1, étudiant 2, jeune actif ou salarié stable 3, revenu irrégulier ou saisonnier 6. Toujours modifiable ; la régularité du revenu est déclarée (« Stable / Irrégulier / Saisonnier »). | GO-01, C3 | FU, RS | finReserve |
| RM-85 | Dépenses essentielles avant un mois d'historique : l'estimation de la personne, sinon les enveloppes essentielles du budget, sinon les dépenses essentielles déjà enregistrées (un minimum, dit comme tel). | R9-08, R12-01 | FU, RS | finReserve |
| RM-86 | **Reste à vivre** = revenus nets − charges fixes − mensualités obligatoires. Sans revenu déclaré, il part du revenu initial. Il est distinct du flux net. | F006, R11-15, R16-02 | FU | finRecette16 |

## 9. Dettes

| ID | Règle | Source | Écrans |
|---|---|---|---|
| RM-90 | Service mensuel = Σ mensualités obligatoires des dettes actives ; taux d'effort = mensualités / revenus nets × 100 (indicateur descriptif, jamais un accord de crédit). | F017, F018, PB-F020 | dettes, SF |
| RM-91 | **Aucune dette enregistrée = taux d'effort 0 %, donc « pas de pression » (score 100).** | validé par le client le 2026-12-03 | SF |
| RM-92 | Prêter de l'argent sort du compte au moment réel (créance suivie à part) ; emprunter entre sur le compte (dette suivie à part). | D-01, D-02 | dettes, CPT |

## 10. Santé financière (F053)

| ID | Règle | Source |
|---|---|---|
| RM-100 | Indice = Σ (sous-score × poids) / Σ poids des dimensions **disponibles**. Une dimension non mesurable sort du calcul et l'indice est dit « partiel ». Jamais un score de crédit ; jamais montré à un mineur. | F053, 21_Sante_Financiere |
| RM-101 | Poids : équilibre 25, réserve 20, dette 20, épargne 15, objectifs 10, budgets 5, qualité des données 5. | réponse du 2026-10-28 |
| RM-102 | **Équilibre** = flux net / revenus du mois (les mêmes que l'Accueil). Grille : ≥ 10 % → 100 ; 5–10 % → 85 ; 0–5 % → 65 ; −5–0 % → 30 ; < −5 % → 0. | 10_Sante_Baremes « normalisation détaillée (B) » |
| RM-103 | **Réserve / résilience** = mois de dépenses essentielles couverts par le **fonds d'urgence** (RM-80) — depuis le 2026-12-05 la réserve de sécurité se compte en mois de salaire, une autre mesure. Grille : ≥ 6 → 100 ; 3–6 → 85 ; 1–3 → 55 ; 0,5–1 → 30 ; > 0–0,5 → 10 ; 0 → 0. | 10_Sante_Baremes, 12_Reserve |
| RM-104 | **Dette** = taux d'effort (RM-90, RM-91). Grille : ≤ 20 % → 100 ; ≤ 30 % → 80 ; ≤ 40 % → 50 ; ≤ 50 % → 25 ; au-delà → 0. | 10_Sante_Baremes (barème 8.1) |
| RM-105 | **Épargne** = taux d'épargne du mois (RM-32). Grille : ≥ 20 % → 100 ; 10–20 % → 80 ; 5–10 % → 60 ; 0–5 % → 30 ; < 0 → 0. | 10_Sante_Baremes |
| RM-106 | **Budgets** : pour chaque budget, r = réel / alloué ; 100 si r ≤ 1, 100 × (2 − r) entre 1 et 2, 0 au-delà ; moyenne pondérée par l'alloué ; sans budget, non calculé. | C5 |
| RM-107 | **Objectifs** = 70 % trajectoire + 30 % régularité, pondérés par la priorité ; le fonds d'urgence en est exclu (il est déjà dans la réserve). **Qualité des données** = 40 % complétude + 30 % fraîcheur + 30 % pointage. | réponse H du 2026-11-02 |
| RM-108 | Chaque dimension **affiche le ratio mesuré et sa grille**, pour que le client puisse vérifier la note. | R31-05 |

## 11. Accueil

| ID | Règle | Source |
|---|---|---|
| RM-110 | Solde total (ou du compte choisi) en grand, accès direct à la Synthèse, revenus, dépenses et flux de la période choisie (Jour, Semaine, Mois, 90 jours, Année, Période). La période choisie s'applique à tous les chiffres et graphiques de la page. | ACC-01 à ACC-06 |
| RM-111 | Les chiffres de l'Accueil sont ceux de la Synthèse pour la même période et le même compte (invariant I1). | ACC-02 |
| RM-112 | Carte « Réserve de sécurité » : mois de salaire couverts, cible, manque (RM-81). | ACC-12, R32 |
| RM-115 | **Le calendrier suit le compte choisi** comme les autres écrans : un compte tenu hors du total n'y apparaît, prévu comme réel, que lorsqu'on le choisit ; sur le total, ni son prévu ni son réel. | R32 (client : « revenu réel non calculé ») |
| RM-116 | **Une action n'est faite qu'une fois** : une même écriture déjà en cours n'est jamais renvoyée (double clic), et une contribution porte une clé anti-répétition réservée dès son arrivée au serveur ; une contribution se supprime depuis son objectif (le virement est annulé sur les deux comptes). | R32 |
| RM-119 | **Flux net (PB-F006 v2, client 2026-12-05)** : toutes les opérations qui entrent et sortent du périmètre — revenus − dépenses + virements reçus − virements émis + épargne reprise − épargne mise. Deux comptes du total se compensent. Depuis R33, revenus et dépenses comptent aussi les virements qui traversent le périmètre (RM-20, RM-30) ; l'indice de santé lit l'activité seule, (revenus d'activité − dépenses d'activité) ÷ revenus d'activité — validé par le client. | R32 |
| RM-120 | **Réserve de sécurité, méthode au choix** : « mois de salaire » (objectif GO-18, RS-01 à RS-03) ou « ratio » (épargne liquide ÷ dépenses essentielles, F014 à F016, écran C12). Le choix est retenu par personne ; par défaut, mois de salaire. L'Accueil suit la méthode choisie. | R32 |
| RM-117 | **Compte professionnel** : le titulaire d'une organisation peut relier un de ses comptes personnels (ouvert, même devise). Chaque règlement de facture fait ensuite y crée un mouvement réel — vente encaissée = revenu « Autre revenu », achat payé = dépense « Autre dépense variable » — dans la même transaction que le règlement. Rien pour un règlement futur, un compte archivé ou d'une autre devise. Catégories validées par le client le 2026-12-05. | R32 |
| RM-118 | Une facture existante s'enregistre avec son numéro et sa pièce (photo ou PDF), privée à l'organisation et supprimée avec le document. | R32 |
| RM-122 | **Solde restant (R33)** : le solde positif laissé par la période précédente (solde de début − revenu initial − revenus reçus d'avance) est affiché **à part**, d'une autre couleur que le revenu du mois, jamais ajouté au total « Revenus ». Le budget se fait d'abord sur le revenu du mois. | R33 (client 2026-12-05) |
| RM-123 | **Dépassement (R33)** : des dépenses supérieures au revenu du mois sont signalées ; le message dit si le dépassement entame le solde restant ou s'il n'en reste plus. | R33 |
| RM-124 | **Solde négatif de la période précédente (R33)** : une part rouge sur le camembert des revenus, et une question : « solder avec le revenu » (déduit, par défaut), « laisser visible » (affiché, non déduit) ou « supprimer » (ni affiché ni déduit ; le solde réel du compte ne change pas). Le choix est gardé par mois et par périmètre (total ou compte). | R33 |
| RM-125 | **Synchronisation (R33)** : Accueil, Synthèse, Budget, Comptes et Calendrier donnent les mêmes revenus, dépenses, transferts et solde restant pour la même période et le même périmètre (invariants I1, I2, I5). | R33 |
| RM-113 | La liste des mouvements de l'Accueil suit la période choisie (« Mois » = le mois en cours) ; chaque mouvement affiche sa propre catégorie. | ACC-05, audit 2026-12-03 |
| RM-114 | Un compteur dit sa période : « à pointer ce mois-ci » (Synthèse) ou « tous mois confondus » (Aujourd'hui). | audit 2026-12-03 |

## 11 bis. Langues

| ID | Règle | Source |
|---|---|---|
| RM-120 | Les catégories officielles, leurs groupes et leurs familles sont affichés dans la langue de lecture (français, anglais, arabe) ; un nom saisi par la personne (compte, objectif, revenu, budget, catégorie personnelle) reste tel qu'elle l'a écrit. | autorisé par le client le 2026-12-03 |
| RM-121 | Les types de compte et les dimensions de la santé financière sont traduits ; une note « 69 / 100 » se lit dans cet ordre en arabe. | audit 2026-12-03 |

## 11 ter. Production (PMI) — lot P, 2026-12-06

| Réf. | Règle | Source |
|---|---|---|
| RM-126 | L'arborescence de production est site > atelier > ligne ; un nom n'est utilisé qu'une fois par niveau ; une ligne porte sa capacité horaire (unités par heure). Un niveau qui a encore des ordres ouverts ne s'archive pas. | ECR-0110 |
| RM-127 | Une nomenclature est une version datée d'un produit fini. Elle naît en brouillon ; la valider en fait LA version active et archive la précédente ; une version validée ne se réécrit jamais. Coût standard matière par unité = Σ(quantité normative × coût standard du composant) ; coût des pertes = ce montant × taux de pertes ; non calculable si un coût standard manque. | ECR-0111, ECR-0235 |
| RM-128 | Un ordre de fabrication est prévu, en cours, terminé ou annulé. Matières prévues = quantité normative × quantité cible × (1 + taux de pertes). Disponible pour un ordre = stock physique − ce que les ordres ouverts planifiés avant lui doivent encore consommer ; manque = max(0, reste à consommer − disponible). Un ordre en retard est un ordre ouvert dont la fin prévue est passée. | ECR-0112, ECR-0234 |
| RM-129 | Une consommation est une sortie du lot d'où vient la matière, rattachée à l'ordre en cours ; un retour rend au même lot au plus ce que l'ordre en a sorti. Le stock reste la seule source des quantités et des valeurs (aucun double compte achat / consommation). Écart matière = consommé − standard pour le volume réellement produit (bons + rebuts). | ECR-0113, ECR-0235 |
| RM-130 | Clore un ordre demande la quantité bonne et une preuve ; la quantité bonne entre en stock comme un lot du produit, au coût des matières consommées. Coût matière unitaire = coût matière ÷ quantité bonne. La main-d'œuvre et les frais n'y sont pas (dit à l'écran). | ECR-0112, ECR-0234 |
| RM-131 | Taux de rebut = rebuts ÷ produits traités ; les retouches sont comptées à part ; rebuts + retouches ne dépassent pas les produits traités ; la cause est demandée dès qu'il y a un rebut ou une retouche. | ECR-0115, ECR-0239 |
| RM-132 | Capacité d'une ligne ou d'un atelier pour un mois : heures disponibles saisies (une proposition calendrier × jours ouvrés est affichée, jamais retenue sans confirmation). Temps planifié = disponible − arrêts planifiés ; disponibilité = (temps planifié − arrêts non planifiés) ÷ temps planifié ; taux d'utilisation = heures machine réelles des ordres clos ÷ heures disponibles ; utilisation de la capacité = volume produit (bons + rebuts) ÷ (capacité horaire × heures disponibles) ; performance = volume ÷ (capacité horaire × heures utilisées) ; qualité = bons ÷ volume ; TRS = disponibilité × performance × qualité. Taux de charge = (heures utilisées + heures prévues des ordres ouverts du mois) ÷ (disponible − tous les arrêts) ; au-delà de 100 % la ligne est saturée ; la plus chargée est le goulot. | ECR-0114, ECR-0236 |
| RM-133 | Un arrêt porte sur une ligne ou un atelier, jamais sur un site ; il est planifié (maintenance préventive, réglage) ou non (panne, maintenance corrective, autre) — modifiable arrêt par arrêt. Coût de maintenance = pièces + main-d'œuvre + prestataires ; sans aucun coût saisi il n'est pas calculé (jamais « 0 »). Les montants ne sont saisis et lus que par ceux qui lisent les chiffres. | ECR-0236, ECR-0240 |
| RM-134 | Non-qualité du mois = rebuts valorisés + retouches + réclamations. Rebut valorisé = coût matière de l'ordre ÷ (bons + rebuts) × rebuts ; un montant saisi le remplace, sans double compte. Retouches = heures × coût horaire. Coût par produit bon = total ÷ quantité bonne. Le budget qualité dépassé est signalé ; sans coût horaire, l'estimation est dite partielle. | ECR-0116 |
| RM-135 | Écarts matière des ordres clos du mois : effet quantité = (consommé − standard pour le volume réel) × coût standard ; effet prix = valeur réelle consommée − consommé × coût standard ; un écart positif est défavorable. Un composant sans coût standard n'est pas compté (et c'est dit). | ECR-0118 |
| RM-136 | Marge industrielle par produit vendu dans le mois : ventes = lignes de factures de vente portant l'article (devises converties), moins la part des avoirs ; coût des ventes = au choix, le coût réel des lots prélevés par ces factures (moins les retours en stock des avoirs) ou le coût standard de la nomenclature active × quantité. Marge provisoire si une partie des ventes n'a pas été prélevée en stock ; référence déficitaire si la marge est négative ; concentration = part du premier produit dans les ventes. | ECR-0119 |
| RM-137 | Énergie : un relevé par mois et par périmètre (usine ou site / atelier / ligne), coût = kWh × prix du kWh ; coût par unité = coût ÷ quantité bonne des ordres clos du périmètre, non calculé sans production ; comparé au mois précédent. Simulation : consommation annuelle d'après les 12 derniers mois lus (moins de mois sont ramenés à l'année, c'est dit) × économie testée × prix moyen ; retour = investissement ÷ gain annuel. | ECR-0126 |
| RM-138 | Projet d'investissement : budget, engagé, reste = budget − engagé ; rendement simple = (gain annuel × durée − budget) ÷ budget ; délai de retour = budget ÷ gain annuel, aucun retour si le gain est nul ou négatif. Ce sont des projections. | ECR-0240, ECR-0126 |
| RM-139 | Synthèse du mois : marge industrielle, ventes nettes, utilisation de la capacité, TRS moyen des lignes calculables, taux de rebut des contrôles, coût matière par produit bon, écart au standard ; stock moyen = (stock au début + stock à la fin du mois) ÷ 2 ; rotation = coût des ventes ÷ stock moyen ; jours de stock = stock moyen ÷ coût des ventes × jours du mois ; délais clients / fournisseurs et BFR repris du pilotage ; cycle de conversion = délai clients + jours de stock − délai fournisseurs. La trésorerie nette n'est pas calculée : le fonds de roulement vient du bilan, absent de l'application. | ECR-0241 |

## 11 quater. Achats (Micro-entreprise, PME, PMI) — lot Q, 2026-12-06

| Réf. | Règle | Source |
|---|---|---|
| RM-140 | Une commande d'achat naît en brouillon et n'engage rien ; approuvée (par le titulaire ou le gestionnaire), elle est engagée ; elle passe « reçue en partie » puis « reçue » au fil des réceptions. Seuls un brouillon et une commande approuvée sans réception s'annulent, avec un motif ; le reste d'une commande reçue en partie se solde, avec un motif. Une commande modifiée entre-temps par un autre utilisateur n'est jamais écrasée. | ECR-0259 |
| RM-141 | Engagé d'une commande = Σ (quantité restant à recevoir × prix unitaire HT) tant qu'elle est approuvée ou reçue en partie. Reste du budget d'une famille pour un mois = budget − factures d'achat du mois de cette famille − ce que les commandes du mois coûteront encore sans être facturées (valeur acceptée + valeur attendue − facturé). | ECR-0259 |
| RM-142 | Une réception porte son bon de livraison et, par ligne, le reçu et l'accepté ; l'accepté ne dépasse ni le reçu ni le reste commandé (le surplus est une autre commande) ; ce qui est refusé demande son défaut ; refuser une livraison entière, c'est n'en rien accepter. Écart quantité = commandé − accepté. | ECR-0260 |
| RM-143 | L'accepté d'un article de stock entre en stock comme un lot, au prix de la commande. La facture du fournisseur enregistrée depuis la commande y est rattachée et n'ajoute rien au stock (un seul événement par source) ; son écart avec la valeur reçue est affiché, jamais corrigé par l'application. | ECR-0260 |
| RM-144 | Évaluation d'un fournisseur : taux de livraisons conformes = réceptions où tout le reçu est accepté ÷ réceptions ; ponctualité = réceptions au plus tard à la date attendue ÷ réceptions ayant une date attendue ; retard moyen des réceptions en retard ; délai réel moyen = réception − date de commande ; score sur 100 = moyenne de la conformité et de la ponctualité, non calculé sans l'une d'elles. Exposition = engagé + factures dues non payées. Le risque est signalé à la main, avec son motif. | ECR-0258 |

## 11 quinquies. Dépôts, commandes clients, analytique — lot Q (2e partie), 2026-12-06

| Réf. | Règle | Source |
|---|---|---|
| RM-145 | Le stock d'un article se suit par dépôt ; le stock sans dépôt est celui du dépôt principal. Un transfert sort la quantité des lots les plus anciens du dépôt de départ et la fait entrer au dépôt d'arrivée au même coût unitaire : la valeur totale ne change pas. On ne transfère ni vers le même dépôt ni plus que ce que le dépôt de départ contient. | ECR-0261 |
| RM-146 | Inventaire : écart = compté − théorique du dépôt. Un manquant sort comme une perte des lots les plus anciens (son coût reste dans les unités restantes, règle du client) ; un surplus entre comme un lot au coût moyen pondéré de l'article. Valeur de l'écart = écart × coût moyen. Un article non saisi n'est pas compté. | ECR-0261 |
| RM-147 | Disponible = en stock − réservé par les commandes clients confirmées ou livrées en partie. Couverture (mois) = stock ÷ sorties mensuelles moyennes des 90 derniers jours ; non calculée sans sortie. Taux de rupture = articles suivis (avec un stock minimum) sous leur minimum ÷ articles suivis × 100. Une alerte signale chaque article sous son minimum. | ECR-0261 |
| RM-148 | Une commande client naît en brouillon et ne réserve rien ; confirmée, elle réserve ; chaque livraison (bon BL) sort le stock du dépôt choisi, sans dépasser le reste commandé ni le stock du dépôt, et la commande passe « livrée en partie » puis « livrée ». Seuls un brouillon et une commande confirmée sans livraison s'annulent, avec un motif. | ECR-0262 |
| RM-149 | La facture émise depuis la commande reprend le livré non encore facturé, au prix net de remise ; elle ne sort pas le stock une seconde fois et son coût des ventes est celui des lots sortis à la livraison. CA commandes = Σ lignes nettes des commandes ouvertes, distinct du CA facturé. Marge attendue = ligne nette − quantité × coût moyen actuel. Temps de cycle = première livraison − date de commande. | ECR-0262 |
| RM-150 | Analytique : une facture se rattache à un centre (centre, projet, produit ou client). Coûts directs = achats rattachés ; charges communes = achats du mois non rattachés, réparties par la clé du mois, dont les parts font exactement 100 % ; sans clé validée, coûts alloués et marges nettes ne sont pas calculés. Marge brute = ventes − coûts directs ; marge nette = ventes − coût complet ; écart au budget = coût complet − budget mensuel. Résultat de gestion = ventes − achats du mois, factures seulement. | ECR-0263, ECR-0230 |

## 11 sexies. Écrans `public_cible/` du 2026-12-07

Relevées dans le code et `SUIVI_RECETTE.md` (sections S, F, C, SP, BT, SI, DI, RP, CS) ; les seuils et listes sont des choix par défaut à valider (section 12).

| Réf. | Règle | Source |
|---|---|---|
| RM-151 | Proposition de valeur : chaque enregistrement est une nouvelle version. Une partie (segment, problème, bénéfice) n'est « démontrée » que par une hypothèse validée de l'atelier de la bonne nature ; sinon elle est « non démontrée » et la proposition reste « Hypothèse ». | ECR-0057 |
| RM-152 | Modèle économique : marge unitaire = prix − coût variable ; seuil en unités = charges fixes ÷ marge unitaire, « inaccessible » si le prix ne couvre pas le coût variable ; résultat prévisionnel et trésorerie cumulée sur l'horizon, mois du point mort. Sans unité de revenu, pas de prévision. | ECR-0058, ECR-0209 |
| RM-153 | Registre des associés : jamais plus de parts émises qu'autorisées (vérifié sous verrou) ; une émission s'annule avec un motif ; tout changement est au journal. Dilution simulée : valorisation après = avant + apport ; part des nouveaux = apport ÷ valorisation après ; les options pour l'équipe sont créées avant le tour. Une simulation n'émet rien. | ECR-0069, ECR-0068, ECR-0218 |
| RM-154 | Contrat récurrent : chaque période échue devient une facture brouillon, jamais deux fois la même période ; au plus 24 périodes rattrapées par passage ; un 31 devient le dernier jour des mois plus courts. Revenu mensuel récurrent = prix de la période ÷ nombre de mois, « non calculable » sans contrat actif. | ECR-0253 |
| RM-155 | Caisse : une seule journée ouverte à la fois, une caisse par date. Écart = compté − (ouverture + entrées − sorties), à expliquer s'il n'est pas nul. Caisse fermée : seulement une contrepassation motivée, une fois par opération. Écart au-delà de la tolérance : notification. | ECR-0073 |
| RM-156 | Réapprovisionnement : disponible = stock − réservé + en commande ; seuil de commande = consommation par jour × délai + stock de sécurité ; coût rendu = prix + transport + autres frais. Une donnée manquante rend le calcul « non calculable », jamais 0. | ECR-0086, ECR-0121 |
| RM-157 | BFR = stock + créances clients − dettes fournisseurs + autres postes saisis ; délais clients, stock et fournisseurs sur 90 jours ; cycle de conversion = délai clients + rotation du stock − délai fournisseurs. Prévision de trésorerie : seul le reste non facturé des commandes compte, jamais deux fois ; part assurée (factures) distincte de la part estimée. | ECR-0084, ECR-0122, ECR-0124, ECR-0095 |
| RM-158 | Coffre : chaque dépôt est une version datée avec son empreinte SHA-256 ; PDF et images seulement ; une pièce confidentielle est invisible des autres rôles ; révoquer la retire de la liste sans l'effacer. Import : « Tester » n'écrit rien ; ce qui existe n'est jamais créé deux fois ; les écritures passent en tout ou rien (équilibrées, hors mois clôturés). | ECR-0006, ECR-0004, ECR-0330 |
| RM-159 | Rapports : seuls les indicateurs prévus sont acceptés ; chaque génération est un instantané figé et versionné ; lien de partage nominatif, 30 jours au plus, annulable, ouvertures auditées. Dossier investisseurs : consentement requis, lien affiché une fois (seule son empreinte est gardée), 90 jours au plus. | ECR-0149 à ECR-0151, ECR-0070 |
| RM-160 | Encours client = reste dû de ses factures de vente émises (règlements et avoirs déduits), jamais saisi. Une vente à crédit qui ferait dépasser le plafond est refusée sauf approbation du titulaire ou du gestionnaire financier, au journal ; une vente comptant et une facture automatique ne sont jamais bloquées. Une source désactivée refuse tout import de son type. | ECR-0075, ECR-0193 |
| RM-161 | Risques et incidents de projet : niveau = probabilité × impact (1 à 5 chacun), bandes de l'échelle du registre commercial ; un incident est un risque survenu, daté, de probabilité 5. Un risque élevé ou critique sans mitigation est signalé. Une escalade demande un arbitrage, rendu par le titulaire ou le gestionnaire financier et gardé daté ; une seule escalade en attente à la fois. Un risque se clôt avec un motif, jamais avec une action ouverte ni un arbitrage attendu ; clos, il ne change plus. | ECR-0182 |
| RM-162 | Passage à une structure supérieure : aucun montant fiscal sans règle confirmée par l'administration (DEC-001) — IFU estimé = chiffre d'affaires × taux PARM-002, plafond PARM-003 ; le régime réel et les charges sociales ne sont jamais calculés. Un chiffre d'affaires inconnu reste inconnu (jamais zéro). Les coûts administratifs sont ceux saisis par la personne. La comparaison ne recommande rien. Une simulation n'enregistre rien. | ECR-0051 |
| RM-163 | Places achetées par une institution : prix par place fixé par l'administration et copié sur la facture ; droits en vigueur seulement une fois la facture payée, de la date de début pour la durée de l'offre ; les places attribuées à une cohorte ne dépassent pas celles de l'achat ; un bénéficiaire prend une place en acceptant, jamais au-delà des places en vigueur de sa cohorte. Acheter ne donne accès à aucune donnée individuelle. | ECR-0143 |

## 11 septies. Gestion de projet V2 — règles reçues le 2026-12-22 (à appliquer au développement)
- Mode : essentiel, structuré, avancé ; le mode masque ou réactive des fonctions, il ne supprime ni donnée ni obligation, et ne prime jamais sur les droits ni l'éligibilité.
- Avant démarrage réel : prévisions seulement, sans vente, écriture ni déclaration fictive. Une information inconnue est admise au brouillon et bloque seulement l'action qui l'exige.
- États du projet : brouillon → cadré → en validation → approuvé → en cours → en recette → clôturé ; latéraux : suspendu, bloqué, abandonné. Jalons J0 à J6, fusionnables pour un projet court ; un contrôle impératif ne se contourne jamais ; un refus revient au jalon concerné.
- Une obligation est unique par dossier + règle + période ou opération + fait générateur ; plusieurs projets la référencent ; son échéance officielle est indépendante du planning interne. Règle inconnue : « à vérifier », jamais d'échéance inventée.
- Score SWOT = impact × urgence (1 à 5, sur 25) ; risque = probabilité × impact (1 à 5), seuil de revue initial 15/25, configurable ; un contrôle impératif prime sur le score.
- SMART : mesure absente = non mesurable, jamais 0 ; cible ≥, ≤, = ou intervalle ; la cible validée à J3 reste intacte.
- Avancement = poids des tâches acceptées ÷ poids du périmètre approuvé ; non calculable si le dénominateur est nul. Runway = trésorerie disponible ÷ burn net mensuel positif.
- Coût final estimé = réalisé + engagé restant non réalisé + reste à faire non engagé ; écart = coût final − budget de référence. Une facture constatée non payée n'est pas un second engagement. Marge variable = CA − coûts variables ; seuil de rentabilité = charges fixes ÷ taux de marge variable.
- Auto-entrepreneur : CA de pilotage = encaissé net (encaissements − remboursements effectifs) ; base fiscale validée distincte ; dépenses TTC, TVA non récupérable ; apports et retraits hors CA ; titulaire seul, aucun rôle cabinet ni comptable.
- Allocations analytiques : somme ≤ montant de la source ; aucun mouvement, paiement ou obligation généré deux fois ; toute mutation porte une clé d'idempotence avec empreinte du contenu.
- Une version approuvée (baseline, Canvas, objectif) ne se modifie pas : on crée une nouvelle version après décision habilitée, l'ancienne et les dates réelles restent.

## 12. Points ouverts (à valider par le client)

- **Deux budgets sur des comptes différents avec une enveloppe de la même catégorie** : une dépense de cette catégorie compte dans les deux (limite connue depuis R16-05).
- **ACC-12** du cahier consolidé disait « Réserve de sécurité : objectif de fonds d'urgence ». Le client a demandé le 2026-12-03 de les distinguer (RM-80 / RM-81) : la carte de l'Accueil suit désormais la réserve de sécurité.
- **Barème de santé à 6 dimensions** du référentiel maître (« Solde libre / revenu », « Dépenses essentielles », « Épargne et objectifs », « Stabilité des revenus ») : non retenu. Le cahier consolidé (onglet 21) et la réponse du 2026-10-28 fixent les 7 dimensions ci-dessus.


- **Production (lot P), choix par défaut à confirmer** : (1) les calendriers d'atelier 1×8, 2×8, 3×8, continu — le référentiel demande une « liste versionnée » sans la donner ; (2) les causes de rebut matière, machine, méthode, main-d'œuvre, milieu, autre (les 5M) — même cas ; (3) un manque de matière avertit sans bloquer la création de l'ordre (« avertissement/blocage selon politique », politique non donnée) ; (4) écrire en production : titulaire, gestionnaire, comptable interne, magasinier et collaborateur — aucun rôle « production » dans 22_AUTORISATIONS ; les coûts restent réservés à ceux qui lisent les chiffres, comme pour le stock ; (5) le coût d'un lot produit est le coût des matières seulement ; (6) natures d'arrêt panne, maintenance préventive, maintenance corrective, réglage, autre — préventive et réglage comptés comme planifiés ; (7) 22 jours ouvrés par mois pour la proposition d'heures disponibles ; (8) natures de projet machine, énergie, capacité, qualité, autre et statuts à l'étude, engagé, réalisé, abandonné ; (9) marge au coût réel des lots par défaut, le coût standard au choix ; (10) la trésorerie nette du pilotage consolidé n'est pas calculée faute de bilan ; (11) seuls ceux qui lisent les chiffres saisissent les coûts de maintenance, de non-qualité, l'énergie et les investissements ; le magasinier voit les heures et quantités.

- **Achats (lot Q), choix par défaut à confirmer** : (1) conditions de paiement comptant, à la commande, 30, 45, 60, 90 jours ; (2) qui commande : titulaire, gestionnaire, comptable interne, collaborateur ; qui approuve : titulaire et gestionnaire ; qui réceptionne : les mêmes et le magasinier, qui ne voit aucun prix ; (3) une réception au-delà de la quantité commandée est refusée ; (4) score fournisseur à poids égaux conformité / ponctualité, aucune tolérance de retard ; (5) une commande reçue en partie ne s'annule pas, elle se solde ; (6) le délai réel se compte depuis la date de la commande ; (7) une commande est dans la devise de l'organisation.

- **Dépôts, commandes clients, analytique (lot Q, 2e partie), choix par défaut à confirmer** : (1) un dépôt principal implicite pour le stock existant ; (2) un surplus d'inventaire entre au coût moyen pondéré, un manquant est une perte ; (3) couverture calculée sur les sorties des 90 derniers jours ; (4) qui gère dépôts, transferts et inventaires : titulaire, gestionnaire, comptable interne, magasinier ; qui crée les commandes clients : titulaire, gestionnaire, comptable interne, collaborateur ; qui livre : les mêmes et le magasinier ; (5) natures de centres : centre, projet, produit, client ; analytique lue par les rôles financiers, tenue par le titulaire, le gestionnaire et le comptable interne ; (6) le résultat de gestion ne porte que sur les factures du mois (ni paie ni amortissements) ; (7) une commande livrée en partie ne s'annule plus.

- **Écrans du 2026-12-07, choix par défaut à confirmer** (détail : `SUIVI_RECETTE.md`) : startups S-02 ; facturation récurrente F-02 ; caisse C-02 (tolérance 1 000 DA) ; réapprovisionnement SP-03 (30 jours au-delà du seuil, dépendance au-delà de 50 %) ; BFR BT-03 (90 jours, ventes stables ±10 %, écart de valorisation 10 %) ; investisseurs SI-04 (lien 30 jours, 90 au plus) ; coffre et imports DI-03 (rappel 30 jours, 5 000 lignes / 5 Mo) ; rapports RP-04 (6 rapports, tranches 1-30 / 31-60 / 61-90 / +90 jours) ; clients et sources CS-03 (alerte à 80 % du plafond, relance après 15 jours, source ancienne après 30 jours).

- **Risques et incidents (ECR-0182), choix par défaut à confirmer** : catégories (délai, coût, qualité, ressources, fournisseur, client, réglementaire, financement, sécurité, autre) ; échelle et bandes reprises du registre des risques du commerce international ; un incident a une probabilité de 5 ; « élevé sans mitigation » signalé à partir du niveau 10 (bandes élevé et critique) ; clôture refusée tant qu'une action est ouverte ou qu'un arbitrage est attendu ; lu par tous les membres ; tenu par titulaire, gestionnaire financier, comptable interne, collaborateur et chef de projet ; arbitré par le titulaire et le gestionnaire financier, prévenus à chaque escalade.

- **Passage à une structure supérieure (ECR-0051), choix par défaut à confirmer** : liste des statuts, version 2026-12 (auto-entrepreneur, personne physique à l'IFU, personne physique au réel, EURL, SARL, SNC, SPAS, SPA) et ce vers quoi chacun peut évoluer (un statut de rang supérieur ; entre sociétés, une autre forme) ; statut proposé par défaut : auto-entrepreneur (Auto-entrepreneurs), personne physique au réel (Micro-importation) ; repère « proche du plafond » à 80 % ; notification au titulaire et aux gestionnaires financiers, une fois par an ; chiffre d'affaires prérempli = factures de vente émises de l'année, hors taxe, avoirs déduits ; responsabilité indiquée par forme (personnelle, limitée aux apports, indéfinie et solidaire pour la SNC), marquée indicative ; démarches et documents de chaque feuille (personne physique au réel : 5 démarches, 4 documents ; société : 10 démarches, 9 documents ; depuis l'auto-entrepreneur, la mise à jour de son registre en premier), indicatifs, à vérifier auprès d'un professionnel ; lu par les lecteurs des finances ; tenu par titulaire, gestionnaire financier, comptable interne.

- **Offres et places des institutions (ECR-0143), choix par défaut à confirmer** : les offres institutionnelles et leurs prix (par place, pour une durée en mois) sont saisis par l'administration, aucun n'est proposé par défaut ; la facture est émise à la commande (numéro INS-année-0001), les droits s'ouvrent quand l'administration enregistre le paiement, de la date de début pour la durée de l'offre ; une facture non payée s'annule avec un motif ; une extension est un nouvel achat de la même offre, à partir de la date choisie ; les places s'attribuent par cohorte, une par bénéficiaire qui accepte ; une cohorte sans place attribuée garde les licences de l'espace ; on ne descend pas sous le nombre de places occupées ; membres de l'espace de l'institution prévenus quand une cohorte est complète ; tout membre de l'espace peut acheter et attribuer.

## 13. Invariants vérifiés automatiquement (`finCoherence.test.js`)

| ID | Ce qui doit toujours être vrai |
|---|---|
| I1 | Revenus, dépenses, flux d'un mois : Accueil = « Mon argent » = rapport de la Synthèse = courbe = Aujourd'hui = calendrier (réel du mois). |
| I2 | La même chose pour un compte choisi, et égale à la page du compte et à la courbe du compte. |
| I3 | Rapport : début + flux + épargne + virements hors du solde + reçu pour le mois suivant = fin. |
| I4 | Solde total = somme des comptes du total ; soldes du rapport = « Mes comptes ». |
| I5 | Santé financière : équilibre = flux / revenus de l'Accueil ; réserve = page Réserve = carte de l'Accueil. |
| I6 | Budget : ressources = revenus + solde de début (s'il est repris) ; même reste à affecter pour les budgets d'un même compte. |
| I7 | Pas de « non calculé » sur un écran quand un autre donne le chiffre (vérifié dans I1 et I2). |
| I1b | Les mêmes égalités pour les autres périodes de l'Accueil (Semaine, 90 jours, Année), au total et par compte. |
| I8 | Un objectif affiche la même progression à l'Accueil, sur Aujourd'hui et sur la page Objectifs (capital du compte rattaché). |
| I9 | Le patrimoine reprend chaque compte du total à son solde de « Mes comptes », une ligne par compte ; les parts font 100 % ; la concentration maximale est la plus grande ligne, nommée (R34). |

Profils types :

| Profil | Situation |
|---|---|
| P1 | Le client : salaire du 27, épargne, deux budgets |
| P2 | Compte neuf sans revenu |
| P3 | Salaire du 5, trois mois d'historique |
| P4 | Compte hors du total, virements, espèces |
| P5 | Épargne saisie comme dépense « objectif », dette |
| P6 | Compte courant hors du total (la capture du client) |
| P7 | Salaire reçu en retard, mouvement prévu, carte de crédit |
| P8 | Budgets sur le solde total, budget sans solde de début |

**Toute nouvelle règle** s'ajoute ici avec sa source, et, si elle touche un chiffre affiché sur plusieurs écrans, à un invariant de ce test.

**Deuxième série** (`finCoherenceWorkflows.*.test.js`, une série par fichier) : 12 parcours où l'on corrige, supprime, déplace, reporte, archive, rembourse ou paie un prévu, et les bords de mois ; l'audit complet est relancé après **chaque** action. **Parcours navigateur** (`e2e/fin-month-journey.test.js`) : 18 écrans en français (ordinateur et téléphone), en arabe sur téléphone et en anglais sur ordinateur.

**Troisième série** : la gestion commune (`finCoherenceShared.test.js` — G1 somme des soldes nulle, G2 parts = montant au centime, G3 composition de chaque solde, G4 tous les membres voient la même chose, G5 tableau de bord de l'espace, G6 le plan de remboursement solde tout, G7 avance personnelle du payeur) et l'espace professionnel (`finCoherenceBusiness.test.js` — B1 restant de chaque facture, B2 créances / dettes / à rembourser, B3 encaissements et trésorerie, B4 chiffre d'affaires, B5 stock et sa valeur). Le parcours navigateur relève en arabe tout mot resté en lettres latines.
