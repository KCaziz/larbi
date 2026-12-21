# FINCLUDIA — Suivi des tâches (version courte)

Version courte du 2026-12-08 : une fiche de quelques lignes par tâche. Le détail complet d'avant le 2026-12-08 est dans `archives/TASKS_complet_2026-12-08.md`.

Ce fichier liste les tâches, leurs statuts, dépendances et périmètres. Les détails de mise en œuvre (fichiers livrés, décisions techniques, tests effectués) sont dans [NOTES_TECHNIQUES.md](NOTES_TECHNIQUES.md), avec un lien à la fin de chaque tâche concernée.

## 0. Rôle de ce fichier

Ce fichier est la source de vérité du projet.

Claude Code doit :
1. Lire ce fichier avant toute intervention.
2. Identifier les tâches réalisables selon leurs dépendances.
3. Travailler dans l'ordre des phases défini ci-dessous.
4. Ne pas commencer une tâche dont les dépendances ne sont pas terminées.
5. Après chaque tâche terminée, mettre à jour son statut dans ce fichier.
6. Ajouter une note courte lorsqu'une décision technique importante est prise.
7. Vérifier le résultat avant de passer à la tâche suivante.
8. Ne pas élargir le périmètre sans signaler clairement l'impact sur le délai de 2 mois.
9. **Git : ne jamais commiter, pousser ni gérer le dépôt** (add, commit, push, branches, PR…). L'utilisateur s'en charge lui-même (précision du 2026-09-19). Ne pas non plus proposer de commits ni s'en soucier dans les comptes rendus.
10. **Reprise de session** (règle du 2026-10-28, après une session interrompue qui avait laissé le client Prisma non régénéré, 8 migrations non appliquées et des statuts incohérents) : commencer chaque session par `npm run reprise` dans `server/`. Le script régénère le client Prisma, applique les migrations en attente sur la base de développement (`migrate deploy`, jamais de réinitialisation), puis liste les tâches en cours, les restes orphelins et les tâches réalisables. `npm run reprise -- --verifier` fait le même constat sans rien changer.
11. **Clore une tâche au fil de l'eau** : statut, note « Réalisé », section 7 et `npm run deliverables` sont mis à jour **dès** qu'une tâche est terminée, pas en fin de session : une session peut s'arrêter à tout moment. Une tâche terminée peut laisser un reste (`- **Reste** :` ou `- **Restent** :`), mais chaque reste nomme la tâche encore ouverte qui le reprend ; le test de cohérence le vérifie.

Statuts :
- `❌ todo` : non commencée
- `🚧 in-progress` : en cours
- `✅ done` : terminée et vérifiée
- `⛔ blocked` : bloquée par un problème ou une décision externe

Priorités :
- `🔴 high` : indispensable pour respecter le MVP / délai
- `🟡 medium` : importante mais peut être simplifiée
- `🟢 low` : confort / amélioration / V2

Règle de planning :
- Durée totale cible : **8 semaines**
- Les phases sont séquentielles.
- Pas de chevauchement entre phases dans le planning contractuel.
- L'objectif est un MVP réellement livrable en 8 semaines, pas une plateforme exhaustive.

---

# 1. Résumé du projet

FINCLUDIA : plateforme d'éducation et de gestion financière (particuliers, professionnels, diaspora et commerce international), avec e-learning (Académie), blog, outils, comparateur et administration.
- Stack : React + Vite (client), Express + Prisma 7 + MariaDB (serveur), tests `node --test` (fonctionnels, sécurité, cohérence, navigateur).
- Hébergement : cPanel, « Setup Node.js App » (Passenger, `app.cjs`) ; paquet `larbi-en-ligne/larbi-app.zip` et `larbi-en-ligne/mise-a-jour-base.sql`.
- Langues : français, anglais, arabe (et tamazight partiel).


# PHASE 1 — FRONTEND PRINCIPAL + SOCLE TECHNIQUE

### P1-01 — Initialisation du projet
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : aucune
- Réalisé : Tâches

### P1-02 — Architecture frontend
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-01`
- Réalisé : Tâches

### P1-03 — Pages publiques principales
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-02`
- Réalisé : Pages à implémenter selon les maquettes / cahier des charges

### P1-04 — Pages utilisateurs
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-02`
- Réalisé : Pages

### P1-05 — Backend minimal et navigation dynamique
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-01`
- Réalisé : Tâches

### P1-06 — Authentification + rôles
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-04`, `P1-05`
- Réalisé : Tâches

### P1-07 — Intégration frontend/backend
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-03`, `P1-05`, `P1-06`
- Réalisé : Tâches

### P1-09 — Mode clair / sombre
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P1-02`
- Réalisé : Origine : omission signalée par l'utilisateur après coup (2026-09-18) — ajoutée à sa demande, pas une correction de bug. Ne modifie le design d'aucune page (remarques de design à venir de l'utilisateur, hors périmètre ici)  …

### P1-10 — Internationalisation (i18n)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-02`
- Réalisé : Origine : omission signalée par l'utilisateur après coup (2026-09-18) — le projet doit supporter plusieurs langues : français, anglais, arabe et tamazight. Ajoutée à sa demande.

### P1-11 — Refonte visuelle du frontend
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-02`, `P1-09`, `P1-10`
- Réalisé : Origine : demande explicite de l'utilisateur (2026-09-19), avant P1-07 — le rendu précédent « faisait trop IA ». Tâche ajoutée hors du plan initial : impact délai ≈ 1 jour, absorbé dans la marge de la Phase 1. Aucun changement …

### P1-12 — FINCLUDIA : système de design et navigation de l'espace connecté (lot 0)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-11`
- Réalisé partiellement (2026-10-17/18), sur retour utilisateur

### P1-13 — Charte graphique officielle (logo, palette, typographies)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-11`, `P1-12`
- Réalisé (2026-10-16)

### P1-08 — Validation de fin de phase
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-07`, `P1-09`, `P1-10`
- Réalisé : Validation effectuée le 2026-09-19 — Phase 1 validée (63 vérifications automatisées + contrôles manuels, tout au vert)


# PHASE 2 — E-LEARNING

### P2-01 — Modèle de données E-Learning
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-08`
- Réalisé : Entités à prévoir

### P2-02 — Gestion des formations côté client/admin (CMS)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-01`
- Réalisé : Décision du client (2026-09-19) : les formations sont créées par un administrateur (`role='admin'`) dans un CMS conçu pour des non-informaticiens. Ce CMS doit contenir tout ce dont une formation a besoin pour être publiée  …

### P2-03 — Interface utilisateur E-Learning
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-02`
- Réalisé : Pages

### P2-04 — Suivi de progression
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-03`
- Réalisé : Tâches

### P2-05 — Certification
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-04`
- Réalisé : Tâches

### P2-06 — Protection des contenus E-Learning
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-03`
- Réalisé : Tâches

### P2-07 — Validation de fin de phase
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-05`, `P2-06`
- Réalisé : Validation effectuée le 2026-09-19 — Phase 2 validée (parcours complet dans un vrai Chrome + suites d'API, 477 vérifications automatisées et un balayage de 216 pages, tout au vert). Le parcours de bout en bout ne prépare que le …

### P2-08 — FINCLUDIA : « Apprendre » — glossaire, mini-guides et recherche pédagogique
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P2-07`, `P3-18`
- Réalisé en deux temps. Le 2026-10-11 (migration `finculdia_p3_18_p2_08_p3_19`) : glossaire versionné (chaque remplacement d'une définition garde l'ancienne, sans limitation de fréquence — la règle du client), mini-guides …

