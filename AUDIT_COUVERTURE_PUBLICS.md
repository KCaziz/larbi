# Audit de couverture par public — référentiel `public_cible/` (2026-12-06)

Source : les 9 classeurs du client (onglet 33_CARTOGRAPHIE, 363 écrans distincts). Méthode : écran cité dans le code (`ECR-xxxx`, 73), ou fonction retrouvée dans les écrans de l’application (92), ou rapprochement manuel avec les modèles et services existants (198). **Première passe** : les écrans « Partiel » et « Manquant » sont sûrs ; un écran « Couvert » par rapprochement reste à confirmer à l’écran lors de la recette.

## Synthèse par public

| Public | Écrans | Couverts | Partiels | Manquants |
|---|---|---|---|---|
| Auto-entrepreneurs | 151 | 146 | 4 | 1 |
| Micro-importation | 171 | 162 | 8 | 1 |
| Professions libérales | 148 | 143 | 4 | 1 |
| Startups | 186 | 173 | 8 | 5 |
| Micro-entreprises | 172 | 164 | 7 | 1 |
| PME | 189 | 182 | 6 | 1 |
| PMI | 189 | 181 | 8 | 0 |
| Commerce international | 154 | 144 | 9 | 1 |
| Diaspora | 118 | 111 | 6 | 1 |

## Faits depuis l’audit

Lot P (2026-12-06), onglet « Production » de l’espace PMI :

- ECR-0110 — Référentiel sites et ateliers
- ECR-0111 — Nomenclatures et gammes
- ECR-0235 — Nomenclatures et matières
- ECR-0112 — Ordres de fabrication
- ECR-0234 — Ordres de fabrication
- ECR-0113 — Consommations matières
- ECR-0115 — Qualité et rebuts
- ECR-0239 — Qualité, rebut et rendement

Lot P, 2e partie (2026-12-06), vue « Pilotage du mois » de l’onglet Production :

- ECR-0114 — Capacité et charge
- ECR-0236 — Capacité et occupation machines
- ECR-0116 — Coûts de non-qualité
- ECR-0118 — Écarts matières et production
- ECR-0119 — Marge industrielle par référence
- ECR-0126 — Énergie et efficacité
- ECR-0240 — Maintenance et investissement machine
- ECR-0241 — Pilotage industriel consolidé

Lot Q (2026-12-06), onglet « Achats » de la Micro-entreprise, de la PME et de la PMI :

- ECR-0258 — Fournisseurs et évaluations
- ECR-0259 — Demande et commande d’achat
- ECR-0260 — Réception, retour et contrôle

Lot Q, 2e partie (2026-12-06), onglets « Achats et commandes » et « Analytique » :

- ECR-0261 — Stock et mouvements multi-dépôts
- ECR-0262 — Ventes et commandes clients
- ECR-0263 — Coûts et centres analytiques
- ECR-0230 — Coûts et centres de rentabilité

## Manquants, regroupés par module

### Startups — modèle et capital

- ECR-0057 — Proposition de valeur (Startups)
- ECR-0058 — Modèle économique (Startups)
- ECR-0209 — Modèle économique et prix (Startups)
- ECR-0069 — Registre des associés (Startups, Diaspora)

### Facturation

- ECR-0253 — Facturation récurrente et abonnements (Auto-entrepreneurs, Micro-importation, Professions libérales, Startups, PME, Commerce international)

### Micro-entreprises — caisse

- ECR-0073 — Tenir la caisse (Micro-entreprises)

## Partiels

- ECR-0257 — Catalogue articles, variantes et lots : articles et lots existent, pas de variantes (Micro-entreprises, PME, PMI)
- ECR-0121 — Approvisionnement industriel : stock présent, pas de plan d’approvisionnement (PMI)
- ECR-0086 — Plan de réapprovisionnement : stock présent, pas de plan de réapprovisionnement (Micro-entreprises)
- ECR-0122 — BFR et cycle industriel : BFR en simulateur seulement (PMI)
- ECR-0084 — BFR simplifié : BFR en simulateur seulement (Micro-entreprises)
- ECR-0124 — Prévision cash industrielle : plan de trésorerie général, pas industriel (PMI)
- ECR-0095 — Prévision glissante 13 semaines : plan de trésorerie mensuel, pas glissant 13 semaines (PME, Commerce international)
- ECR-0068 — Valorisation et dilution : dilution en simulateur, pas d’écran dédié (Startups, Diaspora)
- ECR-0218 — Capital et dilution pédagogique : dilution en simulateur, pas d’écran dédié (Startups)
- ECR-0070 — Dossier investisseurs : passeport et partage existent, pas de dossier investisseurs dédié (Startups, Diaspora)
- ECR-0220 — Salle documentaire investisseur : passeport et partage existent, pas de salle documentaire (Startups)
- ECR-0006 — Coffre des documents : pièces jointes par objet, pas de coffre central (Auto-entrepreneurs, Micro-importation, Professions libérales, Startups, Micro-entreprises, PME, PMI, Commerce international, Diaspora)
- ECR-0004 — Import CSV et Excel : import de relevé bancaire seulement (Micro-importation, Commerce international)
- ECR-0313 — Import CSV/Excel : import de relevé bancaire seulement (Micro-importation, Commerce international)
- ECR-0330 — Import comptable et correspondance : import de relevé bancaire seulement (Micro-importation, Commerce international)
- ECR-0347 — Imports et synchronisations : import de relevé bancaire seulement (Micro-importation, Commerce international)
- ECR-0149 — Choisir un rapport de gestion : exports existants, pas de choix de rapport (Auto-entrepreneurs, Micro-importation, Professions libérales, Startups, Micro-entreprises, PME, PMI, Commerce international, Diaspora)
- ECR-0150 — Sélectionner indicateurs et présentation : exports existants, pas de sélection d’indicateurs (Auto-entrepreneurs, Micro-importation, Professions libérales, Startups, Micro-entreprises, PME, PMI, Commerce international, Diaspora)
- ECR-0151 — Suivre les rapports produits et partagés : pas de suivi des rapports produits (Auto-entrepreneurs, Micro-importation, Professions libérales, Startups, Micro-entreprises, PME, PMI, Commerce international, Diaspora)

## Points à signaler au client

- Les 9 classeurs reprennent le référentiel unique déjà appliqué : aucun écran, champ, bouton, formule ou simulateur nouveau, aucun texte modifié. Nouveauté : l’onglet 33_CARTOGRAPHIE.
- 12_INDICATEURS : de nombreux indicateurs portent « Définition calculatoire non détaillée : à spécifier avant activation » (Startups 83/83, Micro-entreprises 61/61, PME 62/100…). Les formules de l’ancien référentiel restent appliquées tant que les nouvelles ne sont pas précisées.
- 18 écrans de l’ancien référentiel ne figurent dans aucun des 9 dossiers (portail financeur, institution/RH, imports comptables, newsletter, maintenance PMI) : rien n’est retiré de l’application.
