# Audit de couverture par public — référentiel `public_cible/` (2026-12-06)

Source : les 9 classeurs du client (onglet 33_CARTOGRAPHIE, 363 écrans distincts). Méthode : écran cité dans le code (`ECR-xxxx`, 73), ou fonction retrouvée dans les écrans de l’application (92), ou rapprochement manuel avec les modèles et services existants (198). **Première passe** : les écrans « Partiel » et « Manquant » sont sûrs ; un écran « Couvert » par rapprochement reste à confirmer à l’écran lors de la recette.

## Synthèse par public

À jour au 2026-12-07 (après le contre-audit) : tous les écrans partiels sont complétés, ECR-0182, ECR-0051 et ECR-0143 sont faits (2026-12-07) ; plus aucun écran manquant.

| Public | Écrans | Couverts | Partiels | Manquants |
|---|---|---|---|---|
| Auto-entrepreneurs | 151 | 151 | 0 | 0 |
| Micro-importation | 171 | 171 | 0 | 0 |
| Professions libérales | 148 | 148 | 0 | 0 |
| Startups | 186 | 186 | 0 | 0 |
| Micro-entreprises | 172 | 172 | 0 | 0 |
| PME | 189 | 189 | 0 | 0 |
| PMI | 189 | 189 | 0 | 0 |
| Commerce international | 154 | 154 | 0 | 0 |
| Diaspora | 118 | 118 | 0 | 0 |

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

Lot S (2026-12-07), onglets « Validation » et « Financement » des Startups (registre aussi pour la Diaspora) :

- ECR-0057 — Proposition de valeur
- ECR-0058 — Modèle économique
- ECR-0209 — Modèle économique et prix
- ECR-0069 — Registre des associés

ECR-0253 (2026-12-07), onglet « Ventes » : facturation récurrente et abonnements.

ECR-0073 (2026-12-07), accueil de l’espace Micro-entreprise : tenir la caisse.

Partiels complétés (2026-12-07) : ECR-0257 (variantes), ECR-0086 et ECR-0121 (vue « Réapprovisionnement » des achats).

Écrans partiels « BFR et trésorerie » (2026-12-07), rubrique Pilotage :

- ECR-0084 — BFR simplifié (Micro-entreprises) : mesuré sur les lots et factures, relevés historisés, comparaison, simulation, prévision
- ECR-0122 — BFR et cycle industriel (PMI) : matières, encours, finis, délais clients / stock / fournisseurs, cycle de conversion
- ECR-0124 — Prévision cash industrielle (PMI) : commandes d'achat et de vente non facturées, retard de production, sorties reportables, export
- ECR-0095 — Prévision glissante 13 semaines (PME, Commerce international) : le plan existant était déjà hebdomadaire et glissant ; ajout de la part assurée / estimée et des paiements projetés

Écrans partiels « Startups — capital et investisseurs » (2026-12-07), onglet « Financement » :