### P2-09 — FINCLUDIA : indice de connaissances financières et passeports (Avenir, étudiant)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P2-08`
- Réalisé (2026-10-14)

### P2-10 — FINCLUDIA : défis et missions pédagogiques (lycéen)
- Statut : `✅ done`
- Priorité : `🟡 medium` — abandonnée le 2026-10-11, **reprise le 2026-10-27** (voir la note ci-dessous)
- Dépendances : `P2-09`, `P6-12`
- Réalisé le 2026-10-31 dans `P8-17`, tâche close le 2026-11-02. Les trois points sont livrés : des missions courtes jouées sur une somme fictive, dont chaque choix a ses effets (argent, épargne, points de résilience) et son …


# PHASE 3 — BLOG + CMS CONTENU + NEWSLETTER

### P3-01 — Modèle de données blog
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-07`
- Réalisé : Entités

### P3-02 — CMS simplifié
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-01`, `P2-02`
- Réalisé : Doit réutiliser la base CMS construite en P2-02 (coquille d'administration, liste de contenus, éditeur riche, envoi de médias, barre d'enregistrement, checklist et publication, routes `/api/admin/*`, assainissement HTML) : ne pas …

### P3-03 — Frontend blog
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-02`
- Réalisé : Pages

### P3-04 — Recommandation / visibilité selon profil
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P1-06`, `P3-03`
- Réalisé : Tâches

### P3-05 — Newsletter
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P3-02`
- Réalisé : Tâches

### P3-06 — Suite de tests automatisés (unitaires, fonctionnels, sécurité, cohérence globale)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-03`
- Réalisé : Demande : tests unitaires, fonctionnels et de sécurité, plus un test de cohérence globale de l'ensemble du système. Jusqu'ici les vérifications étaient des scripts jetables hors du dépôt ; elles sont désormais versionnées dans …

### P3-07 — Assistant guidé (chatbot à questions / réponses prédéfinies)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P1-10`, `P2-02`
- Réalisé : Décisions à trancher (valeur par défaut retenue si le client ne précise rien)

### P3-08 — Paiement : décisions à préciser (recherches à mener par le client)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-06`
- Réalisé : Réglé (décision du client notée le 2026-12-08) : fournisseur de paiement, e-mail et newsletter choisis et branchés (voir `P3-10`).

### P3-09 — Paiement : socle indépendant du fournisseur
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-04`
- Réalisé : Décisions par défaut retenues en attendant `P3-08` (à confirmer avec le client) : une offre est un achat unique qui accorde le niveau premium sans durée (abonnement et expiration attendent `P3-08`) ; un remboursement retire le …

### P3-10 — Paiement : branchement du fournisseur choisi
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-08`, `P3-09`
- Réalisé : Fait : fournisseur Chargily branché (`server/src/services/payments/providers/chargily.js`), clés uniquement dans le `.env` du serveur ; parcours de paiement testé (`tests/e2e/payment-journey.test.js`).

### P9-14 — Dépenses partagées : sous-catégorie et justificatif
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P9-04`
- Réalisé (2026-11-01). Migration `20261031230000_fin_shared_receipts`. Justificatif : image ou PDF d'une dépense partagée (`POST/GET/DELETE /fin/espaces/:id/depenses/:expenseId/justificatif`), dans le stockage privé de `P5-03`  …

### P3-11 — CMS pédagogique, lot A : structure d'une formation
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P2-02`, `P2-04`
- Réalisé : Décisions par défaut retenues (l'utilisateur a demandé d'avancer sans attendre les réponses ; à confirmer avec le client)

### P3-12 — CMS pédagogique, lot B : blocs de contenu et éditeur avancé
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-11`
- Réalisé : Tâches

### P3-13 — CMS pédagogique, lot C : quiz
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-12`
- Réalisé : Tâches

### P3-14 — CMS pédagogique, lot D : finitions
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P3-13`
- Réalisé : Décisions »)

### P3-15 — Types de compte dynamiques
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P1-06`
- Réalisé : Demande : en plus des catégories déjà prévues (auto-entrepreneur, PME, PMI), prévoir dès maintenant étudiant, lycéen et salarié, et permettre à l'administrateur d'ajouter de nouveaux types de compte plus tard, sans modification …

### P3-16 — Panel d'administration étendu (utilisateurs, droits, paramètres, médiathèque, certifications) et tableau de bord personnalisé
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-15`, `P2-07`
- Réalisé : Demande : un panel d'administration permettant de gérer les utilisateurs, les types de compte, les droits et accès, les médias et les certifications, avec des paramètres de plateforme éditables sans intervention technique, une …

### P3-17 — Articles multilingues (traductions)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P3-16`, `P3-04`
- Réalisé : Demande : chaque article a une langue ; l'administrateur peut le traduire s'il a le temps, sinon l'article s'affiche dans sa langue d'origine ; une petite balise indique les langues disponibles ; la langue affichée suit …

### P3-18 — FINCLUDIA : publics (personas), âge, intention et changement de parcours
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-15`
- Réalisé (2026-10-11, migration additive `finculdia_p3_18_p2_08_p3_19`)

### P3-19 — FINCLUDIA : assistant déterministe (intentions, parcours à étapes, liens profonds)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P3-07`, `P4-09`
- Réalisé (2026-10-11, migration `finculdia_p3_18_p2_08_p3_19`) : les 8 intentions de l'onglet `13_Chatbot` en liste fermée (contrainte en base), résolution par mots-clés, repli sur des catégories quand la confiance est …

### P4-01 — Architecture commune des outils
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-05`
- Réalisé : Tâches

### P4-02 — Simulateur de crédit
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-01`, `P6-22`
- Réalisé (2026-10-17)