- ECR-0068 / ECR-0218 — Valorisation et dilution : scénarios de tour sur le registre des associés (valorisation avant / après, options pour l'équipe, plafond de dilution, comparaison, export)
- ECR-0220 — Salle documentaire investisseur : pièces par rubrique, versions datées avec empreinte, contrôle, complétude
- ECR-0070 — Dossier investisseurs : synthèse datée (marché, traction, trésorerie, autonomie, montant recherché, preuves, annexes), lien nominatif qui expire et se révoque, consultations suivies

Écrans partiels du contre-audit (2026-12-07) :

- ECR-0075 — Clients et carnets de dettes : plafond de crédit et catégorie par client, vente à crédit au-delà du plafond soumise à approbation (journalisée), encours, retard, concentration, clients à relancer, fiche client (factures ouvertes, paiements, journal des rappels), rappel client et notification de la prochaine action, export
- ECR-0193 — Sources de données et synchronisation : saisie, imports par type et relevés bancaires (dernière mise à jour, statut, incidents, source ancienne), désactiver / réactiver une source, accès extérieurs avec retrait ; aucune connexion automatique annoncée

Écrans partiels « Rapports » (2026-12-07), rubrique « Rapports » (groupe Piloter) de tous les publics :

- ECR-0149 — Choisir un rapport de gestion : catalogue de 6 rapports (activité, ventes par client, achats par famille, créances et dettes par ancienneté, encaissements et décaissements), période, périmètre, aperçu sans enregistrement
- ECR-0150 — Sélectionner indicateurs et présentation : créateur limité aux indicateurs, calculs, regroupements et filtres prévus ; contrôle ; modèles sauvegardés et versionnés
- ECR-0151 — Suivre les rapports produits et partagés : instantanés numérotés et versionnés, export CSV, lien de partage nominatif (30 jours au plus) annulable, audit des générations, téléchargements et ouvertures

Écrans partiels « Documents et imports » (2026-12-07), rubrique « Documents et imports » de tous les publics :

- ECR-0006 — Coffre des documents : pièces typées, datées, versionnées avec empreinte, confidentialité, fin de validité et rappel, rattachement à un tiers ; justificatifs de factures et salle documentaire regroupés ; prévisualiser, exporter l'index, révoquer
- ECR-0038 — Carte et documents administratifs : couvert par le coffre (type, date de délivrance, fin de validité, rappel)
- ECR-0004 / ECR-0313 — Import CSV et Excel : tiers, articles, factures ; correspondance des colonnes proposée, test ligne par ligne sans écriture, validation, modèles CSV
- ECR-0330 — Import comptable et correspondance : écritures par le même assistant (journaux, comptes, équilibre, mois clôturés, correspondance des comptes)
- ECR-0347 — Imports et synchronisations : état par type de données (dernier import, ancienneté, statut, écarts), historique ; pas de connecteur automatique vers un autre logiciel

ECR-0182 (2026-12-07), rubrique « Risques et incidents » de tous les publics : risques et incidents de projet, matrice 5 × 5, mitigation, propriétaire, actions assignées, escalade et arbitrage, clôture motivée.

ECR-0051 (2026-12-07), rubrique « Évolution du statut » des Auto-entrepreneurs et de la Micro-importation : situation, plafond de l'IFU, parcours comparés sans recommandation, feuille de transition (démarches, documents, coûts saisis), simulation.

ECR-0143 (2026-12-07), espace des institutions et administration des partenaires : offres tarifées par l'administration, achat de places (facture), attribution aux cohortes, droits en vigueur au paiement, quota et extension.

## Manquants, regroupés par module

Les 6 manquants de la 1re liste et tous les partiels sont faits ; ECR-0038 est couvert par le coffre des documents. Aucun : les trois écrans du contre-audit (ECR-0182, ECR-0051, ECR-0143) sont faits le 2026-12-07.


## Partiels

Aucun : tous complétés le 2026-12-07 (voir « Faits depuis l’audit »).

## Vérification du 2026-12-07 (contre-audit)

Les 363 écrans des 9 classeurs relus contre le code : 108 sont cités par leur code `ECR-` dans l’application, 48 sont listés ci-dessus (partiels, manquants), 207 étaient « couverts par rapprochement » et ont été recherchés par leurs mots-clés puis, pour les 39 sans correspondance évidente, par la fonction elle-même (modèles, services, écrans).

**Manquants en plus de ceux ci-dessus** (la fonction n’existe pas dans l’application) :

- ECR-0051 — Passage à une structure supérieure : seuils, scénarios, démarches et coûts pour passer d’auto-entrepreneur à société (Auto-entrepreneurs, Micro-importation)
- ECR-0143 — Gérer les offres et places attribuées : achat de places par une institution, attribution, factures (public « Institution »)
- ECR-0182 — Risques, incidents et arbitrages projet : les projets ont jalons, dépenses et partages, pas de registre des risques (probabilité, impact, mitigation, propriétaire)

**Partiels en plus** : ECR-0075 et ECR-0193 faits le 2026-12-07 (voir ci-dessus).


**Confirmés couverts** parmi les douteux : ECR-0219 feuille de route produit (projets à jalons pondérés, preuve et validation), ECR-0125 simulation nouvel équipement (projets d’investissement : budget, gain annuel, horizon), ECR-0216 économie unitaire (coût d’acquisition et valeur client), ECR-0217 autonomie de trésorerie, ECR-0254 relances, ECR-0255 avoirs, ECR-0341 newsletter, ECR-0345 veille.

Limite : les 87 écrans au rapprochement « faible » ont été jugés sur leurs mots-clés, pas ouverts un par un ; ils restent à confirmer à l’écran pendant la recette.

## Points à signaler au client

- Les 9 classeurs reprennent le référentiel unique déjà appliqué : aucun écran, champ, bouton, formule ou simulateur nouveau, aucun texte modifié. Nouveauté : l’onglet 33_CARTOGRAPHIE.
- 12_INDICATEURS : de nombreux indicateurs portent « Définition calculatoire non détaillée : à spécifier avant activation » (Startups 83/83, Micro-entreprises 61/61, PME 62/100…). Les formules de l’ancien référentiel restent appliquées tant que les nouvelles ne sont pas précisées.
- 18 écrans de l’ancien référentiel ne figurent dans aucun des 9 dossiers (portail financeur, institution/RH, imports comptables, newsletter, maintenance PMI) : rien n’est retiré de l’application.

## Gestion de projet V2 (2026-12-22)
Spécification reçue : 264 exigences, 321 tests. Classement par exigence dans `test.txt` (annexe GPV2) : 14 faites, 229 en partie, 361 lignes à faire (toutes familles confondues : exigences, calculs, données, hypothèses). Ce classement est une inspection rapide, à confirmer exigence par exigence au développement.