### P4-03 — Générateur de facture
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-01`
- Réalisé : Décisions par défaut retenues (à confirmer avec le client) : aucun taux de TVA ni mention légale n'est imposé (l'utilisateur saisit le taux de chaque ligne et ses identifiants) ; numéro de facture saisi par l'utilisateur (pas de …

### P4-04 — Simulateur fiscalité
- Statut : `❌ todo`
- Priorité : `🟢 low`
- Dépendances : `P4-03`
- À faire : Décision

### P4-06 — Comparateur bancaire, lot A : données et API publique
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-01`
- Réalisé : Demande (2026-10-04) : le client a fourni deux classeurs, `Tableaux_conditions_bancaires_mise_en_forme.xlsx` (la base : 6 onglets, 13 banques algériennes) et `Conditions_bancaires_par_thematiques_et_segments.xlsx` (le découpage …

### P4-07 — Comparateur bancaire, lot B : pages publiques
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-06`
- Réalisé : Tâches

### P4-08 — Comparateur bancaire, lot C : administration des données
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-06`
- Réalisé : Tâches

### P4-09 — FINCLUDIA : moteur de calcul versionné
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-01`
- Réalisé : Socle de tous les calculs FINCLUDIA (tableaux de bord, objectifs, dettes, assistant…) : un seul endroit, côté serveur.

### P4-16 — FINCLUDIA : atelier de simulation (C18)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-09`, `P4-10`
- Réalisé : Séparé de `P4-09` en cours de route : le moteur de calcul est sans état et utilisable tel quel, tandis que l'atelier est un écran qui a besoin de simulateurs à héberger — un atelier livré avant le premier calculateur (`P4-10`) …

### P4-10 — FINCLUDIA : calculateurs, lot 1 (budget, épargne, objectifs, inflation, simulations de vie)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-09`
- Réalisé : Calculateurs de l'onglet `09_Calculateurs` sans dette ni crédit : budget mensuel (CAL-01), budget jusqu'à la fin du mois (CAL-02), enveloppe (CAL-03), épargne, valeur future et valeur réelle (inflation), provisions de dépenses …

### P4-11 — FINCLUDIA : calculateurs, lot 2 (dettes et crédit)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-09`
- Réalisé : Mensualité / tableau d'amortissement à partir des paramètres saisis par l'utilisateur ; si le taux est inconnu, seulement des scénarios sur le capital.

### P4-12 — FINCLUDIA : moteur de comparaison multicritère et comparateur d'offres d'emploi
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-09`
- Réalisé : Comparer 2 à 3 options (scénarios, offres, solutions) sur des critères homogènes : coût, durée, liquidité, risque, frais, conditions, compatibilité.

### P4-13 — Comparateur bancaire, lot D : adéquation à l'usage et « Explorer » (FINCLUDIA)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-08`, `P4-12`, `P3-18`
- Réalisé (2026-10-14)

### P4-14 — FINCLUDIA : décodeur de fiche de paie
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-09`, `P6-22`
- Réalisé (2026-10-17)

### P4-15 — FINCLUDIA : comparer un financement (conventionnel / islamique)
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P4-12`, `P4-11`, `P6-22`
- Réalisé (2026-10-17) : 4 offres islamiques et 21 conventionnelles, rendues séparément, jamais dans une même colonne triée — une marge bénéficiaire et un taux d'intérêt ne se comparent pas terme à terme, et les aligner pour les …

### P4-17 — Référentiel Algérie Poste / CCP (comparateur et pédagogie)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-06`, `P4-13`
- Réalisé (2026-10-16)

### P4-05 — Validation de fin de phase
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-02`, `P4-03`, `P4-07`, `P4-08`
- Réalisé : Validation effectuée le 2026-10-17 — Phase 4 validée. Les cinq critères sont vérifiés mécaniquement par `tests/functional/p4-05-validation.test.js` (14 tests), et non cochés à la relecture : un critère coché à la main se décoche …


# PHASE 5 — SÉCURITÉ + DISPONIBILITÉ + TESTS + LIVRAISON

### P5-01 — Audit d'authentification et autorisation
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-05`
- Réalisé le 2026-10-18, sur preuve déjà existante plutôt que sur une relecture manuelle — même principe que `P4-05` : un audit coché à l'œil se décoche à la modification suivante, celui-ci est mécanique.

### P5-02 — Sécurité API et backend
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P5-01`
- Réalisé le 2026-10-18, vérifié dans le code plutôt que décrété

### P5-03 — Sécurité des fichiers et contenus
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P5-02`
- Réalisé le 2026-10-18, vérifié dans `src/services/storage.service.js` et `src/middleware/upload.js`

### P5-04 — Disponibilité et sauvegardes
- Statut : `🚧 in-progress`
- Priorité : `🔴 high`
- Dépendances : `P5-03`
- À faire : Réalisé le 2026-10-18 — sauvegardes et vérification de restauration, codées et testées réellement

### P5-05 — Tests fonctionnels et sécurité
- Statut : `❌ todo`
- Priorité : `🔴 high`
- Dépendances : `P5-04`
- À faire : Décisions de `P3-16`) : il n'existe pas de suppression réelle (« droit à l'effacement ») d'un compte utilisateur, seulement la suspension ; à ajouter si le client le demande explicitement, avec ses propres tests. — Mise à jour 2026-12-12 : la suppression existe (Confiance → suppression, `deleteAccount`, P6-01 point 9). Corrigée ce jour : la place dans un espace partagé, les paiements et les messages du forum passent à un « Ancien membre » anonyme au lieu d'être effacés ou de bloquer la suppression (tests/security/accountDeletion.test.js).

### P5-06 — Préparation production et livraison
- Statut : `❌ todo`
- Priorité : `🔴 high`
- Dépendances : `P5-05`
- À faire : Tâches

### P5-07 — Livrables contractuels, réversibilité et matrice de recette
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P5-01`, `P5-02`
- Réalisé (2026-10-16) — les deux documents sont GÉNÉRÉS, pas rédigés


# PHASE 6 — FINCLUDIA : GESTION FINANCIÈRE PERSONNELLE

### P6-01 — FINCLUDIA : décisions de cadrage à obtenir du client
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-06`
- Réalisé : Réglé (décisions du client notées le 2026-12-08) : point 2 (périmètre de la 1re livraison), point 12 (périmètre ERP de l'annexe 1 et avenant), point 13 (date de livraison cible), point 14 (annexe 1 du contrat) ; formules de …

### P6-22 — FINCLUDIA : intégration du référentiel maître (seuils, paie, mineurs, assistant, objectifs)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P4-09`
- Réalisé (2026-10-17) — les six chantiers

### P6-02 — FINCLUDIA : modèle de données financier commun
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P3-18`
- Réalisé (2026-10-12)

### P6-03 — FINCLUDIA : onboarding financier progressif
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-02`
- Réalisé (2026-10-12)

### P6-04 — FINCLUDIA : « Mon argent » — revenus et transactions
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-02`, `P4-09`
- Réalisé (2026-10-12)

### P6-05 — FINCLUDIA : budgets et enveloppes
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-04`
- Réalisé (2026-10-13) : backend déjà posé (modèle `FinBudget` / `FinEnvelope`, services, contrôleurs, routes `/fin/budgets`), vérifié et complété dans cette session.

### P6-06 — FINCLUDIA : accueil « Aujourd'hui » et tableaux de bord par public
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-05`, `P6-08`, `P6-09`, `P6-10` (une cinquième, retirée le 2026-10-13, est justifiée sous la tâche)
- Réalisé (2026-10-13)

### P6-07 — FINCLUDIA : calendrier financier et dépenses récurrentes
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-04`
- Réalisé (2026-10-13)

### P6-08 — FINCLUDIA : objectifs financiers
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-05`, `P4-10`
- Réalisé (2026-10-13) : nouveau modèle `FinGoal`, service, contrôleur, routes `/fin/goals`, page `/objectifs`.

### P6-09 — FINCLUDIA : réserve de sécurité
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-05`
- Réalisé (2026-10-13) : pas de table dédiée — seule une cible (`users.finReserveTargetMonths`, nullable, aucune valeur par défaut) appartient en propre à cette tâche ; le reste se lit dans les données déjà existantes.

### P6-10 — FINCLUDIA : dettes et analyse de l'endettement
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-04`, `P4-11`
- Réalisé (2026-10-13) : nouveaux modèles `FinDebt` et `FinDebtPayment`, service, contrôleur, routes `/fin/debts`, page `/dettes`.

### P6-11 — FINCLUDIA : patrimoine réel
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-02`, `P6-10`
- Réalisé (2026-10-13)

### P6-12 — FINCLUDIA : portefeuille fictif et laboratoire d'investissement
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-11`, `P4-09`
- Réalisé (2026-10-13)

### P6-13 — FINCLUDIA : espaces partagés — création, membres et permissions
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-04`
- Réalisé (2026-10-13)

### P6-14 — FINCLUDIA : dépenses partagées et règlements
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-13`
- Réalisé (2026-10-14) : modèles `FinSharedExpense` / `FinSharedShare` / `FinSettlement`, service et contrôleur déjà posés par une session précédente ; cette session a écrit les routes (`finShared.routes.js`, montées sur …

### P6-15 — FINCLUDIA : colocation, couple et famille
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-14`, `P6-05`, `P6-08`
- Réalisé (2026-10-14)

### P6-16 — FINCLUDIA : préparation au financement
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P6-10`, `P6-11`
- Réalisé (2026-10-14)

### P6-17 — FINCLUDIA : personnalisation des 8 parcours
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-06`, `P6-15`, `P2-09`, `P4-10`
- Réalisé (2026-10-14)

### P6-18 — FINCLUDIA : centre de notifications et alertes
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-04`
- Réalisé (2026-10-14) : nouveau modèle `FinNotification` (+ `users.finNotificationSettings`), moteur générique, et trois déclencheurs réels câblés dans des tâches déjà construites.

### P6-19 — FINCLUDIA : centre de confiance et de données
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-02`, `P3-18`
- Réalisé (2026-10-14)

### P6-20 — FINCLUDIA : recherche globale
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-04`, `P6-08`, `P2-08`
- Réalisé (2026-10-14)

### P6-23 — FINCLUDIA : visualisations graphiques des tableaux de bord
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-04`, `P6-05`, `P6-06`, `P6-11`
- Réalisé en partie (2026-10-18) — premier chantier, la répartition du budget

### P6-24 — FINCLUDIA : comptes financiers multiples et coordination des opérations
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-04`, `P6-11`, `P8-03`, `P8-05`
- Réalisé le 2026-10-27, fermée le 2026-10-28 : `P8-03` et `P8-05` sont terminées. Chaque transaction réelle débite ou crédite exactement un compte, le solde se recalcule depuis les mouvements, et un transfert entre deux comptes …

### P6-21 — FINCLUDIA : validation de fin de phase
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-03`, `P6-06`, `P6-07`, `P6-12`, `P6-15`, `P6-16`, `P6-17`, `P6-19`, `P6-20`, `P6-22`, `P4-13`, `P4-14`, `P4-15`, `P4-16`, `P3-19`
- Réalisé le 2026-10-18 — le dernier critère réel. Les huit scénarios par public de l'onglet QA (lycéen, étudiant, jeune actif, salarié, colocataire, couple, famille, épargnant débutant) ont maintenant leur parcours navigateur …

### P5-08 — Livrables contractuels qui dépendent de la mise en production
- Statut : `❌ todo`
- Priorité : `🔴 high`
- Dépendances : `P5-06`
- À faire : Article 10 : domaine, hébergement cPanel, dépôt Git, base, messagerie, SSL, analytics et API ouverts au nom du client ou sous son contrôle direct, vérifiés compte par compte.


# PHASE 7 — PÉRIMÈTRE CONTRACTUEL NON COUVERT

### P7-01 — ERP entreprises, diaspora et commerce international
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-01`
- Réalisé : Réglé (décision du client notée le 2026-12-08) : périmètre ERP de l'annexe 1 et avenant au contrat.

### P7-02 — Espace entreprise : socle de trésorerie (tiers, ventes, achats, règlements)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-02`
- Réalisé (2026-10-16)

### P7-03 — Espace entreprise : déclinaison par segment (PME/PMI, start-up, micro-entreprise, auto-entrepreneur, micro-importateur, profession libérale)
- Statut : `❌ todo` (débloquée le 2026-11-23 : cahier des charges reçu, réalisation par `P13-05`)
- Priorité : `🔴 high`
- Dépendances : `P7-01`, `P7-02`
- À faire : Le socle livré par `P7-02` (tiers, documents de vente/achat, règlements, trésorerie) est générique : il traite une entreprise comme une entreprise, sans distinguer une PME d'un auto-entrepreneur. Le contrat et la charte nomment …

### P7-04 — Espace entreprise : états financiers réglementaires (bilan, compte de résultat, TVA, amortissements, stocks)
- Statut : `⛔ blocked`
- Priorité : `🔴 high`
- Dépendances : `P7-01`, `P7-02`
- À faire : Seul point client encore ouvert au 2026-12-08 : validation datée des valeurs fiscales et sociales (IFU, TVA, CASNOS, CNAS, seuils). Les valeurs du référentiel restent en place en attendant ; elles alimentent aussi les plafonds …

### P7-05 — Diaspora et commerce international
- Statut : `❌ todo` (débloquée le 2026-11-23 : cahier des charges reçu, réalisation par `P13-05`, lots D et E)
- Priorité : `🟡 medium`
- Dépendances : `P7-01`
- À faire : Décisions qui méritent d'être lues


# PHASE 8 — GESTION BUDGÉTAIRE CONSOLIDÉE : UN SEUL MOTEUR POUR TOUS

### P8-01 — Moteur budgétaire unique : décisions de cadrage
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-21`
- Réalisé : Décisions (2026-10-27). Les points que les deux fichiers ne tranchaient pas ont été tranchés par l'utilisateur, avec une règle de priorité générale qui vaut pour toute la Phase 8

### P8-02 — Une application dans sa propre fenêtre, distincte de la vitrine, avec la navigation finale
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P1-12`
- Réalisé le 2026-10-27.

### P8-03 — Lot 0 : comptes, transactions, transferts et anti-doublon
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-04`
- Réalisé le 2026-10-27 (le socle du lot 0).

### P8-04 — Corriger dès maintenant les calculs faux (diagnostic n°2)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-04`
- Réalisé le 2026-10-27.

### P8-05 — Mes comptes
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-02`, `P8-03`
- Réalisé le 2026-10-27. Comptes actifs ou archivés ; dettes et cartes de crédit affichées à part, jamais ajoutées au disponible ; modification (nom, inclusions, seuil d'alerte, découvert autorisé, note) et archivage / réactivation …

### P8-06 — Accueil centralisé, le même pour tous
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-04`, `P8-05`
- Réalisé le 2026-10-27. Un seul Accueil (`/app`, `client/src/pages/accueil/HomePage.jsx`), le même pour tous, servi par une requête `GET /api/fin/accueil` qui rassemble ce que chaque module calcule déjà

### P8-07 — Mouvements : revenus, dépenses, transferts et pointage
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-02`, `P8-03`
- Réalisé le 2026-10-27. Nouvelle page « Mouvements » (`/app/mouvements`), atteinte depuis la Synthèse, « Mes comptes » (« Voir les mouvements ») et le + de la barre supérieure ; la Synthèse garde ses chiffres.

### P8-08 — Catégories universelles
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-01`, `P6-02`
- Réalisé le 2026-10-27.

### P8-09 — Budgets : une allocation, rattachée automatiquement, et des méthodes facultatives
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-03`, `P8-08`
- Réalisé le 2026-10-27.

### P8-10 — Synthèse, rapport mensuel et téléchargement
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-06`, `P8-09`
- Réalisé le 2026-10-27.

### P8-11 — Calendrier financier : trois onglets et revenus à confirmer
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-03`
- Réalisé le 2026-10-27.

### P8-12 — Objectifs & sécurité : un seul compartiment, et des objectifs qui simulent
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-03`, `P8-04`
- Réalisé le 2026-10-27.

### P8-13 — Dettes et créances
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-03`
- Réalisé le 2026-10-27.

### P8-14 — Patrimoine réel et portefeuille fictif
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-05`, `P8-13`
- Réalisé le 2026-10-27. Le patrimoine réel lit les comptes (`wealthFromAccounts`, `server/src/controllers/finWealth.controller.js`)

### P8-15 — Outils : un seul catalogue
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-02`
- Réalisé le 2026-10-29. Reste l’import d’une fiche de paie (photo ou PDF, données extraites confirmées avant calcul) : il demande une bibliothèque d’extraction de texte que le projet n’a pas, donc un choix à part → `P8-30`.

### P8-16 — Santé financière : une page à part entière
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-04`, `P8-09`
- Réalisé le 2026-10-27.

### P8-17 — Formation, progression et certificats : la seule couche qui varie selon le profil
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-02`
- Réalisé (2026-10-31), suite et fin. Migration `20261031220000_fin_missions` (tables `fin_missions` et `fin_mission_attempts`). Les missions (reprise de `P2-10`, décision `P8-01` point 5) : une mission est une série d'étapes …

### P8-18 — Alertes et états du moteur personnel
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-09`, `P8-11`
- Réalisé le 2026-10-28.

### P8-19 — Recherche et assistant adaptés au moteur unique
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P8-02`
- Réalisé le 2026-10-31.

### P8-20 — Paramètres : données et confiance
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-02`
- Réalisé le 2026-10-31. Revu contre l'ancien C25 : l'inventaire des données (origine, date, statut, usage), les consentements, l'export, la suppression, la fraîcheur et la réauthentification avant chaque action sensible existaient …

### P8-21 — Contrôles du client et règle « trouvable »
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-06`, `P8-07`, `P8-09`, `P8-10`, `P8-11`, `P8-12`
- Réalisé le 2026-10-28.

### P8-23 — Premiers pas : le parcours de premier démarrage (P0 à P7)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-05`, `P8-09`, `P8-11`
- Réalisé le 2026-10-31.

### P8-24 — Reliquats des écrans livrés le 2026-10-27
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-06`, `P8-10`, `P8-11`, `P8-14`, `P8-16`
- Réalisé le 2026-11-02 — tâche close. Tous les reliquats sont faits (voir les avancements ci-dessus), sauf un, qui ne dépend pas de nous. Les tâches closes qui confiaient un reste à `P8-24` le disent maintenant fait. ACC-02 « …

### P8-25 — Une adresse propre pour chaque écran regroupé
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-21`
- Réalisé le 2026-10-29 — les 18 écrans ont leur adresse.

### P8-26 — Réponses du client du 2026-10-28 : corriger ce qui est déjà livré
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-08`, `P8-09`, `P8-12`, `P8-16`, `P8-02`
- Réalisé » ci-dessous).

### P8-27 — Retours du client du 2026-10-28 : couleurs des catégories et des flux, et les 3 suggestions
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-26`
- Réalisé le 2026-10-28.

### P8-28 — Comparateurs et produits bancaires : affichage, rubriques vides, fiches du référentiel
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-02`
- Réalisé le 2026-10-28.

### P8-29 — Vitrine, compartiments et parcours de formation : refonte
- Statut : `⛔ blocked`
- Priorité : `🟡 medium`
- Dépendances : `P8-17`
- À faire : Bloquée : le client prépare lui-même ces éléments. Ce qui est attendu de lui : la nouvelle vitrine (textes, structure des pages), la présentation des compartiments, et les parcours de formation par profil (avec les contenus de …

### P8-30 — Fiche de paie : import d’un document
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P8-15`
- Réalisé (2026-11-01). Choix pour un hébergement mutualisé cPanel (aucun outil installable sur le serveur) : la lecture se fait dans le navigateur — `pdfjs-dist` pour le texte d’un PDF, `tesseract.js` pour une photo, moteur …

### P8-31 — Simulateur des intérêts simples et composés
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P8-15`
- Réalisé (2026-11-01). Simulateur `interet-compose` (code `CAL-IC`, ajouté au catalogue des Outils, famille Épargne, public comme aux autres simulateurs) : capital, versement à chaque période, taux annuel nominal, durée en années …

### P8-32 — Graphiques complémentaires
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-10`
- Réalisé le 2026-11-02 : tous les graphiques de la liste sont à l'écran, chacun avec légende écrite, valeurs écrites et tableau des chiffres, et son test navigateur (`fin-charts-journey` 7/7, `fin-charts2-journey` 12/12). Une …

### P8-33 — Santé financière : dimensions « Objectifs » et « Qualité des données »
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-16`
- Réalisé le 2026-11-02. Barème B-9 (`HEALTH_VERSION`), poids inchangés. Règles pures dans `finHealth.service.js` (`goalTrajectory`, `goalScore`, `goalsScore`, `freshnessOf`, `dataQualityScore`), lecture des lignes dans …

### P8-34 — Missions V1 et règles de certification
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-17`, `P2-09`
- Réalisé le 2026-11-02 — structure et règles (`server/src/constants/finMissionRules.js`, `server/src/services/finCertification.service.js`) : le catalogue des 26 missions obligatoires avec les titres exacts du client (8 Avenir, 8 …

### P8-22 — Moteur budgétaire unique : validation de fin de phase
- Statut : `❌ todo`
- Priorité : `🔴 high`
- Dépendances : `P8-01`, `P8-02`, `P8-03`, `P8-04`, `P8-05`, `P8-06`, `P8-07`, `P8-08`, `P8-09`, `P8-10`, `P8-11`, `P8-12`, `P8-13`, `P8-14`, `P8-15`, `P8-16`, `P8-17`, `P8-18`, `P8-19`, `P8-20`, `P8-21`, `P8-23`, `P8-24`, `P8-25`, `P8-26`, `P8-27`, `P8-28`, `P8-30`, `P8-33`, `P8-34`
- À faire : Critères : les 44 écrans du consolidé sont livrés, chacun à sa propre adresse et atteignable depuis la navigation ; les seize contrôles QA du client passent ; aucun calcul du diagnostic n°2 n'est encore faux ; démonstration au …


# PHASE 9 — GESTION COMMUNE : DÉPENSES ET TÂCHES À PLUSIEURS

### P9-01 — Gestion commune : décisions de cadrage
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P6-21`
- Réalisé : Décisions (2026-10-27), selon la même règle de priorité que `P8-01` (le nouveau cahier prime ; l'existant reste s'il ne le contredit pas ; ce qui n'est pas mentionné est gardé ; sinon, le plus logique pour l'ergonomie)

### P9-02 — Gestion commune : une solution à part, une adresse par espace, un tableau de bord d'espace
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P8-02`, `P9-01`
- Réalisé (2026-10-31), suite et fin. Tableau de bord d'espace complet (onglet 03, CD-01 à CD-09) : `services/finSpaceDashboard.service.js` et `GET /fin/espaces/:id/tableau-de-bord?mois=` composent en une requête le solde du …

### P9-03 — Espace « groupe / amis » et espace temporaire
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-02`
- Réalisé (2026-10-31). Migration `20261031180000_fin_space_group_closing` : quatrième type `group` (« Groupe / amis ») et colonne `closedAt`. `POST /fin/espaces/:id/cloturer` : le propriétaire seul, une fois, sans retour possible …

### P9-04 — Dépenses partagées : champs et règles manquants
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-02`
- Réalisé (2026-10-31), suite. Le rattachement à un budget commun et la catégorie collective (les 19 de l'onglet 12) sont livrés par `P9-05` ; la contrainte d'unicité avec la transaction personnelle par `P9-08`. Restent : la …

### P9-05 — Budgets communs par catégorie
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-04`
- Réalisé (2026-10-31). Migration `20261031140000_fin_space_budgets` (table `fin_space_budgets`, colonne `collectiveCategory` sur les dépenses partagées) ; `services/finSpaceBudget.service.js` et `routes/finSpaceBudget.routes.js` …

### P9-06 — Gestion des tâches
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P9-02`
- Réalisé (2026-10-31). Migration `20261031150000_fin_space_tasks` ; `services/finSpaceTask.service.js`, `routes/finSpaceTask.routes.js`, `constants/finSpaceTask.js` : titre, description, catégorie (les 9 du classeur), responsable …

### P9-07 — Calendrier collectif unifié
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-05`, `P9-06`
- Réalisé (2026-10-31). `services/finSpaceCalendar.service.js` et `GET /fin/espaces/:id/calendrier?mois=&types=` : une seule ligne du temps, dans l'ordre des dates, des factures (dépenses partagées prévues ou confirmées), des …

### P9-08 — Lien sans doublon vers le budget personnel
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-04`, `P8-03`
- Réalisé (2026-10-31). Migration `20261031160000_fin_shared_personal_link` : `personalTransactionId` sur la dépense partagée, unique en base (B5, COL-F13) et `ON DELETE SET NULL`. À la saisie, `personalLink: { accountId }` crée …

### P9-09 — Alertes, activité récente et contribution requise
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-05`, `P9-06`, `P9-07`
- Réalisé (2026-10-31). Migration `20261031170000_fin_space_inflows` (table `fin_space_inflows`). Règle A1 (`services/finSpaceResource.service.js`, `GET/POST /fin/espaces/:id/ressources`, `…/:inflowId/confirmer`) : ressources …

### P9-10 — Rapports et export d'un espace
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P9-05`
- Réalisé (2026-10-31). `services/finSpaceReport.service.js` et `routes/finSpaceReport.routes.js` : `GET /fin/espaces/:id/rapport?mois=` (dépenses réalisées du mois par catégorie collective, soldes cumulés des membres, budgets …

### P9-11 — Formules collectives : un moteur collectif, sans doublon
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P4-09`
- Réalisé (2026-10-31). Le catalogue collectif est généré depuis les onglets 13 et 13B (`scripts/generate-collective-formulas.py` → `constants/finCollectiveFormulas.js` : COL-F01 à COL-F13, ALG-C01 à ALG-C04, mot pour mot), résolu …

### P9-12 — Contrôles du client et règle « trouvable »
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P9-02`, `P9-04`, `P9-06`
- Réalisé (2026-10-31). `tests/functional/finSharedQc.test.js` reprend QC-01, QC-02, QC-03 et QC-05 avec les chiffres du client (9 000 pour trois : 3 000 chacun, A +6 000 ; A paie 6 000 pour B et C : sa part est 0 ; soldes croisés …

### P9-13 — Gestion commune : validation de fin de phase
- Statut : `❌ todo`
- Priorité : `🔴 high`
- Dépendances : `P9-01`, `P9-02`, `P9-03`, `P9-04`, `P9-05`, `P9-06`, `P9-07`, `P9-08`, `P9-09`, `P9-10`, `P9-11`, `P9-12`, `P9-15`, `P9-16`, `P9-17`
- À faire : Critères : une solution à part, sans aucun lien depuis l'application personnelle ; chaque écran du fichier collectif a sa propre adresse ; QC-01 à QC-08 passent ; démonstration au client sur une colocation, un couple et un groupe …

### P9-15 — Dépense commune payée avec mon argent : seule ma part pèse sur mon budget
- Statut : `✅ done`
- Priorité : `🔴 high`
- Dépendances : `P9-08`
- Réalisé le 2026-11-02. Mécanisme « J'ai prêté » (`P8-13`) réutilisé, aucun calcul de dépenses modifié (`server/src/services/finSharedAdvance.service.js`, migration `20261102120000_fin_shared_advance`)

### P9-16 — Catégories communes reliées aux 125 catégories
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-05`, `P9-14`
- Réalisé le 2026-11-02 (`server/src/constants/finCollectiveCategoryMap.js`)

### P9-17 — Alerte de retard sur un objectif commun
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P9-09`
- Réalisé le 2026-11-02 (`server/src/services/finSpaceGoalGap.service.js`, migration `20261102140000_fin_space_goal_calendar`)


# PHASE 10 — RETOURS DE RECETTE : NOUVELLES FONCTIONNALITÉS (2026-11-08)

### P10-01 — Catégories principales et secondaires, chacune choisissable
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-08`
- Réalisé (2026-11-08) : une catégorie de référence « principale » par groupe du client (24, migration `20261108130000_fin_main_categories`, déclarées aussi dans `constants/finCategories.js` pour le contrôle de cohérence). Elle …

### P10-02 — Couleurs personnalisables (catégories, budgets, comptes)
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P8-27`
- Réalisé (2026-11-08) : couleur au choix (palette de 10 couleurs contrastées, chacune nommée, plus « Par défaut ») pour : une catégorie (bouton « Couleur » sur la page Catégories ; une catégorie standard garde sa couleur sur la …

### P10-03 — Intérêts composés dans le portefeuille fictif
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-12`
- Réalisé (2026-11-08) : sous chaque position du portefeuille fictif achetée sur le marché pédagogique et qui rapporte des intérêts (livret, dépôt à terme, obligation, sukuk), un volet « Intérêts composés » : depuis l’achat …

### P10-04 — Marchés boursiers et leur évolution depuis la première cotation
- Statut : `⛔ blocked`
- Priorité : `🟡 medium`
- Dépendances : `P6-12`
- À faire : Les différents marchés (Bourse d'Alger et grandes places étrangères) avec la tendance de leur évolution depuis leur première cotation. Bloqué : il faut une source de données réelle et autorisée (historiques d'indices ou de …

### P10-05 — Autres devises
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-03`
- Réalisé (2026-11-08) : devises DZD, EUR, USD, GBP, CAD (`constants/finCurrencies.js` ; toute autre devise refusée). Un compte ou un bien se crée dans l’une d’elles (choix « Devise du compte » / « Devise »), ses mouvements restent …

### P10-06 — Un seul utilisateur pour les comptes non abonnés
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P3-09`
- Réalisé (2026-11-08) : abonné = niveau d’accès « premium » ou administrateur (`services/subscription.service.js`). Sans abonnement : une invitation dans un espace partagé est refusée (403, « réservé aux abonnés ») ; une nouvelle …


# PHASE 11 — RETOURS DE RECETTE : NOUVELLES FONCTIONNALITÉS (2026-11-10)

### P11-01 — Tout réinitialiser, ou une partie seulement
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-02`, `P8-20`
- Réalisé (2026-11-10) : section « Repartir de zéro » du centre de confiance (Paramètres → Confiance) : « Tout » ou au choix mouvements, comptes (avec leurs mouvements), revenus déclarés (et leurs versements réguliers), paiements …

### P11-02 — Deux FAQ : celle du site et celle de l'application
- Statut : `✅ done`
- Priorité : `🟢 low`
- Dépendances : `P3-14`
- Réalisé (2026-11-10) : chaque question de l’assistant porte sa destination (site, application, les deux ; colonne `chatbot_entries.audience`, migration `20261110100000_chatbot_audience`, « les deux » par défaut pour l’existant) …

### P11-03 — Objectifs : combien épargner par mois, ou en combien de temps
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-08`
- Réalisé (2026-11-10) : bloc « Simuler mon épargne » sur la fiche d’un objectif : « Combien mettre de côté par mois ? » (une date → le montant mensuel, intérêts compris si l’objectif a un taux) et « En combien de temps ? » (un …

### P11-04 — Objectifs : versements futurs planifiés
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-08`, `P6-07`
- Réalisé (2026-11-10) : dans « Mettre de l’argent de côté pour cet objectif », case « Planifier pour une date à venir » : le versement devient un virement planifié (date future acceptée), affiché une seule fois dans le calendrier …


# PHASE 12 — RETOURS DE RECETTE : NOUVELLES FONCTIONNALITÉS (2026-11-11)

### P12-01 — Assistant : ajouter ses propres réponses automatiques
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P3-19`, `R11-03`
- Réalisé (2026-11-11) : onglet « Réponses automatiques » de l’assistant, bouton « Ajouter une réponse automatique » : nom du sujet, mots-clés (toutes langues), réponse en français, anglais et arabe, écran proposé. Une réponse …

### P12-02 — Taux d’intérêt : par mois, trimestre, semestre ou an
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P6-10`, `P4-02`
- Réalisé (2026-11-11) : à côté de chaque taux d’intérêt saisi, une période au choix — par an, par semestre, par trimestre, par mois — et l’équivalent affiché (« Soit 12 % par an (taux nominal) »). Le serveur garde le taux annuel …

### P12-03 — Sans abonnement, un seul compte
- Statut : `✅ done`
- Priorité : `🟠 high`
- Dépendances : `P10-06`, `P8-03`
- Réalisé (2026-11-12) : sans abonnement, une personne ouvre un seul compte à elle ; pour un deuxième, le serveur refuse et l'écran dit « Sans abonnement, vous pouvez avoir un seul compte à vous. Abonnez-vous depuis « Offres »… ». …

### P12-04 — Domaine fincludia.com et envoi des e-mails depuis contact@fincludia.com
- Statut : `✅ done`
- Priorité : `🟠 high`
- Dépendances : `P3-05`
- Réalisé (2026-11-16) : pilote d'envoi `MAIL_DRIVER=smtp` (nodemailer) avec `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` ; les messages du formulaire de contact sont toujours enregistrés et, si …

### P12-05 — Refonte graphique d'après les maquettes du client
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P8-02`, `P8-06`
- Réalisé (2026-11-16) : barre latérale foncée sur toute la hauteur (logo, sections, page courante en pastille menthe, « Mon espace » et « Aide & support » en bas, encart vers les outils), bouton du menu et recherche centrée dans …

### P12-06 — Référencement (SEO), vitesse et mesure d'audience
- Statut : `✅ done`
- Priorité : `🟠 high`
- Dépendances : `P12-04`
- Réalisé (2026-11-16)


# PHASE 13 — DOCUMENTATION DU CLIENT : PORTEFEUILLE ET FORMATION (2026-11-22)

### P13-01 — Portefeuille fictif : données de marché réelles 2020–2026 (« InvestLab »)
- Statut : `✅ done` (2026-11-25 ; code, recette à faire)
- Priorité : `🟡 medium`
- Dépendances : `P6-12`, `P10-03`
- Réalisé (2026-11-25) : InvestLab, page `/app/investlab`, ouverte depuis le portefeuille fictif (bouton « InvestLab »).

### P13-02 — Formation : référentiel pédagogique et mini-formations par parcours (« FINCLUDIA Academy »)
- Statut : `✅ done` (2026-11-25 ; contenu chargé, recette à faire)
- Priorité : `🟡 medium`
- Dépendances : `P8-17`, `P8-29`
- Réalisé (2026-11-25) : « FINCLUDIA Academy » chargée dans les formations existantes.

### P13-03 — Vagues : accueil de l'application et accueil du site
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P12-05`
- Réalisé (2026-11-23) : composant `components/ui/Waves.jsx`. Trois couches de mer, chacune faite de deux houles de longueurs différentes, ce qui donne une crête irrégulière. Les couleurs vont du sarcelle au bleu profond et à la …

### P13-04 — Graphiques : un tracé en vague entre les points
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Dépendances : `P13-03`, `R19-01`
- Réalisé (2026-11-23) : `LineChart` trace une courbe arrondie par interpolation cubique monotone (Fritsch–Carlson). Elle passe exactement par chaque point et ne dépasse jamais les valeurs voisines : aucun pic ni creux inventé. …

### P13-05 — Référentiel unique : professionnels, commerce international et diaspora
- Statut : `🚧 in-progress` (lots A, B et C faits le 2026-11-23, lots D, E et F le 2026-11-24 ; lot G le 2026-11-24 : partenaires, forum …
- Priorité : `🔴 high`
- Dépendances : `P7-02` (socle livré), `P13-02` (les parcours de formation PRO, AE, LIB, START, BUS, DIA, MI et TR en sont le pendant pédagogique)
- À faire : Réalisé (2026-11-23), sur décision de l'utilisateur (« juste une pop-up pour que le client confirme ses valeurs »)

### P13-06 — Cabinets comptables (« Partenaire comptable » du référentiel des professionnels)
- Statut : `✅ done` (2026-11-30, code et tests ; recette par le client à faire)
- Priorité : `🟠 high`
- Réalisé : Ce qui existait déjà (lots A et G) : le comptable interne et le comptable externe invités dans une organisation, l'externe sous mandat vérifié à chaque requête.

### P13-07 — Comptabilité SCF chez le cabinet, fiscalité par catégorie, formations par parties (R24)
- Statut : `❌ todo`
- À faire : Réalisé ». Le client Prisma est régénéré et `npm run reprise` existe (section 0, point 10).


# 5. Règles de sécurité du projet

Claude Code doit considérer les règles suivantes comme obligatoires :

1. Toute autorisation doit être vérifiée côté backend.
2. Ne jamais considérer une restriction React comme une mesure de sécurité.
3. Ne jamais exposer les secrets dans le frontend.
4. Ne jamais exposer publiquement les chemins privés des médias.
5. Les contenus premium doivent être protégés au niveau API et stockage.
6. Les IDs reçus par l'API doivent être vérifiés contre l'utilisateur connecté et ses permissions.
7. Les uploads doivent être validés.
8. Les erreurs de production ne doivent pas exposer de stack trace ou secret.
9. Les endpoints sensibles doivent être protégés contre l'abus.
10. Les données personnelles doivent être limitées aux informations réellement nécessaires.
11. Les sauvegardes doivent être testées, pas seulement configurées.
12. Toute fonctionnalité de contenu doit prendre en compte la propriété intellectuelle.

Règles ajoutées le 2026-10-09 (direction FINCLUDIA, données financières personnelles) :
13. Une donnée financière appartient à un propriétaire et à un périmètre : toute lecture et toute écriture vérifient les deux côté serveur. Un espace partagé ne donne accès qu'à ce qui a été explicitement partagé.
14. Les totaux réels et les données fictives (portefeuille, budget d'entraînement) ne sont jamais additionnés, ni dans l'API, ni dans la base, ni à l'affichage.
15. Une valeur qui ne peut pas être calculée se renvoie « non calculée » ; ne jamais remplacer une donnée manquante par 0.
16. Tout calcul critique renvoie sa formule, sa version, ses variables, ses hypothèses et sa date (contrat de l'onglet `15_API`). Aucun calcul financier n'est fait côté client.
17. Aucune règle financière, légale, fiscale ou de paie n'est inventée : elle vient du client, datée et versionnée, sinon la fonction reste bloquée.
18. Les fonctions réservées aux 18 ans et plus sont refusées côté serveur, pas seulement masquées dans l'interface.
19. L'assistant ne génère jamais de texte : il choisit parmi des modèles validés et lit des valeurs par des API en lecture seule.

---

# 6. Critères généraux de qualité

Une tâche ne peut passer à `✅ done` que si :

- le code est réellement implémenté ;
- les dépendances sont respectées ;
- le frontend fonctionne ;
- le backend fonctionne lorsque concerné ;
- les erreurs principales sont gérées ;
- les permissions sont vérifiées lorsque concerné ;
- aucune fonctionnalité critique n'est laissée en TODO ;
- un test manuel ou automatisé pertinent a été effectué ;
- les fichiers de suivi sont mis à jour.

Règle ajoutée le 2026-10-09 (FINCLUDIA) : tout écran FINCLUDIA doit traiter les cinq états exigés par le client (vide, chargement, partiel / donnée ancienne, succès, erreur près du champ — onglet `14_Etats_Alertes`), afficher la date et la version de chaque valeur calculée, et rester utilisable au clavier sans dépendre de la couleur seule. Un écran livré sans son état vide ni son état « non calculé » n'est pas terminé.

Règle ajoutée le 2026-10-26 (Phase 8, retour du client) : un écran n'est terminé que s'il est **trouvable** — atteignable depuis la navigation de sa solution, en deux clics au plus, pour chaque persona concerné, et vérifié par un parcours qui part du menu, pas d'une adresse tapée. Un persona ne masque jamais un compartiment ; seules les restrictions légales (mineurs) en retirent, côté serveur. Un écran du client a sa propre adresse, jamais une section dépliable dans la page d'un autre.

Règle ajoutée le 2026-09-18 (voir P1-10) : toute nouvelle page ou tout nouveau composant texte, à partir de maintenant, doit utiliser `useTranslation()`/`t()` (i18next) dès sa création — jamais de texte en dur. Les traductions français/anglais/arabe correspondantes doivent être ajoutées dans le même changement (le tamazight reste volontairement en repli vers le français). Les couleurs doivent utiliser les tokens CSS existants (`index.css`), pas de couleurs codées en dur, pour rester compatibles avec le mode clair/sombre. Les icônes sont des composants `lucide-react` (jamais d'emoji ni de caractère décoratif) ; les flèches directionnelles utilisent la classe `icon-dir` pour s'inverser en RTL.

# 7. État actuel (2026-12-10)

## Où en est le projet
- Les phases 1 à 13 sont faites, sauf les points bloqués ci-dessous. Paiement en ligne Chargily (`P3-08`, `P3-10`), messagerie (`P6-01`) et e-mails (`P7-01`) sont faits. `P1-01`, `P2-01`, `P4-01`, `P5-01`, `P6-02` et `P7-02` sont aussi faits.
- Audit de l'administration dans le navigateur : 20 étapes, toutes vertes (`tests/e2e/admin-audit-journey.test.js`).
- Remarques R40 traitées (`tests/e2e/ux-r40-journey.test.js`, 7/7) :
  - menu « Plus » du site public pour un administrateur ;
  - carte des revenus raccourcie ;
  - langues de l'Académie ;
  - parcours de l'Académie côte à côte ;
  - recherche d'écrans dans tous les espaces ;
  - « Écarts » de caisse masqués tant qu'il n'y en a pas.
- Remarques R41 traitées (2026-12-09) :
  - Académie en cartes horizontales, une par ligne, parcours selon le référentiel pédagogique ;
  - un nouvel écran s'ouvre en haut de page ;
  - espace PME : registre des dettes, 30 indicateurs de plus, menu par grandes fonctions, « Projets financiers » ouverts aux PME, PMI et micro-entreprises ;
  - parcours de démarrage détaillés (7 à 13 étapes) ;
  - publics de l'Académie absents du référentiel : non retenus.
- Remarques R42 traitées (2026-12-10) :
  - sections limitées à chaque public, côté serveur et côté écran ;
  - espace « Projets » à part pour tous les publics (/projets) ;
  - un menu par public dans l'espace pro ;
  - démarches de l'auto-entrepreneur (étapes d'inscription, activité déclarée, carte et rappel).
- Remarques R43 (2026-12-10) : journal des incidents techniques dans l'administration ; lectures relancées une fois après un redémarrage ou une coupure brève. Reste à lire le journal en ligne pour accélérer les écrans lents.
- Migrations `20261224120000_business_loans`, `20261225120000_project_space`, `20261226120000_ae_formalities` et `20261227120000_tech_incidents` dans `mise-a-jour-base.sql`, qui se rejoue sans erreur ; zip refait le 2026-12-10.

## Ce qui bloque encore
- `P7-04` : `⛔ blocked`, en attente d'une décision.
- R39-03 : le contenu des 15 parcours de l'Académie n'a pas encore été reçu.
- Liste officielle des activités de l'auto-entrepreneur (ANAE) : pas encore reçue ; l'activité reste « déclarée ».
- Indicateurs PME encore non suivis : 3 actions, évolution de la prévision, pièces manquantes, indice de progression, 5 dimensions ; indicateurs de production PMI.

## Avant la mise en ligne
- Lancer la suite complète une seule fois (12 en parallèle, environ 65 min), puis redémarrer le serveur de dev (port 4000) pour charger le code récent.
- Si une migration est nouvelle : `npx prisma generate`, puis refaire le paquet `larbi-en-ligne/larbi-app.zip`. Ses fichiers sont à la racine, sans `.env` ni `node_modules`.
- Une seule mise à jour de la base : `larbi-en-ligne/mise-a-jour-base.sql`, qu'on peut rejouer.

## Chez l'hébergeur
1. Sauvegarder la base et le dossier de l'application.
2. Supprimer `public_site`, puis extraire le zip.
3. Importer `mise-a-jour-base.sql` dans phpMyAdmin.
4. Vérifier les valeurs SMTP et Chargily dans le `.env` du serveur.
5. Dans « Setup Node.js App » : Run NPM Install, puis Restart.
6. Tâche cron `*/5 * * * * curl -fsS https://fincludia.com/api/health > /dev/null` : en place (confirmé le 2026-12-10).
7. Après quelques jours : ouvrir Administration → Incidents techniques et noter les écrans lents ou en erreur.

## Rappels de travail
- `npm run reprise` : où reprendre. `npm run deliverables` : régénère les livrables depuis ce fichier.
- Les tests se lancent depuis `server/` avec `node --env-file=.env --test`. Pendant le développement, seulement des tests ciblés, jamais deux lancements à la fois.
- `test.txt` appartient à l'utilisateur : n'y rien écrire. Les notes vont ici (court) et dans `SUIVI_RECETTE.md` (une ligne par point).
- Le détail d'avant le 2026-12-08 est dans `archives/`.

## Gestion de projet V2 (reçue le 2026-12-22) — à faire
- Source : dossier `gestion de projet/` (cahier fonctionnel .docx + classeur développeur .xlsx). Décomposition complète dans `test.txt` section 7 et annexe GPV2 (264 exigences, 321 tests).
- Lots du client : L1 socle/modèles/preuves, L2 BMC/budget/mesures/alertes, L3 Gantt/analytique/portefeuille, L4 rapports et API. Tâches V2-A à V2-Z.
- Existant à ne pas refaire : dossier de projet par modèle GP01–GP12, modes, SWOT/TOWS, SMART, chronogramme avec dépendances, prévisionnel 36 mois / 13 semaines, coût final estimé, jalons, risques, invités.
- Manque : tâches, lots, Kanban, états J0–J6, baseline, changements, revues, alertes, registre de mesures, capacité, portefeuille, hypothèses BMC, spécificités des douze modèles.
- Questions ouvertes au client : test.txt 7.5 (Q1 à Q6).
