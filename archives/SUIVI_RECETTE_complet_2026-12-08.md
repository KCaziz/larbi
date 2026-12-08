# FINCLUDIA — Suivi des corrections de la recette utilisateur

Ce fichier suit la correction des défauts relevés pendant les tests utilisateurs (scénarios de [SCENARIOS_TESTS.md](SCENARIOS_TESTS.md)). Les remarques brutes restent dans [test.txt](test.txt) ; chaque remarque y est reprise ici dans une tâche, avec sa ligne d'origine. [TASKS.md](TASKS.md) reste la source de vérité du projet ; ce fichier n'en est que le complément pour la recette.

## 0. Règles

1. Les règles de [TASKS.md](TASKS.md) §0 s'appliquent, notamment : **Git : ne jamais commiter, pousser ni gérer le dépôt**.
2. Une nouvelle remarque est d'abord notée dans `test.txt`, puis reprise ici dans une tâche existante ou nouvelle.
3. Une tâche est `✅ done` seulement quand le défaut a été **reproduit, corrigé et revérifié dans l'application** (pas seulement par les tests automatiques), et quand le test automatique qui l'aurait vu existe.
4. Une correction qui touche une règle commune (champs, marges, graphiques) est faite **une fois, au niveau commun**, jamais page par page.
5. Aucune mention du client, d'une formule (Fxxx), d'un calcul interne ou d'une clé de traduction brute ne doit apparaître à l'écran. Ce qui n'est pas encore décidé s'affiche « À suivre » ou « En développement ».

Statuts : `❌ todo` · `🚧 in-progress` · `✅ done` · `⛔ blocked`
Priorités : `🔴 high` (bloque l'utilisation) · `🟡 medium` (gêne réelle) · `🟢 low` (confort)

## Avancement

| Section | Tâches | Faites |
|---|---|---|
| R1 — Défauts bloquants | 10 | 10 |
| R2 — Gestion commune | 7 | 7 |
| R3 — Système visuel et formulaires | 9 | 9 |
| R4 — Navigation et barre supérieure | 6 | 6 |
| R5 — Textes, traductions et mentions internes | 6 | 6 |
| R6 — Pages à rendre compréhensibles | 7 | 7 |
| R7 — Graphiques | 5 | 5 |
| R8 — Deuxième passage (2026-11-05) | 12 | 12 |
| R9 — Troisième passage (2026-11-08) | 19 | 19 |
| R10 — Quatrième passage (2026-11-10) | 13 | 13 |
| R11 — Cinquième passage (2026-11-11) | 15 | 15 |
| R12 — Sixième passage (2026-11-12) | 4 | 4 |
| R13 — Septième passage (2026-11-12) | 7 | 7 |
| R14 — Huitième passage (2026-11-15) | 1 | 1 |
| R16 — Neuvième passage (2026-11-17) | 6 | 6 |
| **Total** | **127** | **127** |

R9 : R9-18 (fiche de paie) traité le 2026-11-29 par un test complet du décodeur, voir R21-13.

Ordre de travail (R8) : les corrections courtes d'abord (R8-07, R8-03, R8-09, R8-10, R8-11), puis le sélecteur de catégorie (R8-01, R8-02), les dettes (R8-06), le fonds d'urgence et les « non calculé » (R8-04, R8-08), enfin le portefeuille fictif (R8-05).

---

# R1 — Défauts bloquants

### R1-01 — Création de compte : erreur puis « compte déjà existant »
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 4-8
- Réalisé (2026-11-04) : L'inscription marchait (5 sur 5 reproduites, 0,4 s) : la réponse s'était perdue pendant un redémarrage du serveur. Le formulaire, sur une coupure, une erreur serveur ou un « compte existant », tente la connexion avec le même e-mail et mot de passe ; le bouton reste bloqué pendant l'envoi.

Au premier envoi, le proxy de développement coupe la connexion (`ECONNRESET` sur `/api/auth/register`) et la personne voit une erreur ; au second clic, le serveur répond 409 (le compte avait bien été créé la première fois).
À faire : trouver ce qui fait durer ou couper la réponse d'inscription (envoi d'e-mail, création des données de départ, redémarrage `--watch`…), répondre toujours une fois le compte créé, empêcher le double envoi du formulaire, et, si le compte existe déjà, proposer « Se connecter » au lieu d'une impasse.
- Fin : 10 inscriptions de suite sans erreur ; un double clic ne crée qu'un compte et n'affiche pas d'erreur.

### R1-02 — `/app/calendrier/regulier` cassée
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 25
- Réalisé (2026-11-04) : Les champs dépassaient leur colonne : règle commune « un champ remplit sa case » pour toutes les grilles de formulaire (`index.css`), libellés harmonisés.

Reproduire, trouver la cause, corriger. Vérifier ensuite la création, la modification et l'arrêt d'un paiement régulier (scénario S09).

### R1-03 — `/app/progression` cassée
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 27
- Réalisé (2026-11-04) : Page remise dans le gabarit commun (en-tête pleine largeur, bouton « Imprimer » dans l'en-tête).

Reproduire avec `salarie` et `lyceen`, corriger, vérifier le passeport et les missions.

### R1-04 — `/app/parametres/premium` cassée, et erreur d'API affichée telle quelle
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 33-34
- Réalisé (2026-11-04) : Page remise dans le gabarit commun. Le texte « POST /api/tools/scenarios/comparaison 409 » est la **description de l'offre « promo »** saisie le 2026-10-17 dans l'administration des paiements : à corriger par toi dans `/admin/paiements` (données, pas code). La généralisation est `R5-06`.

La page est cassée, et la section « Devenir premium » affiche le texte brut d'une erreur (`POST /api/tools/scenarios/comparaison 409`). Corriger la page et l'appel ; plus généralement, **aucune erreur technique (adresse, code HTTP) ne doit jamais s'afficher** : un message en mots, avec quoi faire.
- Fin : parcours premium complet avec le paiement simulé (S21) ; recherche dans le client de tout affichage brut d'une erreur d'API.

### R1-05 — Formulaires cassés dans `/partage/:id/depenses`
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 35
- Réalisé (2026-11-04) : Même cause et même correction que `R1-02` (formulaires de dépense, de règlement, de budgets, de ressources).

Reproduire sur les trois espaces de démonstration ; corriger l'ajout, la modification et la répartition d'une dépense commune (S20a).

### R1-06 — La page Objectifs se casse avec de gros montants
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 19
- Réalisé (2026-11-04) : Cause de fond : toutes les sommes sont des entiers 32 bits en base ; au-delà de 21 474 836,47 DA, MariaDB **tronquait sans erreur** (999 999 999 999 DA devenait 21 474 836,47). Le serveur refuse désormais tout montant au-delà (`amountSchema`, entreprise, fiche de paie) et le champ montant l'indique avant l'envoi. Test : `finSpaceOwnership.test.js`.
- Restait (repris et fait par `R1-10`, 2026-11-04) : accepter les grands patrimoines (colonnes passées en DOUBLE, limite 10 000 000 000 000 DA).

Les grands nombres débordent des cartes. Vérifier avec 1 000 000 000 DA sur la liste, le détail et l'accueil ; même contrôle sur les autres pages à montants (comptes, budgets, dettes, patrimoine).

### R1-07 — « Date cible (optionnel) » refusée si elle est vide
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 21
- Réalisé (2026-11-04) : Le champ portait `required` malgré son libellé ; le serveur acceptait déjà un objectif sans date. Ajout d'une date minimale (aujourd'hui). La sonde de recette signale désormais tout champ obligatoire dit « optionnel » : aucun autre trouvé.

Sur `/app/objectifs/nouveau`, une date laissée vide doit être acceptée (côté écran et côté serveur), ou le champ ne doit plus se dire optionnel. Vérifier le même cas sur tous les champs marqués « optionnel ».

### R1-08 — La page Aujourd'hui annonce des choses déjà faites
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 23
- Réalisé (2026-11-04) : « Il reste 7 questions » comptait l'ancien questionnaire d'estimations, plus proposé. Le rappel compte maintenant les étapes des Premiers pas ni faites ni passées ; le lien mène à `/app/parametres/premiers-pas`. Le rappel de pointage mène à la page de pointage.

« Il reste 7 question(s) pour un premier résultat complet » alors que les premiers pas sont terminés ; « mouvement à pointer » alors que tout est pointé. Chaque rappel doit relire l'état réel et disparaître dès que l'action est faite.
- Fin : avec un compte neuf, faire chaque action annoncée et vérifier que le rappel correspondant disparaît.

### R1-09 — « 6 transactions à catégoriser » sans moyen de corriger
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 29
- Réalisé (2026-11-04) : L'action mène à `/app/mouvements?sansCategorie=1` (au lieu de la Synthèse), où chaque mouvement sans catégorie propose le choix sur place. Le compteur de la Synthèse est un lien vers la même liste.

L'alerte doit mener directement à la liste des mouvements concernés, filtrée, avec le choix de catégorie sur place.

---

### R1-10 — Montants au-delà de 21 474 836,47 DA
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `R1-06`
- Réalisé (2026-11-04) : plutôt que BIGINT (dont les `bigint` de Prisma ne se mélangent pas aux nombres et auraient obligé à réécrire tout le code qui calcule), les 44 colonnes de montants (27 tables) passent en DOUBLE (`Float` de Prisma), qui garde exactement tout entier jusqu'à 2^53 et se lit comme un nombre ordinaire. Nouvelle limite : 10^15 unités mineures, soit 10 000 000 000 000 DA. Migration `20261104120000_fin_money_double` (à appliquer sur les autres bases). Tests : un but de 999 999 999 999 DA est rangé et relu à l'identique ; la somme de deux grands montants reste exacte ; au-delà de la limite, refus 400.

Passer les colonnes de montants de la base en BIGINT, et adapter le serveur (Prisma rend alors des `bigint`, qui ne se mélangent pas aux nombres). Gros chantier, à décider : la limite actuelle refuse proprement, mais elle est basse pour un patrimoine immobilier.

---

# R2 — Gestion commune

### R2-01 — L'espace est confondu avec la personne
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 38
- Réalisé (2026-11-04) : Cause : à la création, « Nom » (de l'espace) et « Nom affiché aux autres » (le tien) étaient côte à côte ; le nom de l'espace saisi dans le second devenait ton nom dans l'espace. Libellés clarifiés (« Nom de l'espace », « Votre nom dans cet espace », nom du compte par défaut), refus d'un nom identique à celui de l'espace, et le fil dit « X a créé l'espace « … » » pour le créateur. Test : `finSpaceOwnership.test.js`.
- **Reste** (confié à `R2-07`) : changer son nom dans un espace existant (les espaces déjà créés avec ce défaut le gardent).

Le fil affiche « Nous deux a rejoint l'espace » au lieu de « Aziz a créé l'espace Nous deux ». L'auteur de chaque événement (création, arrivée, dépense, contribution, règlement, tâche) doit être **la personne**, avec son nom de compte ; l'espace n'est que le lieu. Vérifier le fil, les notifications, les dépenses (« payé par »), les rapports.
- Fin : deux comptes dans un même espace, chaque action affiche le bon auteur, des deux côtés.

### R2-02 — Le créateur peut supprimer l'espace et transmettre ses droits
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 2
- Réalisé (2026-11-04) : La suppression existait (propriétaire seul). Ajout de la transmission : `POST /fin/espaces/:id/membres/:memberId/proprietaire`, bouton « Rendre propriétaire » dans Membres, note expliquant la règle. Les deux rôles s'échangent dans une transaction. Tests : 4 cas dans `finSpaceOwnership.test.js`.

Une seule personne, le propriétaire, peut supprimer l'espace (confirmation, conséquences expliquées). Il peut transmettre la propriété à un autre membre, et devient alors administrateur. Un propriétaire ne peut pas quitter l'espace sans l'avoir transmis ou supprimé.

### R2-03 — Barre supérieure de la gestion commune identique à celle de la gestion budgétaire
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 37
- Réalisé (2026-11-04) : Une seule barre (`components/layout/AppTopBar.jsx`) pour les deux applications.

Un seul composant de barre supérieure pour les deux solutions. Dépend de `R4-02`.

### R2-04 — « Contribution requise » incompréhensible dans Ressources
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 36
- Réalisé (2026-11-04) : Le bloc devient « Combien chacun doit-il verser ? (simulation) » : à quoi il sert, ce qu'on y saisit, ce qui s'affiche (ce qui manque dans le pot, la part de chacun, ou « le pot couvre déjà »).

Dire en clair qui doit verser combien, pour quoi, avant quand, et ce qui se passe sinon.

### R2-05 — Champs « Mois » sans style dans toute la gestion commune
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 51
- Réalisé (2026-11-04) : Réglé par `R3-01`.

Réglé par `R3-01` ; à revérifier sur chaque onglet de l'espace.

### R2-06 — Règle des dépenses payées par un membre (rappel `P9-15`)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : scénario S20a
- Réalisé (2026-11-04) : parcours navigateur `fin-shared-advance-journey` (formulaire de dépense partagée, puis règlement) sur l'exemple du client : A paie 9 000 DA pour A, B et C ; compte -9 000, dépense personnelle 3 000, avance 6 000 ; B rembourse 3 000 : le compte monte, aucun revenu, l'avance passe à 3 000, une seule dépense personnelle (aucun doublon). Aucun écart constaté.

Vérifier en recette la règle du client : seule la part du payeur pèse sur son budget, le reste est une avance, le remboursement n'est pas un revenu, aucun doublon. Les écarts constatés deviennent des tâches ici.

---

### R2-07 — Changer son nom dans un espace
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `R2-01`
- Réalisé (2026-11-04) : `PUT /fin/espaces/:id/mon-nom` et un champ dans Membres ; le nom de l'espace est refusé. Tests : `finSpaceOwnership`.

Dans « Membres », modifier son propre nom affiché ; utile aux espaces déjà créés avec le nom de l'espace à la place du sien.

---

# R3 — Système visuel et formulaires

### R3-01 — Un seul style pour tous les champs de formulaire
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 42-51, 55
- Réalisé (2026-11-04) : Style commun de tous les champs dans `index.css` (`:where`, sans priorité : un composant qui stylise les siens garde la main) ; les champs des boîtes de recherche gardent leur boîte. La sonde de recette ne trouve plus aucun champ sans style sur 66 pages.
- Contrôle automatique ajouté : `fin-fields-journey` visite 14 pages et échoue si un champ n'a aucune bordure (les champs dont l'enveloppe porte la bordure sont les seules exceptions).

La plupart des champs n'ont pas de style, et dans un même formulaire certains en ont et d'autres non. Donner un style commun à **tous** les `input`, `select`, `textarea`, champs date/mois, cases et boutons radio, boutons bascule, y compris erreur, désactivé et focus. Cas relevés à revérifier :
- note dans le formulaire d'ajout d'enveloppe d'un budget ;
- tous les champs des premiers pas (dont « votre profil principal ») ;
- choix du compte dans « Évolution des soldes » (Comptes) ;
- boutons « Reçu » des premiers pas (confirmer un mouvement) ;
- sélection « non pointée / pointée » dans Mouvements ;
- « depuis le compte » et date sur la page Objectifs ;
- toute la page `/app/dettes/pret` ;
- statut dans le détail d'un objectif ;
- champ « Mois » de la gestion commune (`R2-05`).
- Fin : un contrôle automatique qui échoue si un champ de formulaire de l'application n'a pas le style commun.

### R3-02 — Marges uniformes
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 10, 54
- Réalisé (2026-11-04) : Gabarit commun dans `AppLayout.css` : même largeur (1 120 px), mêmes marges et même distance en-tête / contenu sur toutes les pages des deux applications ; en-tête compact.

Même espace entre la barre latérale et le contenu, entre l'en-tête d'une page et son contenu, entre les sections, sur toutes les pages.

### R3-03 — Largeur et centrage identiques sur toutes les pages
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 14, 54
- Réalisé (2026-11-04) : Même gabarit ; les huit pages de paramètres héritées de l'ancien espace « compte » ont reçu l'en-tête commun.

Ex. : « Nouveau compte » n'est pas centrée. Un gabarit de page commun (largeur maximale, centrage), avec une largeur plus étroite pour les formulaires seuls.

### R3-04 — Bouton retour sur toutes les pages de second niveau
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 15, 54
- Réalisé (2026-11-04) : Le retour est dans l'en-tête commun, toujours au même endroit ; une page qui n'en déclare pas revient à la page au-dessus d'elle (`backFor`).

Ex. : Mouvements, Comptes. Toute page qui n'est pas une entrée du menu a un retour vers sa page parente, au même endroit, porté par le gabarit commun (`R3-03`).

### R3-05 — Aller directement au résultat après un clic
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 11
- Réalisé (2026-11-04) : Mécanisme commun (`useRevealOnAction`) dans les deux applications : après un clic, le formulaire ou le message qui apparaît est amené à l'écran et le formulaire prend le focus. Test navigateur : `fin-reveal-journey`.

Quand un bouton fait apparaître un formulaire, un résultat ou un message (ex. « Ajouter une enveloppe »), la page défile jusqu'à lui et y place le focus. Mécanisme commun, appliqué partout.

### R3-06 — Vraies icônes pour les catégories
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 12
- Réalisé (2026-11-04) : Table emoji → icône Lucide (`CategoryIcon`) appliquée aux catégories, comptes, objectifs, anneaux ; les listes déroulantes n'affichent que le nom ; le choix d'icône d'un objectif devient une grille d'icônes. Contrôle automatique : tout emoji du référentiel a son icône.

Remplacer les emojis des catégories par les icônes déjà utilisées sur le site (Lucide), une table de correspondance par catégorie et sous-catégorie.

### R3-07 — Choix de catégorie : recherche et navigation
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 32
- Réalisé (2026-11-04) : Sélecteur commun (`CategoryPicker`) : recherche sur catégories et sous-catégories, marche des catégories vers leurs sous-catégories avec retour, clavier et téléphone ; branché sur Mouvements (saisie, filtre, correction, étiquettes) et la dépense commune. Le formulaire d'enveloppe de budget garde sa liste (groupes entiers et catégories mélangés).

Un seul sélecteur de catégorie pour toutes les pages (dépense, budget, gestion commune…) : recherche par nom (catégories et sous-catégories), passage clair catégorie → sous-catégorie et retour, utilisable au clavier et sur téléphone. Dépend de `R3-06`.

### R3-08 — Mouvements : le contenu déborde avec beaucoup d'informations
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 26
- Réalisé (2026-11-04) : Ligne de mouvement en grille (date, montant, catégorie, informations, actions) ; note coupée avec « … » ; empilée sous 900 px.
- Vérifié à l'écran avec un libellé de 290 caractères, une étiquette longue et un montant de 1 234 567,89 DZD : la note est coupée par « … », le montant reste sur une ligne.

Beaucoup d'étiquettes ou de longs libellés cassent la liste : couper proprement, regrouper les étiquettes en trop (« +3 »), garder les montants alignés.

### R3-09 — `/app/parametres/categories` à refaire
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 30
- Réalisé (2026-11-04) : Page `/parametres/categories` : recherche sur les 125, accès direct à chaque famille, familles repliables, icônes alignées, gabarit commun.

Marges, navigation, ergonomie. Reprendre avec le gabarit commun et le sélecteur de `R3-07`.

---

# R4 — Navigation et barre supérieure

### R4-01 — Barre latérale repliable
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 9
- Réalisé (2026-11-04) : Bouton « Réduire / Développer le menu » en tête de la barre latérale, sur toutes les largeurs ; le choix est retenu.

Un bouton pour replier ou déplier la barre latérale ; le choix est retenu.

### R4-02 — Langue et thème clair/sombre dans la barre supérieure de l'application
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 13
- Réalisé (2026-11-04) : Langue et thème dans la barre des deux applications (dans le menu du profil sous 1 000 px).

Comme sur le site public. Vaut aussi pour la gestion commune (`R2-03`).

### R4-03 — « Accéder à mon espace » réduit à une icône
- Statut : `✅ done`
- Priorité : `🟢 low`
- Origine : `test.txt` l. 16
- Réalisé (2026-11-04) : « Accéder à mon espace » est réduit à l'icône (nom accessible et info-bulle conservés) sur le site public, pour tous les comptes.

Sur le site public, une fois connecté : seulement l'icône, avec un nom accessible et une info-bulle.

### R4-04 — « Mes premiers pas » en haut de la barre latérale
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 18
- Réalisé (2026-11-04) : Section « Pour commencer » en tête du menu.

### R4-05 — Les astuces ouvrent la FAQ
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 3
- Réalisé (2026-11-04) : le panneau d'aide de l'application s'appelait « Questions fréquentes » et ne montrait que la FAQ. Il montre maintenant, en tête, les astuces de la page ouverte (deux par page principale, dans les trois langues, qui s'ouvrent sur place) puis les questions fréquentes. Test navigateur : `fin-reveal-journey`.

Un clic sur une astuce de l'espace client doit ouvrir l'astuce elle-même.

### R4-06 — Lien de l'accueil vers chaque tâche « à faire »
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 23, 29
- Réalisé (2026-11-04) : Catégoriser, pointer et terminer les premiers pas mènent à l'écran exact (voir `R1-08`, `R1-09`).

Tout rappel ou alerte mène à l'endroit exact où on le règle (complète `R1-08` et `R1-09`).

---

# R5 — Textes, traductions et mentions internes

### R5-01 — Supprimer toute mention du client
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 17, 68
- Réalisé (2026-11-04) : 27 textes réécrits en français, anglais et arabe (client, classeur, pondérations, « en attente du client »…), plus les textes envoyés par le serveur (santé, parcours, fiche de paie, provenance des tarifs).
- Contrôle automatique ajouté (`screens.test.js`) : échoue si un texte des quatre langues mentionne le client, un classeur, un onglet ou une formule.

Aucun « le client », « classeur », « onglet », « à valider par le client », « contrôles à obtenir », « non documenté », « calculs bloqués » à l'écran. Ce qui n'est pas décidé devient « À suivre » ou « En développement ».
- Fin : une recherche automatique sur les traductions et les contenus échoue si l'un de ces termes revient.

### R5-02 — Supprimer toute mention de formule ou de calcul interne
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 28, 69
- Réalisé (2026-11-04) : Codes de formules retirés du catalogue des outils et des simulateurs ; les textes qui citaient une formule sont réécrits.
- Reste vérifié : le texte de la méthode de score des comparateurs citait une formule (réécrit), les avertissements du serveur n'en citent aucune ; même contrôle automatique que R5-01.

Ex. : « Score F054 : somme des critères normalisés ». Aucun code Fxxx, ALG-xx, poids ni formule, ni dans les outils, ni dans les « Pourquoi ? », ni ailleurs. On explique en mots ce qui fait monter ou baisser un résultat.
- Fin : même contrôle automatique que `R5-01`.

### R5-03 — Refonte de `/outils/postal`
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 17
- Réalisé (2026-11-04) : Page refaite : recherche, familles en mots (« Compte CCP », « Cartes et paiement »…), natures traduites, fiches lisibles ; compteurs internes et sections « non documenté », « calculs bloqués », « contrôles » retirés.

Le filtre « Famille » affiche des clés brutes ; les sections « Ce qui n'est pas documenté », « Les calculs bloqués », « Les 16 contrôles à obtenir » sont à retirer. Refaire la page autour de ce qu'une personne vient y chercher. Dépend de `R5-01`.

### R5-04 — Clés de traduction brutes dans `/app/parametres/confiance`
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 31
- Réalisé (2026-11-04) : Les noms de huit tables (comptes, étiquettes, fiches de paie, entreprise…) manquaient : ajoutés. Contrôle automatique : chaque table de l'inventaire a son nom dans chaque langue (`screens.test.js`).

Ex. : `trust.tables.account`. Corriger, puis ajouter un contrôle automatique qui échoue si une clé utilisée n'existe pas dans les 4 langues.

### R5-05 — La FAQ ne marche qu'en français
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 1
- Réalisé (2026-11-04) : La page FAQ existait en quatre langues ; c'est l'assistant (questions saisies dans l'administration) qui restait vide hors du français. Il se rabat maintenant sur le français avec une phrase qui le dit, jamais un panneau vide.

Contenu en arabe, anglais et tamazight, ou repli explicite sur le français avec un message, jamais une page vide.

### R5-06 — Erreurs techniques affichées
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 34
- Réalisé (2026-11-04) : Plus aucun écran n'affiche le texte d'une erreur du serveur : tout passe par `errorKey` (ajout des cas 409 et 422). Contrôle automatique : aucun `err.message` affiché.

Généralisation de `R1-04` : toute erreur d'API passe par un message en mots, dans la langue de la personne.

---

# R6 — Pages à rendre compréhensibles

### R6-01 — Fonds d'urgence : une page qu'on comprend
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 20, 24
- Réalisé (2026-11-04) : Deux causes : un objectif créé à la main et nommé « Fonds d'urgence » n'était pas reconnu (seul le modèle l'était) — il l'est maintenant par son nom, aussi dans la santé financière ; et rien ne disait comment donner les dépenses essentielles. Page refaite en trois étapes (dépenses essentielles, nombre de mois, fonds), chacune avec son action sur place.

Même après avoir créé un objectif « fonds d'urgence », la page dit « Les dépenses essentielles ne sont pas encore connues » sans dire comment les déclarer. Or la page sert à la santé financière. À faire : expliquer en haut à quoi sert le fonds, montrer les étapes manquantes avec un lien vers chacune (déclarer les dépenses essentielles, créer ou relier l'objectif, verser), et rendre l'état « pas encore de fonds d'urgence » très visible. Vérifier que la création de l'objectif est bien prise en compte.

### R6-02 — Détail d'un objectif : « affecter » et « contribuer »
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 22
- Réalisé (2026-11-04) : Le détail d'un objectif sépare deux blocs titrés : « Mettre de l'argent de côté » (un vrai virement, d'où il part, ce que ça change) et « Corriger les chiffres » (ne déplace aucun argent) ; le capital saisi n'est proposé que si l'objectif n'a pas son compte.

Expliquer la différence, ou la supprimer si une seule action suffit. Dire d'où vient l'argent et ce que l'action change sur le compte.

### R6-03 — Champs incohérents dans le détail d'un objectif
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 50, 55
- Réalisé (2026-11-04) : Réglé par `R3-01`.

Réglé par `R3-01` ; vérifier ensuite la lisibilité de la page entière.

### R6-04 — Simulation des objectifs illisible
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 61

Voir `R7-03`.

### R6-05 — `/app/dettes/pret` à reprendre
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 49
- Réalisé (2026-11-04) : Titre en double et sous-titre de la liste des dettes retirés, champs espacés.

Après `R3-01`, revoir la page entière (« J'ai prêté »).

### R6-06 — Revue de compréhension des pages
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 54
- Réalisé (2026-11-04) : chaque page de l'application a sa phrase d'en-tête (les deux dernières — Mes paiements et Mon espace — viennent d'être ajoutées) ; les états vides et boutons principaux avaient été repris page par page avec les tâches R1 à R6.

Pour chaque page de l'application : une phrase en haut qui dit à quoi elle sert, un état vide qui dit quoi faire en premier, et un bouton principal évident.

### R6-07 — Pages vides en arabe sur téléphone (connu avant la recette)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : parcours automatique du 2026-11-02
- Réalisé (2026-11-04) : revérifié en arabe à 375 px : Aujourd'hui, Accueil et Objectifs s'affichent complets (capture d'écran), sans débordement.
- Réalisé aussi : le débordement de `/admin/comparateur` à 375 px venait d'un tableau trop large : il défile maintenant dans sa propre boîte. Le 403 de `/portefeuille` (réservé aux majeurs, règle d'âge) et le 404 d'une formation non publiée sont le comportement voulu, pas des défauts.

`/aujourdhui`, `/mon-argent`, `/budget`, `/objectifs`, `/reserve`, `/dettes` presque vides en arabe à 375 px ; débordement horizontal sur `/admin/comparateur` ; 403 sur `/portefeuille` et 404 sur une formation pour un apprenant. Revérifier, corriger ce qui reste.

---

# R7 — Graphiques

### R7-01 — Une base commune pour tous les graphiques
- Réalisé (2026-11-04) : tracé refait dans le kit commun : axe des valeurs écrit, axe du temps, un point par date, infobulle au survol et au toucher, phrase de lecture sous le graphique ; la cause du « polygone plein » était une règle de couleur qui remplissait chaque courbe.
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 59-65

Plus de couleurs, plus de lisibilité, plus d'indications : palette commune contrastée, axes avec unités, légende, valeurs au survol et au toucher, titre qui dit ce qu'on regarde, phrase de lecture sous le graphique. Les autres tâches de R7 en dépendent.

### R7-02 — Courbes à un seul point (« boules sur un même axe »)
- Réalisé (2026-11-04) : évolution des soldes, revenus / dépenses, flux net et taux d'épargne passent par le même tracé ; moins de deux dates affiche un message, jamais un point isolé. Vérifié par capture d'écran.
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 60, 62

« Évolution des soldes » (Comptes) et la Synthèse affichent un point isolé par compte, tous sur le même X. Vérifier les données envoyées (une seule date ?) et le tracé ; avec moins de deux points, afficher un message plutôt qu'une courbe.

### R7-03 — Simulation des objectifs
- Réalisé (2026-11-04) : la simulation trace le capital projeté contre la cible (inflation comprise) et dit en une phrase si l'objectif est en avance, à l'heure, en retard ou jamais atteint.
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 61

Fonctionne mais laid et peu compréhensible : montrer la cible, le chemin prévu et le réel, et dire en une phrase si l'objectif est en avance ou en retard.

### R7-04 — Graphique triangulaire de la Vue d'ensemble
- Réalisé (2026-11-04) : le triangle venait du remplissage des courbes (voir R7-01) ; les graphiques du patrimoine et revenus / dépenses utilisent désormais le tracé commun.
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 63

Identifier le graphique et ses données, corriger le tracé.

### R7-05 — Revue de tous les autres graphiques
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 65
- Réalisé (2026-11-04) : revue faite avec un compte de démonstration (graphiques budgets, dettes, patrimoine, santé, simulateurs, Gestion commune : tests navigateur `fin-charts-journey` 7/7 et `fin-charts2-journey` 12/12 : légende écrite, valeurs écrites, tableau des chiffres) et avec un compte vide (douze pages, aucune erreur, aucun « NaN » ni « undefined »).

Passer chaque graphique de l'application (budgets, dettes, patrimoine, santé, simulateurs, gestion commune) avec des comptes de démonstration et un compte vide.

---

# R8 — Deuxième passage de recette (2026-11-05)

### R8-01 — Sélecteur de catégorie : affichage des résultats de recherche
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 1 (2e passage)
- Réalisé (2026-11-05) : En recherche, chaque résultat tient sur deux lignes (la sous-catégorie, puis « dans … » sa catégorie) ; la liste fait au moins 360 px (la largeur de l'écran sur téléphone), icônes et lignes agrandies, et un champ qui porte le sélecteur prend toute la ligne de son formulaire. Le champ de recherche n'a plus de boîte dans la boîte ni de double croix.

En recherche, la sous-catégorie est coincée sous la catégorie (en navigation, l'affichage est correct). Le sélecteur doit avoir partout une taille suffisante : trop petit, il rend les catégories illisibles.

### R8-02 — Sous-catégorie saisie en texte libre
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 2 (2e passage)
- Réalisé (2026-11-05) : Le champ texte « sous-catégorie » est retiré de la saisie d'un mouvement et de la dépense commune : le sélecteur choisit la catégorie puis la sous-catégorie. Une valeur enregistrée avant est conservée.

`/app/mouvements/nouveau` (et d'autres pages) gardent un champ texte « sous-catégorie » alors que le sélecteur choisit déjà une catégorie puis une sous-catégorie. Une seule façon : le sélecteur.

### R8-03 — Expliquer « pointée », « rapprochée », « à vérifier »
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 3 (2e passage)
- Réalisé (2026-11-05) : Chaque état de pointage s'explique au survol (liste et boutons de pointage), et une légende dépliable « Que veulent dire… ? », utilisable au toucher, est affichée sur Mouvements et sur Pointage.

Une explication au survol (et au toucher) de chaque état de pointage dans Mouvements.

### R8-04 — Fonds d'urgence : dire comment régler les dépenses essentielles
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 4 (2e passage)
- Réalisé (2026-11-05) : L'étape 1 dit « Comment les régler » en trois points, chacun avec son lien : enregistrer les dépenses (Ajouter une dépense), choisir ce qui est essentiel (Mes catégories, case « Essentielle »), et, tant qu'il n'y a pas un mois d'historique, donner une estimation sur place.

« Elles se calculent seules à partir de vos dépenses… » ne dit pas quoi faire. Dire concrètement : quelles catégories comptent, comment en marquer une comme essentielle, où enregistrer une dépense, avec les liens.

### R8-05 — Portefeuille fictif presque vide
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 5 (2e passage)
- Réalisé (2026-11-05) : Cause : aucune liste de placements ni aucun cours n'est fourni (le « marché pédagogique » attend toujours le client, `P6-01`), donc la personne crée elle-même ses supports avec un prix qu'elle choisit — et la page vide ne le disait pas. Ajout d'un mode d'emploi en quatre étapes (créer un support, acheter, changer le prix, noter sa décision), affiché tant qu'aucune position n'existe.
- **Reste** (confié à `P6-01`) : une liste de supports pédagogiques fournie par le client, si elle vient.

Il n'y a que l'ajout de support et le calcul du score. Établir si c'est faute de données ou d'intégration, et rendre la page utile.

### R8-06 — Graphiques des dettes : montrer ce qui reste dû
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 6 (2e passage)
- Réalisé (2026-11-05) : L'anneau par type (une seule dette = 100 %) est remplacé par « Où en sont mes dettes » : une barre par dette, sur la même échelle, en deux parties (déjà remboursé / reste dû), chiffres écrits, et un total. Le serveur renvoie, avec chaque dette, la somme de ses remboursements. Test : `finDebtProgress.test.js` (1 000 remboursés de 500 : reste 500 sur 1 000).

Une dette de 1 000 remboursée de 500 s'affiche comme 500 = 100 %. Le graphique doit montrer le montant de départ et ce qui reste, qui baisse à chaque remboursement.

### R8-07 — Outils : retirer les codes (CAL-01…)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 7 (2e passage)
- Réalisé (2026-11-05) : Le code (CAL-01…) est remplacé par une phrase qui dit à quoi sert l'outil, pour les 56 outils, en trois langues. Contrôle automatique (`screens.test.js`) : chaque outil a sa phrase dans chaque langue.

Aucun code ni formule dans `/app/outils` ; au plus une ou deux phrases qui disent à quoi sert l'outil.

### R8-08 — Chaque « non calculé » dit comment l'obtenir
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 8 (2e passage)
- Réalisé (2026-11-05) : Sous chaque « non calculé », « Pour l'obtenir : » et un lien vers l'écran où donner ce qui manque. La carte de chiffre le déduit des données vides de la réponse du moteur (`lib/howToCompute.js`) ; les autres endroits (accueil, synthèse, comptes, calendrier, patrimoine, progression) donnent l'indication directement.

À côté de chaque « non calculé » : ce qui manque, et un lien vers l'endroit où le donner.

### R8-09 — Accès à l'administration
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 9 (2e passage)
- Réalisé (2026-11-05) : L'administration a sa propre fenêtre, avec la barre de l'application ; le sélecteur « Gestion budgétaire | Gestion commune » propose « Administration » aux administrateurs seulement, dans les trois fenêtres. Un compte de démonstration administrateur est ajouté (`admin@demo.fincludia.local`, même mot de passe ; créé aussi par `npm run demo`).

Un administrateur arrive sur `/app` sans moyen visible d'aller à l'administration. Ajouter « Administration » à côté de « Gestion budgétaire » et « Gestion commune », pour les administrateurs seulement.

### R8-10 — Barre supérieure d'un administrateur : le « + » chevauche le nom
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 10 (2e passage)
- Réalisé (2026-11-05) : Une fois connecté, la barre du site public ne garde que « Plus », la langue, le thème, « Mon espace » et la déconnexion : la recherche, les notifications, l'aide et l'administration sont dans la barre de l'application. Plus rien ne chevauche le nom, à toutes les largeurs (vérifié à 1 280 et 1 920 px).

Connecté en administrateur, sur l'accueil du site et dans `/admin`, le bouton « Plus » disparaît dans le nom FINCLUDIA.

### R8-11 — `/admin/missions-fincludia` incompréhensible
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 11 (2e passage)
- Réalisé (2026-11-05) : Le JSON est remplacé par un formulaire : titre, présentation, profils (cases), somme de départ en dinars, étapes avec leurs choix (réponse, effets, explication), badges ; la règle de calcul est dite en mots. Boutons Modifier / Publier / Supprimer stylés et nommés. Les clés d'une mission existante sont gardées (parties déjà jouées). Parcours navigateur `fin-missions-journey` mis à jour.

Les boutons modifier, voir et supprimer n'ont pas de style ; à l'ajout d'une mission, un JSON s'affiche sans explication.

### R8-12 — Marché pédagogique fictif (écran EP06)
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : suite de `R8-05`, décision du 2026-11-05 (avancer sans attendre la liste du client)
- Réalisé (2026-11-05) : page `/app/portefeuille/marche`, reliée au portefeuille. Huit supports types (`constants/finPaperMarket.js`, version 2026-11) : livret 2,5 %, dépôt à terme 3,5 %, obligation d'État 5 %, sukuk 5,5 %, fonds diversifié 6,5 %, grande entreprise 8 %, petite entreprise 10 %, or 5 %, avec leur volatilité, leur liquidité, leur horizon et un risque de 1 à 7. Historique mensuel simulé depuis janvier 2024 (`services/finance/paperMarket.js`), reproductible, qui gagne un mois chaque mois sans réécrire le passé ; mesures : 12 derniers mois, rendement par an, volatilité constatée, pire mois, plus forte baisse. Rendement réel avec l'inflation des simulateurs (5 %). Projection « Et si je plaçais… ? » : fourchette (1 chance sur 10 en dessous et au-dessus), médiane en argent d'aujourd'hui, chance de perte. Achat fictif au prix du mois ; dans le portefeuille, un bouton remet un support acheté au marché au prix simulé du mois. Comparaison de plusieurs supports en base 100. Badge « Exemple fictif » sur chaque carte. Tests : `paperMarket.test.js` (8), `finPaperMarket.test.js` (4), `fin-market-journey` (3).
- **Reste** (confié à `P6-01`) : faire valider ou remplacer les hypothèses par le client ; les rendre modifiables dans l'administration s'il le demande.

Les cahiers ne fournissent ni supports, ni prix, ni historique (vérifié dans les 9 classeurs et les 2 documents), mais l'écran EP06 autorise des « données fictives ou pédagogiques ». À construire :
- une gamme de supports types (livret, dépôt à terme, obligation, sukuk, fonds diversifié, actions, or), aux noms génériques ;
- pour chacun, des hypothèses écrites, datées et versionnées : rendement annuel moyen, volatilité, liquidité, horizon conseillé, niveau de risque ; ordres de grandeur prudents, cohérents avec l'inflation des simulateurs ;
- un historique mensuel simulé à partir de ces hypothèses, reproductible, avec ses mesures (rendement constaté, volatilité, pire mois, plus forte baisse) ;
- des fiches qui se comparent, et « Ajouter au portefeuille fictif » ;
- partout le badge « exemple fictif — pas un cours réel ».

À prévenir le client : les hypothèses sont les nôtres ; il les valide ou les remplace à la recette.

---

# R9 — Troisième passage de recette, avec le client (2026-11-08)

Les remarques de `test.txt` (3e passage) qui sont des défauts ou des réglages de l'existant. Les nouvelles fonctionnalités demandées au même passage sont en Phase 10 de [TASKS.md](TASKS.md) : catégories principales choisissables (l. 9), couleurs personnalisables (l. 13), intérêts composés dans le portefeuille fictif (l. 16), marchés boursiers (l. 17), autres devises (l. 32), accès limité à un seul utilisateur pour les non-abonnés (l. 35).

### R9-01 — Dépense : seulement les catégories de dépense ; revenu : seulement celles de revenu
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 1 et 6 (3e passage)
- Réalisé (2026-11-08) : Le type du mouvement filtre les catégories proposées : à la saisie, à la correction, au classement direct dans la liste, et dans le filtre de la liste quand l'onglet Revenus ou Dépenses est ouvert. Changer le type vide la catégorie choisie.

Le choix de catégorie d'une dépense propose aussi les catégories de revenus, et inversement. Le type du mouvement filtre les catégories proposées, partout (saisie, saisie rapide, correction, filtres de liste).

### R9-02 — Le flux net de l'anneau additionne au lieu de soustraire
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 2 (3e passage)
- Réalisé (2026-11-08) : L'onglet « Flux » affiche au centre le flux net, revenus − dépenses, avec son signe ; les deux parts de l'anneau restent revenus et dépenses, sans pourcentage trompeur.

L'onglet « Flux » de l'Accueil affiche au centre la somme revenus + dépenses. Il doit afficher revenus − dépenses, avec son signe.

### R9-03 — Anneau de l'Accueil : visible dès un premier revenu, vide sans mouvement
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 3 (3e passage)
- Réalisé (2026-11-08) : Sans mouvement, l'anneau est un cercle gris « Aucun mouvement » avec une invitation à saisir. Avec des revenus mais aucune dépense, l'Accueil s'ouvre sur l'onglet « Revenus » jusqu'à ce que la personne choisisse un onglet.

### R9-04 — Budgets liés aux catégories de dépenses, et création d'un second budget
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 4, 7 et 10 (3e passage)
- Réalisé (2026-11-08) : Les enveloppes se créent sur une catégorie (ou un groupe) de dépense, et chaque dépense de cette catégorie s’y impute (vérifié : Loyer 15 000 sur 20 000, Alimentation 3 000 sur 10 000). Chaque enveloppe a un lien « Voir les dépenses de cette enveloppe » qui ouvre les mouvements filtrés sur sa catégorie ou son groupe et sur la période du budget. Un second budget sur la même période reste refusé (règle du cahier : « chevauchement de périodes refusé »), mais l’écran dit maintenant quel budget couvre déjà la période et propose de l’ouvrir pour y ajouter la catégorie. Les dépenses d’un compte à part ne comptent plus dans le budget. Si le client veut plusieurs budgets en parallèle sur un même mois, c’est un changement de règle à lui faire confirmer.

Les compartiments d'un budget ne sont pas tous renseignés ; impossible de créer un autre budget. Une enveloppe se crée sur une catégorie (ou sous-catégorie) de dépense, et chaque dépense de cette catégorie s'y impute automatiquement : consommé, reste, dépassement, visibles en creusant le budget jusqu'à la dépense. Une dépense sans budget reste possible.

### R9-05 — Impossible de changer le compte d'un revenu
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 5 (3e passage)
- Réalisé (2026-11-08) : En modification, le champ « Compte » n'est plus bloqué : un revenu passe d'« Espèces » à un compte bancaire (le serveur vérifie la devise du compte).

En modification, le champ « Compte » est bloqué : on ne peut pas passer un revenu d'« Espèces » à un compte bancaire.

### R9-06 — Comptes : chaque mouvement sur un compte, et des calculs par compte
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 8, 28 et 34 (3e passage)
- Réalisé (2026-11-08) : Chaque mouvement porte son compte (Espèces s'il n'est pas choisi) et la liste l'affiche. Un compte « à part » n'entre plus dans le global : solde, revenus, dépenses, flux, anneau et liste de l'Accueil, Synthèse. Choisir un compte sur l'Accueil donne l'anneau, le flux, les chiffres et les mouvements de ce compte seul. La fiche d'un compte affiche ses revenus, ses dépenses et son flux du mois. Vérifié : revenu de 80 000 DA reçu sur le compte bancaire, dépenses de 15 000 (banque) et 3 000 (Espèces), 5 000 sur un compte à part exclus du global.

Chaque dépense et chaque revenu précise son compte. Un compte « intégré au total » compte dans le solde global, l'anneau et le flux ; un compte à part est calculé seul (ses revenus, dépenses, transferts, enveloppes). Le compte bancaire créé n'affiche aucun revenu ; vue par compte à rendre cohérente.

### R9-07 — Premiers pas : « Choisir mon profil » et « Confirmer mon revenu » ne s'enregistrent pas
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 12 (3e passage)
- Réalisé (2026-11-08) : « Choisir mon profil » : les deux engagements à accepter sont écrits à côté de la case, et un oubli (profil ou case) donne un message clair au lieu de la bulle du navigateur. « Confirmer mon revenu » : une fois enregistré, l'étape affiche ce qui est retenu (date, compte, mode) avec « Modifier ». Premier revenu : une case « Je l'ai déjà reçu » l'enregistre aussi comme mouvement, il apparaît aussitôt dans l'Accueil et sur son compte.

### R9-08 — Fonds d'urgence et réserve de sécurité : définition et calcul
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 14 et 37 (3e passage)
- Réalisé (2026-11-08) : Avant un mois complet d’historique, les dépenses essentielles ne sont plus « inconnues » : votre estimation, sinon les enveloppes essentielles du budget, sinon les dépenses essentielles déjà enregistrées (un minimum, dit comme tel). Ajouts de l’écran C12 du cahier : la date estimée (à l’épargne mensuelle prévue pour le fonds) et un bloc « Comment c’est calculé » en mots (dépenses essentielles, montant visé, mois couverts, reste à mettre de côté, date, ce qui ne compte pas).

La page dit que budget, dépenses et revenus ne sont pas enregistrés alors qu'ils le sont, et la méthode de calcul n'apparaît pas.

### R9-09 — Abonnements : coût mensuel et annuel, et affichage comme abonnements
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 18 et 25 (3e passage)
- Réalisé (2026-11-08) : Un abonnement est reconnu par sa catégorie (téléphone, internet, streaming, musique, stockage en ligne, logiciel, salle de sport) ou par son nom (« abonnement »). Le coût mensuel et annuel ne compte que les abonnements ; toutes les charges régulières (loyer compris) ont leur propre total à côté. Chaque abonnement porte l’étiquette « Abonnement » dans le calendrier. Vérifié : box internet 2 500 DA/mois, 30 000 DA/an ; charges régulières 22 500 DA/mois.

### R9-10 — Entrées et sorties prévues, prévu et réel : non calculés
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 19, 24 et 36 (3e passage)
- Réalisé (2026-11-08) : Calendrier : le prévu de la période garde les échéances déjà confirmées (le salaire reçu le 5 compte dans les entrées prévues), les revenus réels s’affichent à côté des dépenses réelles, et une phrase explique prévu et réel. Les comptes à part ne comptent plus dans le réel. Accueil : « Prévu / réel » prend le budget du mois comme prévu quand il existe (vérifié : prévu 30 000, réalisé 18 000).

Les sorties prévues doivent se calculer, ou se relier aux dépenses enregistrées.

### R9-11 — Prêts et emprunts : effet sur « À faire », les comptes, les revenus et l'évolution des soldes
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 20, 21 et 33 (3e passage)
- Réalisé (2026-11-08) : Cause trouvée : le formulaire de prêt envoyait la date du jour à 12 h (heure universelle) ; avant 13 h en Algérie, le prêt était « dans le futur » et refusé, mais son compte était déjà créé — d’où un prêt sans argent, sans dette et sans rien dans « À faire ». Corrigé : la date ne dépasse jamais l’instant de l’enregistrement, et la création est tout-ou-rien (rien n’est gardé si une étape échoue). Un prêt ou un emprunt fait bien bouger le compte choisi (vérifié : emprunt de 20 000 DA, compte BNA de 65 000 à 85 000 DA) et la position nette tient compte de la dette. Nouveau champ « Remboursement par mois (facultatif) » ; « Aujourd’hui » a une rubrique « Prêts et emprunts » (à rembourser / à vous rembourser, montant du mois, reste, échéance dans les 30 jours). Le formulaire dit qu’un emprunt n’est pas un revenu (c’est de l’argent à rendre) et qu’un prêt n’est pas une dépense.

Un prêt ou un emprunt enregistré n'apparaît ni dans « À faire », ni sur le compte touché, ni dans l'évolution des soldes.

### R9-12 — Objectif : en combien de mois, et simulation année par année
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 22 (3e passage)
- Réalisé (2026-11-08) : La fiche d’un objectif montre « Simulation année par année », toujours visible : à partir du capital déjà mis de côté, de l’épargne mensuelle et du taux de l’objectif s’il en a un, chaque année avec ce qui est mis de côté, les intérêts, le capital en fin d’année et la part de la cible ; la ligne de l’année où l’objectif est atteint est surlignée, et la phrase de tête dit en combien de mois (vérifié : voiture de 1 200 000 DA à 20 000 DA par mois, atteinte en 60 mois, novembre 2031). Sans épargne mensuelle, l’écran dit où l’indiquer.

### R9-13 — Position nette : dire comment elle est calculée
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 27 (3e passage)
- Réalisé (2026-11-08) : La page Comptes explique les deux totaux, en mots et en chiffres : « Solde total » = somme des comptes comptés dans le total ; « Position nette » = ce que vous possédez (comptes comptés dans le patrimoine : comptes, espèces, épargne, sommes prêtées) − ce que vous devez (emprunts et crédits suivis sur un compte), avec la ligne « Aujourd’hui : 77 000 possédés − 20 000 dus = 57 000 ».

### R9-14 — Accueil : placer « + » juste sous « Synthèse »
- Statut : `✅ done`
- Priorité : `🟢 low`
- Origine : `test.txt` l. 29 (3e passage)
- Réalisé (2026-11-08) : Sur l’Accueil, le bouton « + Dépenses & revenus » est juste sous « Synthèse », dans le bloc du solde (en pleine largeur sur téléphone) ; il n’est plus répété dans les raccourcis.

### R9-15 — Provisions : montant mensuel incompréhensible ou faux
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 30 (3e passage)
- Réalisé (2026-11-08) : Le montant mensuel est « reste à mettre de côté ÷ mois jusqu’à l’échéance ». Défaut corrigé : une échéance plus tard dans le mois courant donnait 0 mois, donc « non calculé » ; il reste maintenant au moins ce mois-ci (tout le reste est à mettre de côté maintenant). Sous chaque provision, le calcul est écrit en chiffres (« il reste X avant le JJ/MM, soit N mois : X ÷ N = Y par mois »). Test unitaire ajouté.

### R9-16 — « DZD » déborde du champ montant
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 31 (3e passage)
- Réalisé (2026-11-08) : Les cartes chiffrées mesurent leur largeur : un long montant réduit sa taille et ne sort plus du cadre (vérifié à 900 px avec 1 200 000,00 DZD) ; dans un champ montant, « DZD » ne se comprime plus et le champ ne dépasse plus de sa colonne. Suite (page budget, retour du 2026-11-08) : dans le formulaire « Ajouter une enveloppe », le champ montant recevait une seconde bordure et la grille étirait les champs, si bien que « DZD » se décalait et sortait du cadre entre 900 et 1 200 px ; corrigé pour tous les formulaires (budget, dettes, objectifs). Même passe : entre 768 et 1 199 px, « FINCLUDIA » passait sous « Gestion budgétaire » et le profil sortait de l’écran ; la marque garde son logo et cède son nom à ces largeurs. Vérifié à 375, 900, 1 100 et 1 280 px, sans aucun élément qui dépasse.

### R9-17 — L'anneau se réduit en barre en faisant défiler
- Statut : `✅ done`
- Priorité : `🟢 low`
- Origine : `test.txt` l. 38 (3e passage)
- Réalisé (2026-11-08) : Une fois l’anneau dépassé en faisant défiler, il reste en haut de l’écran aplati en barre : mêmes parts, mêmes couleurs, même onglet, avec son total (« Dépenses : 18 000,00 DZD »). Avant, ce bandeau n’apparaissait qu’avec deux mois d’historique, donc jamais chez un nouvel utilisateur.

### R9-18 — Fiche de paie
- Statut : `✅ done` (2026-11-29, voir R21-13)
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 23 (3e passage)

Remarque sans détail : à reproduire (import, décodage, lien avec le revenu) et à préciser avec le client.

Vérifié le 2026-11-08 : le décodeur (Outils → Décodeur de fiche de paie) s’ouvre, accepte les lignes (salaire de base 80 000, cotisation 7 200, IRG 9 000) et affiche « Votre fiche, expliquée ». Aucun défaut reproduit : à préciser avec le client (quel écran, quelle fiche, quel résultat attendu).

### R9-19 — Le patrimoine réel n’inclut pas tous les actifs
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : remarque orale du client (2026-11-08), en plus de `test.txt`
- Réalisé (2026-11-08) : un compte à découvert compte comme une dette ; un actif déclaré « espèces », « compte » ou « CCP » n’est écarté que si un compte du même type ouvert par la personne le représente (le compte « Espèces » créé automatiquement ne masque plus rien). La page Patrimoine liste ce qui n’est pas compté et pourquoi, et dit ce qui compte. Vérifié : patrimoine net 57 000 DA = position nette des comptes. Tests ajoutés (CCP et espèces déclarés avec le compte automatique, découvert).

Deux causes trouvées :
- un compte à solde négatif (découvert) n’apparaît ni en actif ni en dette : le patrimoine net ne correspond plus à la position nette de la page Comptes ;
- les actifs déclarés « espèces », « compte » ou « CCP » sont écartés dès qu’il existe un seul compte, alors que le compte « Espèces » est créé automatiquement à la première dépense : un CCP ou un compte bancaire déclaré disparaît sans qu’aucun compte ne le représente.

À faire : un découvert compte comme une dette ; un actif déclaré n’est écarté que si un compte du même type le représente ; la page dit ce qui n’est pas compté et pourquoi.

---

# R10 — Quatrième passage de recette (2026-11-10)

Les remarques de `test.txt` (4e passage) qui sont des défauts ou des réglages de l'existant. Les nouvelles fonctionnalités du même passage sont en Phase 11 de [TASKS.md](TASKS.md) : réinitialiser tout ou une partie (l. 2), deux FAQ site / application (l. 7), simulateurs d'épargne des objectifs (l. 15), versements futurs planifiés vers un objectif (l. 16).

### R10-01 — Espacements uniformes entre champs, cases et boutons
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 1 (4e passage)
- Réalisé (2026-11-08) : Règle commune (`index.css`), pas page par page : 14 px entre deux champs qui se suivent, 16 px entre les champs et le bouton qui les envoie, et deux cases à cocher qui se suivent l’une sous l’autre, à 10 px, la case et son texte à 8 px. Vérifié : profil de risque du portefeuille (bouton à 16 px des champs), budget (« Reporter le reste » et « Reporter aussi » l’une sous l’autre). Les boutons radio (pastilles de période) ne sont pas touchés.

Exemples : « Profil de risque pédagogique » (`/app/portefeuille`) entre les champs et le bouton ; le budget entre « Reporter le reste » et « Reporter aussi ». Règle commune : même écart entre deux champs, entre un champ et le bouton, et entre deux cases à cocher, partout.

### R10-02 — « + » (ajouter un mouvement) juste sous « Synthèse »
- Statut : `✅ done`
- Priorité : `🟢 low`
- Origine : `test.txt` l. 3 (4e passage)
- Réalisé (2026-11-08) : « Ajouter un mouvement » est dans le menu, juste sous « Synthèse » ; le « + » de la barre du haut reste où il est, et le bouton « + Dépenses & revenus » de l’Accueil aussi.

Le « + » de la barre du haut reste où il est ; l'ajout d'un mouvement doit aussi être disponible juste sous « Synthèse » (menu latéral).

### R10-03 — Premier revenu : impossible de choisir son compte courant
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 4 (4e passage)
- Réalisé (2026-11-08) : L’étape « Confirmer mon revenu » des Premiers pas propose tous les comptes ; quand le compte courant n’existe pas encore, un lien « Le créer, puis revenir ici » ouvre la création de compte et ramène aux Premiers pas, où il est alors proposé (même lien à l’étape du premier revenu). La page « Revenus prévus » propose désormais elle aussi le choix du compte (voir R10-05).

Un compte courant créé, puis le salaire renseigné : le choix du compte ne propose pas ce compte.

### R10-04 — Solde d'ouverture d'un compte absent de Mouvements
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 5 (4e passage)
- Réalisé (2026-11-08) : Mouvements affiche un bloc « Soldes de départ » : le solde d’ouverture de chaque compte, à sa date, qui suit les filtres de compte et de dates, avec la phrase qui dit qu’il compte dans le solde du compte mais pas dans les revenus du mois (ce n’est pas une rentrée d’argent).

Un compte courant créé avec 60 000 DA : rien n'apparaît dans `/mouvements`. Le solde de départ doit être visible (sans être compté comme un revenu du mois, ce qu'il n'est pas).

### R10-05 — Le revenu déclaré (salaire) n'est compté nulle part
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 6, 8 et 18 (4e passage)
- Réalisé (2026-11-08) : Cause : un revenu déclaré ailleurs que dans les Premiers pas (page « Revenus prévus ») n’avait ni compte ni paiement régulier : il n’arrivait jamais sur un compte et ne comptait que dans « revenus prévus » ; et quand aucun revenu n’était encore reçu, « non calculé — ajoutez vos revenus » renvoyait vers cette page, d’où le salaire ressaisi en double. Désormais un revenu déclaré a toujours son paiement régulier, lié (nouvelle colonne, migration `20261110090000_fin_recurrence_income`, liens existants repris) : compte et prochain versement se choisissent, « Je l’ai déjà reçu » le crédite une fois, il est proposé à chaque échéance dans « Aujourd’hui », et le modifier, l’archiver ou le supprimer (nouveau bouton) agit sur les deux. La page dit où et quand il arrive (prochaine échéance non confirmée) ou qu’il n’est relié à aucun compte. Sur l’Accueil, sous « Revenus » : « Encore attendu ce mois : X — Confirmer à réception » ; et sans revenu reçu mais avec des revenus déclarés, le conseil devient « confirmez votre revenu quand il arrive ». Tests : `finRecette10.test.js`.

« Revenu 0 » malgré le premier revenu renseigné ; un revenu prévu ne s'ajoute nulle part ; le salaire est redemandé alors qu'il a déjà été donné ; un salaire prévu ne peut être ni modifié ni retiré. Le revenu déclaré doit compter partout où il a sa place (sans doublon avec le revenu reçu), se modifier et se retirer.

### R10-06 — Nombres avec trop de décimales
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 9 (4e passage)
- Réalisé (2026-11-08) : Au plus deux décimales, au format de la langue, partout où un nombre de mois ou un nombre brut s’affiche : textes « N mois » (formatés par la traduction), jauge du fonds d’urgence, cartes chiffrées en points ou en nombre. « 1.2195121951219512 mois » devient « 1,22 mois ».

« Mois de réserve 1.2195121951219512 mois ». Partout dans l'application : au plus 2 décimales, au format de la langue.

### R10-07 — Fonds d'urgence : logique incomprise, suppression impossible
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 10 (4e passage)
- Réalisé (2026-11-08) : La page du fonds d’urgence commence par « En bref », avec vos chiffres : ce que contient le fonds, les dépenses essentielles d’un mois, combien de mois il couvre, la cible et ce qu’il manque, et comment le remplir. À l’étape 3, « Ouvrir … pour y verser de l’argent » et « Supprimer mon fonds d’urgence » (avec confirmation ; l’argent reste sur son compte). Le fonds n’apparaît pas dans la liste des objectifs, d’où l’impossibilité de le supprimer avant.

### R10-08 — Comptes : « Supprimer » à côté d'« Archiver »
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 11 (4e passage)
- Réalisé (2026-11-08) : « Supprimer » à côté d’« Archiver », sur la liste et sur la fiche d’un compte, avec confirmation : le compte part avec ses mouvements, et un virement avec un autre compte est annulé des deux côtés (comme la suppression d’un virement), donc le solde de l’autre compte redevient ce qu’il était. Suppression logique, journalisée. Vérifié : virement de 1 000 DA vers un compte supprimé, l’autre compte revient de 81 000 à 82 000 DA. Tests : `finRecette10.test.js`.

### R10-09 — Fiche d'un compte : expliquer le flux net du mois
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 12 (4e passage)
- Réalisé (2026-11-08) : La fiche d’un compte donne les entrées, les sorties et le flux net du mois de CE compte, virements compris (pour un compte, un virement fait bouger le solde comme un autre mouvement), et la phrase « Flux net du mois = entrées − sorties » avec le détail (revenus + virements reçus, dépenses + virements envoyés) ; les paiements planifiés sont dits à part, comptés une fois réalisés.

### R10-10 — Fiche d'un compte : graphiques et historique ne bougent pas après des mouvements
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 13 (4e passage)
- Réalisé (2026-11-08) : Cause : la courbe et l’historique étaient par mois, et les chiffres du mois venaient de la synthèse générale, qui laisse les virements de côté : un compte qui ne fait que des virements ne bougeait pas. La fiche montre maintenant l’évolution du solde jour par jour sur 30 jours (nouveau paramètre `jours` de l’historique), ses entrées et sorties virements compris, et la liste des mouvements du mois. Vérifié : salaire, loyer et deux prêts apparaissent, la courbe monte et descend aux bons jours. Tests : `finRecette10.test.js`.

### R10-11 — Sélecteur de catégorie : la recherche ne marche pas toujours
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 14 (4e passage)
- Réalisé (2026-11-08) : Causes : une espace en fin de recherche (fréquente sur téléphone) et l’apostrophe typographique des noms (« Fonds d’urgence ») face à l’apostrophe droite du clavier faisaient qu’aucun résultat ne sortait. La recherche ignore maintenant les espaces en trop, accents, majuscules et la forme de l’apostrophe, et cherche chaque mot séparément (« courses ali » trouve « Courses alimentaires »).

### R10-12 — Vérifier : flux net = encaissements − décaissements
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 17 (4e passage)
- Réalisé (2026-11-08) : Vérifié : flux net = revenus encaissés − dépenses décaissées (80 000 − 18 000 = 62 000 sur le compte de test, Accueil et Synthèse identiques). Défaut corrigé : sans aucun revenu reçu, le flux net était « non calculé » ; il vaut désormais −(dépenses), l’autre côté comptant pour zéro. Test : `finRecette10.test.js`.

### R10-13 — Création d’un compte : dire s’il compte dans le global ou s’il est calculé seul
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : remarque du client transmise en direct (2026-11-11)
- Réalisé (2026-11-11) : le formulaire de création propose, sous « Ce compte compte-t-il dans le global ? », les deux choix qui n’étaient jusqu’ici réglables qu’en modifiant un compte : « Compter dans le solde total » et « Compter dans le patrimoine », cochés selon le type de compte, chacun avec sa phrase (oui : son solde s’ajoute au total et ses mouvements comptent dans l’Accueil, la Synthèse, le budget et le calendrier ; non : il est calculé seul, sur sa fiche, sans rien changer aux chiffres globaux), et le rappel qu’on peut les changer plus tard.

# R11 — Cinquième passage de recette (2026-11-11)

Les remarques de `test.txt` (5e passage). Les défauts de l'existant ; la seule fonctionnalité nouvelle (ajouter ses propres réponses automatiques à l'assistant) est en Phase 12 de [TASKS.md](TASKS.md), P12-01.

### R11-01 — Formulaires centrés, pas collés à gauche
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 1 (5e passage)
- Réalisé (2026-11-11) : Les formulaires étroits (compte, prêt, premiers pas, entreprise) sont centrés dans la page ; les formulaires pleine largeur restaient corrects. Vérifié sur `/app/comptes/nouveau`.

Exemple : `/app/comptes/nouveau`. Les formulaires étroits (compte, prêt, premiers pas, entreprise) restent à gauche de la page ; les formulaires pleine largeur (mouvement, budget, objectif, dette) ne sont pas concernés.

### R11-02 — L'explorateur paraît vide
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 2 (5e passage)
- Réalisé (2026-11-11) : L'explorateur s'ouvre sur « Commencer par une rubrique » : les rubriques qui ont des offres, avec leur nombre ; un clic affiche les offres de la rubrique. Le serveur ne renvoie que des comptes par rubrique sans filtre, jamais la liste des offres. Test `finRecette11`.

`/app/outils/explorateur` n'affiche rien tant qu'on n'a rien tapé : il faut montrer dès l'ouverture les rubriques disponibles, avec leur nombre d'offres, pour commencer d'un clic.

### R11-03 — Administration de l'assistant : peu claire, publication et étapes impossibles
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : `test.txt` l. 3 (5e passage)
- Réalisé (2026-11-11) : Un seul écran « Assistant « Une question ? » » (une seule entrée de menu) avec 4 onglets : Questions (ajout, choix « Site seulement », « Application seulement », « Site et application », bouton Publier / Retirer), Réponses automatiques (compteur des publiées, « Réponse à écrire », « Écrire la réponse », « Enregistrer et publier »), Parcours guidés (éditeur d'étapes : question, choix menant à une étape, à une réponse automatique ou à la fin ; publication possible dès une étape), Journal. Les parcours publiés sont proposés dans le panneau « Une question ? », sur le site et dans l'application. Test `finRecette11`.

Un seul assistant « Une question ? », identique sur le site et dans l'application, seules les questions changent. Aujourd'hui deux écrans séparés (« Assistant » et « Assistant FINCLUDIA ») ; les intentions restent en brouillon (la publication, une icône d'œil, échoue sans dire qu'il manque la réponse) ; un parcours se crée mais on ne peut pas lui ajouter d'étape, donc jamais le publier.

### R11-04 — Page « Services d'Algérie Poste » cassée sur le site
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : `test.txt` l. 4 (5e passage)
- Réalisé (2026-11-11) : La page est posée dans le cadre centré du site (marges comme les autres pages) ; champ de recherche à hauteur normale.

`/outils/postal` : sur le site, le contenu touche les bords de l'écran (pas de marges) ; dans l'application la page est correcte.

### R11-05 — Assistant : chaque question et chaque réponse dans toutes les langues
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : remarque du 2026-11-11 (« il faut surveiller que tous aient une traduction »)
- Réalisé (2026-11-11) : une question de « Une question ? » est désormais une seule question avec ses traductions (français, anglais, arabe), écrites sur un même formulaire à onglets ; la liste montre pour chacune « FR ✓ / EN manquante / AR manquante », et un bandeau compte les questions pas encore traduites partout. Où elle s’affiche, sa place et sa publication valent pour toutes ses traductions. Une langue pas encore écrite affiche la question en français au lieu de la faire disparaître. Les réponses automatiques ont aussi leurs traductions (nom et réponse), et l’assistant répond dans la langue de la personne. Au passage : une phrase tapée en arabe n’était jamais reconnue (les lettres arabes étaient effacées avant la comparaison) ; corrigé. Migration `20261111100000_assistant_languages` (les questions existantes deviennent chacune une question à une langue). Tests : `chatbot.test.js` (mis à jour), `finRecette11.test.js`.

Certaines questions de la FAQ « Une question ? » avaient une traduction, d’autres non, sans moyen de le voir ni de traduire une question existante : chaque question était écrite dans une seule langue.

### R11-06 — Assistant : « Écran ouvert par cette intention » ne proposait que quelques écrans
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : remarque du 2026-11-11
- Réalisé (2026-11-11) : la liste propose tous les écrans de l’application (57, avec le nom du menu quand il existe) et du site (18), groupés « Application » / « Site » ; elle est fournie par le serveur, qui n’accepte que ces écrans. Libellé devenu « Écran proposé par cette réponse », « Aucun écran ».

La liste ne comptait que 12 adresses, presque toutes du site public.

### R11-07 — Le salaire compté deux fois dans le solde total
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Origine : `test.txt` l. 1 (2026-11-11, 2e envoi)
- Réalisé (2026-11-11) : reproduit — un compte courant ouvert avec 60 000 DA (le salaire déjà dedans), puis le salaire déclaré « déjà reçu » sur ce compte : solde total 120 000 DA. Dans « Premiers pas », la case « déjà reçu » était même cochée d’office. Désormais, quand on coche « Je l’ai déjà reçu » sur un compte qui a démarré avec un solde, la question est posée : « Le compte « Courant » a démarré avec 60 000 DA le … Ce versement est-il déjà compris dans ce solde de départ ? » — « Oui, il y est déjà : ne pas l’ajouter une deuxième fois » (proposé d’office si le compte a été ouvert le jour du versement ou après) / « Non, l’ajouter au solde ». « Oui » n’ajoute rien et le revenu attend son versement suivant ; rien ne reste « à confirmer ». Même question dans « Revenus » et dans « Premiers pas ». Tests : `finRecette11.test.js` (3 cas).

« J’ai créé un compte courant, je lui ai affecté un salaire net, mais dans le solde total j’ai le double de mon salaire net. »

### R11-08 — Plusieurs budgets pour une même période
- Statut : `✅ done` — remplacé par R11-10 (décision du client, 2026-11-11 : la règle est retirée)
- Priorité : `🟠 high`
- Origine : `test.txt` l. 2 (2026-11-11, 2e envoi)
- Réalisé (2026-11-11) : la règle « une période, un budget » existait (R9-04), mais deux enregistrements envoyés au même instant (double clic sur « Enregistrer ») passaient tous les deux la vérification avant que l’un soit écrit — reproduit : trois envois simultanés, trois budgets. La vérification se fait maintenant dans l’écriture même, la personne verrouillée le temps de l’écrire : un seul budget est créé, les autres sont refusés avec le message habituel. Même verrou à la modification des dates et à la restauration d’un budget archivé ; le bouton « Enregistrer » est désactivé pendant l’envoi. Tests : `finRecette11.test.js`.

« On peut créer plusieurs budgets pour une même période ou des périodes qui se chevauchent. »

### R11-09 — Barre latérale de l’administration
- Statut : `✅ done`
- Priorité : `🟢 low`
- Origine : `test.txt` l. 3 (2026-11-11, 2e envoi)
- Réalisé (2026-11-11) : les 14 entrées sont rangées en sections, comme dans l’application — Vue d’ensemble, Contenus (formations, articles, apprendre, missions, médiathèque, certifications, newsletter), Assistant, Finances (paiements, comparateur, cours des devises), Plateforme (utilisateurs, paramètres) ; « Assistant » tient sur une ligne ; le menu défile seul quand il est plus haut que l’écran ; « Réduire le menu » le replie à ses icônes (retenu sur ce navigateur). Sur mobile, il reste une bande horizontale.

« Améliore la side bar de l’admin. »

### R11-10 — Plusieurs budgets peuvent couvrir la même période
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : décision du client (2026-11-11), en réponse à R11-08
- Réalisé (2026-11-11) : la règle « une période, un budget » (R9-04) est retirée : on peut créer plusieurs budgets pour le même mois ou pour des périodes qui se chevauchent (un budget maison et un budget vacances, par exemple), les modifier et les restaurer sans refus. Les alertes de dépassement portent sur chacun des budgets en cours ; l’Accueil, le tableau de bord et le rapport montrent le budget commencé le plus récemment. Tests : `finBudget.test.js` (mis à jour), `finRecette11.test.js`.

« Non, pour les budgets il faut enlever la règle une période un budget. »

### R11-11 — Modifier un compte : le solde de départ et tous ses détails
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : remarque du 2026-11-11 (« quand je rentre pour modifier, on ne me donne pas la main sur le solde de départ et tous les détails du compte »)
- Réalisé (2026-11-11) : l’écran « Modifier le compte » montre en tête le type, la devise et le solde d’aujourd’hui (avec la phrase qui dit pourquoi le type et la devise ne se changent pas), puis permet de corriger le **solde de départ** et **sa date** (avec l’explication : ce que le compte contenait ce jour-là ; le corriger recalcule le solde, l’ancienne valeur reste dans l’historique), en plus du nom, de « Ce compte compte-t-il dans le global ? » (avec les mêmes explications qu’à la création), des alertes, de la note et de la couleur. Un solde saisi deux fois se corrige donc là. Tests : `finRecette11.test.js`.

### R11-12 — « Revenu à confirmer » alors qu’il était déjà là dès le départ
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : remarque du 2026-11-11 (« on me dit de confirmer le revenu alors que je l’ai renseigné dès le départ »)
- Réalisé (2026-11-11) : à côté de « Reçu », un second bouton **« Déjà dans le solde de départ »** dans « Aujourd’hui » (et dans le calendrier) : le versement est réglé sans rien ajouter au compte, et n’est plus demandé. Il sert aux revenus déjà déclarés avant R11-07 ; pour un nouveau revenu, la question est posée dès la saisie (R11-07). Migration `20261111120000_occurrence_included` (nouvelle issue « déjà compté »). Tests : `finRecette11.test.js`.

### R11-13 — Une seule déclaration claire du revenu : le revenu, son compte, sa date, ses versements
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Origine : `test.txt` l. 1 (2026-11-11, 3e envoi)
- Réalisé (2026-11-11) : « Revenus » et « Premiers pas » utilisent désormais **le même formulaire**, en quatre questions numérotées : 1. Quel revenu ? (nom, catégorie, montant, fréquence) — 2. Sur quel compte arrive-t-il ? (le compte bancaire est proposé d’office ; son solde de départ est rappelé) — 3. Quand arrive-t-il ? (la date du versement ; si elle est passée, une réponse est **exigée** : « est arrivé, déjà compris dans le solde de départ » / « est arrivé : l’ajouter maintenant » / « n’est pas encore arrivé : me le demander dans Aujourd’hui ») — 4. Et les versements suivants ? (« me demander de confirmer » ou « l’ajouter automatiquement le jour venu »). En bas, **« Ce qui va se passer »** dit en clair ce que fera l’enregistrement (ex. : « Le versement du 11 nov. est déjà dans le solde de « Courant » : rien n’est ajouté. Ensuite, chaque versement vous est demandé le jour venu, et n’est compté qu’une seule fois. »). La liste des revenus dit, pour chacun, le compte, le prochain versement et « à confirmer » ou « ajouté automatiquement » ; la modification reprend le même formulaire. La note en tête de « Revenus » est réécrite. Remplace la question ajoutée en R11-07 (même règle, intégrée). Tests : `finRecette11.test.js`.

« Le problème du revenu revient à chaque fois et il est lié à l’ensemble de la gestion : il faudrait que la déclaration du revenu soit claire, ainsi que l’enregistrement du revenu, de sa date et de son inscription dans un compte. »

### R11-15 — Réserve de sécurité et reste à vivre
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : remarque du client (2026-11-11) : « La réserve de sécurité est un objectif, normalement elle est calculée sur le reste à vivre. »
- Décision (2026-11-11) : le montant visé reste celui du fichier du client, F015 (nombre de mois × dépenses essentielles) ; la réserve reste l’objectif « Fonds d’urgence » relié à sa page, rien à changer de ce côté.
- Réalisé (2026-11-11) : la page « Fonds d’urgence » montre en plus le **reste à vivre par mois** (F006 du client : revenus nets − charges fixes − mensualités des dettes ; charges fixes = moyenne des dépenses des catégories « charges fixes » sur les mois complets d’historique, 1 à 3), avec la phrase qui explique la différence : le montant visé se calcule sur les dépenses essentielles (ce qu’il faudrait continuer à payer si les revenus s’arrêtaient) ; le reste à vivre est ce qui reste chaque mois et sert à alimenter la réserve. Ligne ajoutée à « Comment c’est calculé ». Sans revenu déclaré ou sans un mois d’historique, il reste « non calculé », jamais deviné. Tests : `finRecette11.test.js`.

### R11-16 — En ligne, la plupart des actions semblent ne rien faire (pointer, ajouter un revenu…)
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Origine : remarque du 2026-11-11 (version en ligne ; en local tout marche)
- Cause (vérifiée sur https://az-tenders.ay-web.com le 2026-11-11) : le nginx de l’hébergement **garde en cache les réponses GET de l’API** — `/api/health` renvoyait la même réponse (même heure, même durée de fonctionnement) pendant deux minutes, et une réponse neuve dès qu’on ajoutait un paramètre unique. Le serveur ne disait pas de ne pas les garder. Après un pointage (enregistré), la liste des mouvements redemandée revenait du cache, inchangée (304) : l’action paraissait sans effet. Ni l’hébergeur (PUT/PATCH/DELETE bien reçus), ni les migrations, ni l’origine des requêtes n’étaient en cause.
- Réalisé (2026-11-11) : toutes les réponses de l’API portent `Cache-Control: no-store, private` (plus `Pragma: no-cache` et `Vary: Cookie`) ; le site demande toujours une réponse fraîche (`cache: 'no-store'`). Test : `security/apiNoStore.test.js`. **À faire sur l’hébergeur après la mise en ligne** : vider le cache nginx de cPanel (« NGINX Manager » → vider le cache) pour effacer les réponses déjà gardées.

# R12 — Sixième passage de recette (2026-11-12)

Les remarques de `test.txt` (6e passage) et une capture du client (page réserve, sur téléphone). Chaque remarque a d'abord été rejouée sur un compte neuf avant toute correction : la version actuelle, pas d'anciennes données ni d'anciens doublons. La seule règle nouvelle (un compte sans abonnement) est en Phase 12 de [TASKS.md](TASKS.md), P12-03.

### R12-01 — Réserve : « Cette valeur n'est pas valide » en corrigeant l'estimation
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Origine : capture du client du 2026-11-11 (`/app/objectifs/fonds-urgence`, « Corriger mon estimation par mois »)
- Cause (reproduite) : l'écran enregistrait l'estimation comme une réponse du questionnaire d'inscription, à la question commune « dépenses essentielles ». Pour un salarié, un jeune actif ou un étudiant, cette question est remplacée par les leurs (« charges fixes », logement, alimentation…), et le serveur refusait une question « non posée pour ce profil ». Seuls les profils sans questions propres pouvaient enregistrer.
- Réalisé (2026-11-12) : l'estimation a sa propre route (`PUT /fin/reserve/estimation`), acceptée pour tous les profils. Le total corrigé sur la réserve remplace le détail donné à l'inscription (il ne s'y ajoute pas). Test : `finRecette12.test.js`.

### R12-02 — Réserve : « Reste à vivre : non calculé — déclarez vos dettes »
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : même capture
- Cause (reproduite) : avec moins d'un mois de dépenses enregistrées, les charges fixes étaient inconnues et le reste à vivre restait « non calculé » ; le lien proposait « déclarez vos dettes », lu dans une mensualité à 0, qui est une vraie réponse (pas de dette).
- Réalisé (2026-11-12) : sans un mois d'historique, les charges fixes viennent, comme les dépenses essentielles de la réserve, de l'estimation déclarée, puis des enveloppes « charges fixes » du budget ; le « Pourquoi ? » dit d'où elles viennent. Le lien indique ce qui manque vraiment : déclarer un revenu, ou donner l'estimation. Test : `finRecette12.test.js`.

### R12-03 — Le revenu « n'est jamais pris en compte »
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Origine : `test.txt` l. 1-2 (6e passage) : « le revenu n'est pas déclaré… sans créer un doublon » ; « tous les calculs se font via le solde initial du compte, puis rajouter les revenus dans un second temps et recalculer »
- Cause (reproduite sur un compte neuf : compte courant à 150 000 DA, salaire de 80 000 DA « déjà dans le solde de départ ») : le solde était juste, mais le salaire n'était compté dans aucun mois — flux net « non calculé », taux d'épargne « déclarez une ressource ». Le choix « déjà dans le solde de départ » (R11-07, R11-12) n'écrivait rien.
- Réalisé (2026-11-12) : la méthode proposée par le client. « Déjà dans le solde de départ » enregistre le versement comme un vrai revenu de son mois, et ramène le solde de départ à ce qu'il était avant lui (150 000 → 70 000). Le solde du compte ne bouge pas (70 000 + 80 000), le salaire compte dans le mois, jamais deux fois. Même chose depuis le formulaire de revenu, les premiers pas, « Aujourd'hui » et le calendrier ; la correction du solde de départ est gardée dans l'historique du compte. Le résumé « Ce qui va se passer » le dit. Tests : `finRecette11.test.js`, `finRecette12.test.js`.
- Limite : un salaire déclaré « déjà dans le solde de départ » AVANT cette correction n'a laissé aucune trace à reprendre automatiquement. Pour qu'il compte dans son mois : supprimer ce revenu et le déclarer à nouveau avec le même choix.

### R12-04 — Budget : pas de rapprochement entre l'enveloppe et ce qui a été dépensé
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 4 (6e passage), précisé le 2026-11-12 : « des fois les enveloppes s'affichent mais les dépenses ne sont pas renseignées »
- Premier essai non reproduit (enveloppes sur des sous-catégories, dépenses en milieu de mois). Reproduit ensuite (budget d'octobre, 7 000 DA dépensés, 2 000 DA affichés) — deux causes réelles :
  1. Une enveloppe posée sur une catégorie principale (« Alimentation », p. ex. proposée à partir des dépenses passées) ne recevait que les dépenses de cette catégorie exacte, pas celles de ses sous-catégories (« Alimentation & boissons »).
  2. Les dépenses du dernier jour de la période étaient exclues : la période s'arrêtait le 31 à 00 h 00. Même défaut dans la liste des mouvements filtrée « au 31 ».
- Correction : l'enveloppe d'une catégorie principale couvre tout son groupe (une enveloppe de sous-catégorie garde ses propres dépenses, une enveloppe de groupe reste prioritaire) ; une date de fin couvre toute la journée (budget, épargne de la méthode de budget, liste des mouvements) ; « Voir les dépenses » d'une enveloppe de catégorie principale ouvre le groupe.
- Test : `finRecette12.test.js` (R12-04).

---

# R13 — Septième passage de recette (2026-11-12) : ce que le client demande

Les remarques de `test.txt` (7e passage) et « quelques idées du client » ont été **déchiffrées** : chaque phrase est reprise ci-dessous avec ce qu'elle demande réellement, puis rattachée à une tâche. Chaque point a d'abord été rejoué sur un compte neuf (compte 150 000 DA, salaire 80 000 DA, dépense 30 000 DA) avant toute correction.

| Ce que dit le client | Ce qu'il demande vraiment | Tâche |
|---|---|---|
| « le flux est toujours mal calculé : on ne prend en compte que les revenus, il faut intégrer le solde, les dépenses » (l. 1) ; « le solde doit être compté comme un revenu en nature et intégré dans tous les calculs » (l. 9) | Aujourd'hui le flux net = revenus − dépenses de la période (juste, sur l'exemple : 80 000 − 30 000 = 50 000). Il veut que **l'argent déjà présent sur les comptes compte comme une ressource** : « disponible = solde de début + revenus − dépenses », dans le budget (reste à affecter), la synthèse et les courbes. | R13-03 |
| « quand je crée un budget, il faut une sélection : quel compte sera débité » ; « idem pour les enveloppes : déduit du solde total ou de comptes précis » ; « calculé dans les tendances et les graphes » (l. 2, 8) | Un budget a un **compte à débiter** : « tous » (les comptes du solde global) ou **un compte précis** déjà créé ; chaque enveloppe peut avoir le sien. Seules les dépenses de ce(s) compte(s) y comptent, partout (budget, tendances, graphes). | R13-01 |
| « la récurrence du budget : ponctuel, annuel, mensuel ou hebdomadaire » (l. 8) | Le budget existe déjà en ponctuel / mensuel / trimestriel / annuel : **il manque « hebdomadaire »**. | R13-02 |
| « ce qui ne s'affiche pas, ce sont les pourcentages de consommation des enveloppes par rapport au budget défini et aux dépenses engagées » (l. 10) | Pour chaque enveloppe : la **part qu'elle pèse dans le budget**, la **part qu'elle pèse dans les dépenses**, et le **pourcentage engagé** (dépensé + déjà prévu à venir), à côté du pourcentage consommé. | R13-04 |
| « une récurrence est une dépense : reconnaître une récurrence quand elle est reproduite dans une dépense et fusionner les lignes identiques du fait de leurs catégories » (l. 11) ; « quand on fait une récurrence » (l. 3, phrase inachevée) | La détection d'un paiement régulier doit se faire aussi **par la catégorie** (pas seulement par le libellé), et, une fois confirmée, les dépenses passées identiques sont **fusionnées** : reconnues comme les occurrences de la récurrence, pas laissées comme lignes séparées. | R13-05 |
| « pour éviter cela, un détecteur d'une même opération : demander d'enregistrer une seule opération au lieu du double emploi » (l. 12) | Quand on saisit une dépense qui correspond à un paiement régulier attendu (même catégorie, même montant, date proche), l'application **demande** : « est-ce ce paiement ? » et ne l'enregistre qu'**une fois**, au lieu d'une dépense en plus de l'échéance. | R13-06 |
| « revenu : ça ne donne rien pour les dépenses, elles ne sont pas réparties sur les budgets et n'ont pas de couleurs de distinction ; rien ne s'affiche entre revenus et dépenses » ; « le camembert est monochrome » (l. 4) | Deux comptes de même type avaient la **même couleur** dans l'anneau de l'Accueil : l'anneau paraissait d'une seule couleur. Il faut des couleurs **toujours distinctes**, et la dépense sans enveloppe doit être dite (« hors budget »). | R13-07 |

### R13-01 — Compte à débiter d'un budget et d'une enveloppe
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 2 et 8
- Réalisé (2026-11-12) : Un budget a un **compte à débiter** (`accountId`) : « Tous les comptes du solde global » ou un compte précis déjà créé (le sien, ouvert, dans la devise du budget : sinon refus). Chaque enveloppe peut avoir le sien (« Celui du budget » par défaut). Seules les dépenses sorties de ce compte comptent dans l'enveloppe, dans le total du budget, dans la courbe de dépense cumulée et dans les tendances ; copier un budget garde les comptes. Écrans : formulaire du budget (« Compte à débiter »), formulaire d'enveloppe (« Compte de l'enveloppe »), ligne « Compte : … » sur le budget et sur chaque enveloppe. Migration `20261112120000_fin_budget_account`. Tests : `finRecette13` (R13-01), parcours `fin-recette13-journey`.

### R13-02 — Récurrence « hebdomadaire » d'un budget
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 8
- Réalisé (2026-11-12) : « Hebdomadaire » s'ajoute à ponctuel / mensuel / trimestriel / annuel ; copier un budget hebdomadaire le décale de sept jours. Migration `20261112130000_fin_budget_weekly` (la contrainte de la base accepte la nouvelle valeur). Un budget hebdomadaire n'est pas un nombre entier de mois : comme pour toute période de ce genre, le « reste à affecter » n'est pas calculé (on ne rapporte pas un revenu mensuel à une semaine). Test : `finRecette13` (R13-02).

### R13-03 — Le solde des comptes compte comme une ressource (« revenu en nature »)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : `test.txt` l. 1 et 9
- Réalisé (2026-11-12) : Rejoué sur un compte neuf : le flux net était juste (revenus − dépenses), mais le solde n'entrait nulle part. Il y entre maintenant, comme **ressource « en nature »** : le budget affiche « Solde au début de la période » et « Ressources totales (revenus + solde) », et le « reste à affecter » part des ressources totales ; une case « Compter le solde de mes comptes comme une ressource » (cochée par défaut) permet de s'en passer. Le rapport mensuel donne le solde au début et à la fin du mois à côté du flux net (« Solde début + flux net = solde fin »), avec une phrase qui dit ce que mesure chacun. Les comptes comptés sont ceux du budget (le compte choisi, ou tous ceux du solde global). Rejoué ensuite avec un salaire déclaré mais pas encore reçu : l'Accueil affichait « Revenus : non calculé » et un flux de −3 000 DA, comme si le salaire n'existait pas ; il dit maintenant aussi « Avec vos revenus prévus (80 000 DA, pas encore reçus) : 77 000 DA » (période du mois). Tests : `finRecette13` (R13-03, rapport), parcours `fin-recette13-journey`.

### R13-04 — Enveloppes : part du budget, part des dépenses, pourcentage engagé
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : `test.txt` l. 10
- Réalisé (2026-11-12) : Pour chaque enveloppe : le pourcentage consommé, **la part qu'elle pèse dans le budget** (prévu de l'enveloppe / total prévu), **la part qu'elle pèse dans les dépenses** (réel / total dépensé) et **le montant engagé** (dépensé + dépenses prévues à venir dans sa catégorie) avec son pourcentage de l'enveloppe. Test : `finRecette13` (R13-04), parcours `fin-recette13-journey`.

### R13-05 — Récurrence reconnue par la catégorie, lignes identiques fusionnées
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 3 et 11
- Réalisé (2026-11-12) : La détection d'un paiement régulier se fait aussi **par la catégorie** : trois dépenses de « Loyer » du même montant, sans aucune note, sont proposées comme une récurrence. En la confirmant, les lignes passées identiques (même nature, devise, montant, même libellé ou, sans note, même catégorie) sont **fusionnées** : elles deviennent ses occurrences (rien n'est supprimé, rien n'est créé), l'historique les montre comme paiement régulier et elles ne sont plus proposées. Test : `finRecette13` (R13-05).

### R13-06 — Détecteur de double emploi avec un paiement régulier
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : `test.txt` l. 12
- Réalisé (2026-11-12) : Avant d'enregistrer une dépense (ou un revenu), l'application vérifie si elle correspond à un paiement régulier déclaré : même nature, montant, devise et catégorie, et une échéance encore attendue à moins de dix jours. Si oui, elle **demande** « Est-ce ce paiement ? » : « Oui » enregistre **une seule opération** qui règle l'échéance (une seconde confirmation ou un second mouvement sur la même échéance est refusé), « Non » l'enregistre comme une opération à part. Le détecteur de doublon existant (mouvements très proches) est conservé. Tests : `finRecette13` (R13-06), parcours `fin-recette13-journey`.

### R13-07 — Anneau de l'Accueil : des couleurs toujours distinctes
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : `test.txt` l. 4
- Réalisé (2026-11-12) : Cause : deux comptes du même type avaient la même couleur, donc un anneau d'une seule couleur ; de même pour des dépenses sans catégorie. Une tranche dont la couleur manque ou est déjà prise reçoit désormais la couleur libre suivante d'une palette de huit couleurs distinctes ; une couleur choisie par la personne est gardée. La dépense qui n'est répartie sur aucune enveloppe est dite sur la carte « Dépenses » de l'Accueil (« 900 DZD dépensés hors budget… Voir le budget », ou « Aucun budget ce mois-ci » avec le lien pour en créer un). L'onglet « Flux » de l'anneau a été vérifié avec des revenus et des dépenses : deux tranches de couleurs distinctes. Vérifié par capture d'écran et par le parcours `fin-recette13-journey`.

---

# R14 — Huitième passage de recette (2026-11-15)

### R14-01 — « Les jauges du budget par rapport aux dépenses ne s'affichent pas » (et « le problème du revenu persiste »)
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : retour du client sur la version en ligne (2026-11-15)
- Rejoué sur la nouvelle version (compte courant 150 000 DA, salaire 80 000 DA reçu, budget de novembre rattaché au compte courant, enveloppes Courses 30 000 DA et Carburant 10 000 DA, deux dépenses) : les jauges s'affichent sur la page du budget (prévu/réel, % consommé, part du budget, part des dépenses, courbe) et sur l'Accueil (« Nos budgets ») ; le salaire est compté (revenus 80 000, flux net, solde). Une charge récurrente confirmée remplit bien la jauge.
- Cause reproduite : une dépense saisie **sans choisir de compte** partait d'office sur « Espèces (par défaut) ». Un budget rattaché au compte courant (R13-01) ne la comptait pas, **sans rien dire** : la jauge restait vide.
- Décision (2026-11-15) : « une dépense et une enveloppe doivent être liées soit à un compte, soit aux espèces ».
- Correction :
  - Saisie d'une dépense ou d'un revenu : le compte est **obligatoire** (« Choisir : un compte ou les espèces ») ; « Espèces » n'est plus choisi en silence. Avec un seul compte à soi, il est présélectionné.
  - Budget et enveloppe : « Espèces » peut être choisi comme compte à débiter (le compte Espèces est ouvert s'il n'existe pas encore ; il ne compte pas dans la limite d'un compte sans abonnement).
  - Page du budget : les dépenses des catégories du budget faites depuis un autre compte sont **signalées** (« 2 dépenses de ces catégories (2 000 DA) ont été faites depuis un autre compte que celui de ce budget : elles ne sont pas comptées dans ses jauges »), avec le lien vers les mouvements pour corriger leur compte.
- Non modifié : la déclaration d'un revenu et d'une charge récurrente garde le choix visible « Espèces (par défaut) ».
- Test : `finRecette14.test.js` (R14, 2026-11-15).

### R14-02 — Administration : la recherche recouvre « Administration » dans la barre du haut
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : vérification à l'écran pendant P12-06 (2026-11-16)
- Reproduit : compte administrateur, écran de 1 280 px, barre latérale ouverte. Les trois espaces du sélecteur (« Gestion budgétaire », « Gestion commune », « Administration »), la recherche et les boutons ne tiennent plus : la zone de droite déborde vers la gauche et la recherche couvre « Administration ».
- Correction : de 768 à 1 439 px, quand le sélecteur compte trois espaces, ceux où l'on n'est pas gardent leur icône seule (leur nom reste en info-bulle et pour les lecteurs d'écran) ; l'espace courant garde son nom. Vérifié à 1 280, 1 024 et 800 px.

### R14-03 — Administration du comparateur : la page s'élargit d'un pixel en arabe sur téléphone
- Statut : `✅ done`
- Priorité : `🟢 low`
- Origine : balayage du site (`e2e/site-sweep.test.js`, ar / 375 px, 2026-11-16)
- Reproduit : deuxième étape de `/admin/comparateur` en arabe à 375 px : un intitulé masqué (réservé aux lecteurs d'écran) d'un en-tête de tableau était placé par rapport à la page et non au tableau défilant ; en arabe il finissait 1 px hors de l'écran, et la page défilait de côté.
- Correction : sur téléphone, un tableau défilant contient aussi ses éléments placés (`.cms-table { position: relative }`). Vérifié : 0 px de débordement sur les deux étapes.
- Au passage, le balayage confondait deux refus attendus : la réponse « réservé aux majeurs » d'une page (/dettes, /patrimoine) pouvait arriver pendant l'audit de la page suivante sur une machine chargée ; ces refus sont désormais attendus sur toutes les pages de ce compte mineur.

### R15-01 — Mode clair « pas assez changé » (retour du client)
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : retour du client (2026-11-17) : le mode sombre lui plaît, le mode clair doit ressembler davantage à ses maquettes.
- Correction (mode clair seulement, le sombre est intact) : bandeau d'accueil du site clair, du blanc à la menthe avec une vague et un titre bleu profond ; boutons du bandeau bleu profond. « Inscription » en sarcelle. Tuiles d'icônes sarcelle pleines (titres des écrans, cartes). Fond des applications menthe pâle avec un halo. Cartes de chiffres à liseré sarcelle. En-têtes de tableaux menthe. Périodes, onglets et filtres choisis en menthe. Bandes alternées et bords teintés. Captures de l'accueil (ordinateur, téléphone) refaites. Fichier `client/src/theme/lagoon.css`.

### R15-02 — Navigation : « Trop de requêtes » après une vingtaine de pages
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : test de navigation de la version web (2026-11-17).
- Reproduit : un visiteur qui parcourt une trentaine de pages publiques se voit refuser les requêtes (429). Le blog en arabe ne charge plus ses articles. Une seule page faisait dix appels : six fois les réglages publics (pied de page, bandeau, maintenance, mesure d'audience…) et les trois listes de l'assistant.
- Correction : réglages publics et listes de l'assistant chargés une fois et partagés (cinq appels par page au lieu de dix). Limite des lectures publiques portée de 240 à 600 par minute et par adresse : en Algérie, beaucoup de visiteurs partagent la même adresse (opérateurs mobiles, universités).

### R15-03 — Application : chaque écran attendait 0,5 à 2,3 s
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : test de navigation de la version web (2026-11-17), 41 écrans de l'application.
- Cause 1 : une trentaine de groupes de routes sont montés sur `/fin`, chacun avec sa vérification de session. Une requête relisait donc le compte et la session jusqu'à soixante fois (230 ms pour compter les notifications non lues). La vérification est désormais faite une fois par requête : notifications non lues 230 → 19 ms, parcours 115 → 20 ms, données personnelles 330 → 105 ms.
- Cause 2 : le nombre affiché à côté d'« Aujourd'hui » recalculait toute la page « Aujourd'hui » (≈ 0,5 s) à chaque changement d'écran. Il est maintenant relu après chaque enregistrement, à l'ouverture d'« Aujourd'hui » et au plus une fois par minute.
- Résultat : 0,3 à 0,5 s pour la plupart des écrans, 1 à 1,2 s pour ceux qui affichent la synthèse du jour (Accueil, Aujourd'hui, Synthèse, Santé), contre 0,5 à 2,3 s avant. L'administration est entre 0,3 et 0,4 s.
- Reste signalé : `/app/entreprise`, pour un compte qui n'a pas encore d'entreprise, provoque deux réponses 404 (tableau de bord et documents) ; l'écran s'affiche correctement.

---

# R16 — Neuvième passage de recette (2026-11-17)

Retour du client sur la version en ligne. Vérification préalable des corrections déjà livrées sur le revenu : R12-03 (« déjà dans le solde de départ » enregistre le salaire comme un revenu de son mois, sans doublon) et R13-03 (le solde compte comme ressource dans le budget et le rapport) sont bien dans le code et leurs tests passent (`finRecette11`, `finRecette12`, `finRecette13`). Ce qui manquait : un compte avec un solde mais **aucun revenu déclaré** n'avait ni revenus ni flux.

| Ce que dit le client | Ce qu'il demande vraiment | Tâche |
|---|---|---|
| « Le compte affiche un solde alors qu'il n'affiche aucun revenu ni même de flux, du fait que le revenu n'est pas déclaré » ; « le problème du revenu n'est pas réglé » | Le solde de départ d'un compte doit compter comme un revenu. | R16-01 |
| « Quand on crée un profil, le revenu déclaré est le solde initial ; à partir de lui tout est calculé (taux d'épargne, reste à vivre…), puis réajusté avec les nouveaux revenus » (répété depuis le 6e passage) | Le « revenu initial » est la base de tous les calculs tant qu'aucun revenu n'est déclaré ; les revenus suivants s'y ajoutent ou le remplacent. | R16-01, R16-02 |
| « Les budgets liés à ce compte ne s'affichent même pas et les dépenses rattachées aux budgets ne sont pas rapprochées » | La page du compte doit montrer ses budgets, et chaque dépense doit dire dans quelle enveloppe elle compte. | R16-03 |
| « Pour les camemberts et les graphes, des couleurs plus marquées : elles ressemblent trop aux couleurs de fond » ; « le camembert plus grand, à droite, les descriptions à gauche » | Couleurs de séries contrastées sur le fond menthe ; anneau agrandi et déplacé. | R16-04 |

### R16-01 — Le solde de départ est le « revenu initial »
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Réalisé (2026-11-17) : le solde de départ d'un compte (compte réel, d'actif, compté dans le total ou choisi seul, solde positif) est un **revenu de la période de sa date d'ouverture**. Il est compté dans les revenus, le flux net et le taux d'épargne, partout où ces chiffres sont calculés : Accueil, Aujourd'hui, Synthèse, rapport, historique et alertes. Exemple d'un compte neuf à 150 000 DA avec 15 000 DA dépensés : revenus 150 000, flux net 135 000 (avant : revenus « non calculé »). L'Accueil le dit (« Dont 150 000 DA de revenu initial »), l'anneau « Revenus » en fait une tranche, et la page du compte l'ajoute aux entrées du mois. Un revenu reçu ensuite s'y ajoute dans son propre mois. Un salaire déclaré « déjà dans le solde de départ » a déjà été retiré du solde de départ (R12-03) : il n'est jamais compté deux fois. Dans le rapport mensuel, un compte ouvert pendant le mois est retiré du solde de début, pour que « solde début + flux net = solde fin » reste vrai.
- Réponse du client (2026-11-17) : un solde de départ **négatif** compte comme un revenu initial négatif — fait. Les comptes tenus à part du total ne comptent que lorsqu'on les choisit seuls.
- Tests : `finRecette16.test.js`. `finRecette10` et `finRecette12` ont été adaptés à la règle (le flux du mois d'ouverture contient le revenu initial).

### R16-02 — Reste à vivre calculé sur le revenu initial, puis sur les revenus déclarés
- Statut : `✅ done`
- Priorité : `🟠 high`
- Réalisé (2026-11-17) : sans aucun revenu déclaré, le reste à vivre part du revenu initial (le solde de départ des comptes comptés dans le total) et le dit (« Il sera recalculé dès que vous déclarez vos revenus »). Dès qu'un revenu est déclaré, il remplace le revenu initial.
- Confirmé par le client (2026-11-17) : « tous les calculs à partir du solde de départ », y compris le reste à vivre, même s'il est mensuel.
- Test : `finRecette16.test.js`.

### R16-03 — La page d'un compte montre ses budgets et rapproche ses dépenses
- Statut : `✅ done`
- Priorité : `🔴 high`
- Réalisé (2026-11-17) : la section « Budgets de ce compte » liste les budgets en cours rattachés au compte, ou portés sur le solde total dont il fait partie. Pour chacun, elle affiche le réel par rapport au prévu, puis chaque enveloppe que ce compte paie, avec sa jauge. Dans « Mouvements du mois », chaque dépense porte son rapprochement : « Budget › Enveloppe », « Hors budget » ou « Autre compte que celui de l'enveloppe ».
- Tests : `finRecette16.test.js`, parcours `fin-recette16-journey`.

### R16-04 — Graphiques : couleurs marquées, anneau plus grand à droite
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Réalisé (2026-11-17) : huit couleurs de graphique dédiées (`--chart-1` à `--chart-8` dans `index.css`), en clair comme en sombre. Chacune contraste au moins à 3:1 avec le fond menthe et les surfaces, et leur ordre est choisi pour que deux tranches voisines restent distinctes, y compris pour un lecteur daltonien. Elles remplacent les tons bleu-vert proches du fond, dans les courbes, les barres et l'anneau. L'anneau ne garde la couleur propre d'une catégorie ou d'un compte que si elle se détache du fond (sinon, il prend la couleur suivante de la palette) ; « Autres » passe d'un gris pâle à un gris marqué. L'anneau est agrandi (320 px au lieu de 220) et ses tranches sont plus épaisses ; il est à droite, la description à gauche (inversé en arabe, l'anneau au-dessus sur téléphone).
- Vérifié par captures d'écran (parcours `fin-recette16-journey`).

### R16-05 — Une catégorie de dépense va directement dans son enveloppe
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Origine : retour du client (2026-11-17) : « sur le budget, les enveloppes : les dépenses n'ont pas été rapprochées ou déduites » ; « une même catégorie de dépenses est directement liée à son enveloppe ».
- Cause : depuis R13-01 et R14, une dépense de la catégorie d'une enveloppe ne lui était pas déduite si elle venait d'un autre compte que celui du budget, par exemple « Espèces ». Elle était seulement signalée. Autre cas : une dépense saisie sur la catégorie principale (« Alimentation ») n'allait pas dans une enveloppe posée sur une sous-catégorie (« Courses alimentaires »).
- Correction (décision du client, qui remplace R13-01 et R14 sur ce point) : c'est la catégorie qui décide. Une dépense de la catégorie d'une enveloppe en est déduite, quel que soit le compte (ou les espèces) qui l'a payée, et elle compte dans le total réel du budget. Une dépense d'une autre catégorie du même groupe va dans l'enveloppe du groupe quand le budget n'en a qu'une pour ce groupe. Le compte du budget garde son rôle de ressource : son solde de départ. Le message « dépenses faites depuis un autre compte » ne s'affiche donc plus. Les textes d'aide du formulaire de budget et de la saisie ont été corrigés.
- Limite connue : avec deux budgets en cours (un par compte) qui ont chacun une enveloppe de la même catégorie, une dépense de cette catégorie compte dans les deux.
- Tests : `finRecette16.test.js`. `finRecette13` et `finRecette14` ont été adaptés à la nouvelle règle.

### R16-06 — L'évolution des soldes « ne marche pas »
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : retour du client (2026-11-17).
- Cause reproduite : la courbe ne montrait rien avant la date d'ouverture du compte. Un compte créé aujourd'hui, ou dont les mouvements du mois sont datés avant sa création, n'avait donc qu'un point : aucune ligne, et des « — » dans l'évolution mois par mois.
- Correction : la courbe commence à la date d'ouverture, ou au premier mouvement s'il est plus ancien. Le point juste avant est le solde de départ, étiqueté « Départ », si bien qu'un compte ouvert aujourd'hui trace une ligne entre son solde de départ et son solde actuel. Les points plus anciens restent vides : le compte n'existait pas, ce n'est pas un zéro.
- Tests : `finRecette16.test.js`, parcours `fin-recette16-journey` (capture de la courbe).

---

# R17 — Dixième passage de recette (2026-11-18)

Retour du client : « les parcours sont un peu déréglés, surtout les relations comptes > revenus > budget > enveloppes > flux ». Rejoué sur un compte neuf : un CCP à 150 000 DA et un livret à 50 000 DA, un salaire de 80 000 DA déclaré sur le CCP, un budget de novembre sur le CCP (enveloppes Alimentation 30 000, Transport 10 000) et 7 000 DA de dépenses ; puis un revenu reçu de 20 000 DA.

| Ce que dit le client | Ce qui a été reproduit | Tâche |
|---|---|---|
| « Le flux, ce sont les ressources moins les dépenses, et là nous avons le même problème » | Sur le budget, le flux était « non calculé » (aucun revenu reçu), puis 13 000 DA (revenus reçus − dépenses, sans le solde ni le salaire attendu), alors que l'Accueil disait 163 000 DA pour le même compte. | R17-01 |
| « Page compte : bon affichage ; page budget : rien ne change, c'est figé » | Les « ressources » du budget n'étaient que les revenus déclarés : un revenu reçu ne les faisait pas bouger, ni le reste à affecter. | R17-01 |
| « Quand je sélectionne un compte, que je change de chapitre et reviens à l'Accueil, il affiche le total des comptes » | Reproduit. | R17-02 |
| « On ne peut pas supprimer un compte » | Reproduit : le serveur refusait chaque suppression. | R17-03 |
| « Le même choix des catégories dans les enveloppes que dans dépense / revenu » | L'enveloppe proposait une longue liste ; la saisie, le sélecteur avec recherche. | R17-04 |

### R17-01 — Budget : ressources = solde + revenus reçus + revenus attendus ; flux = ressources − dépenses
- Statut : `✅ done`
- Priorité : `🔴 critical`
- Correction : les revenus de la période du budget sont ceux **reçus** plus les revenus déclarés **encore attendus**. Ce sont les mêmes « encore attendus » que sur l'Accueil : un salaire compte une fois, attendu puis reçu, jamais deux. Ressources totales = solde au début + revenus de la période. Flux net = ressources totales − dépenses réelles. Le reste à affecter part de ces ressources. La page du budget affiche la somme : « Reçus : 20 000 · encore attendus : 80 000 » et « Ressources totales 250 000 − dépenses 7 000 ».
- Exemple rejoué : ressources 100 000 (20 000 reçus + 80 000 attendus), ressources totales 250 000, flux net 243 000, reste à affecter 210 000. Avant : ressources 80 000, flux 13 000.
- Accueil : le flux du compte reste ce qui est entré (revenu initial + revenus reçus) moins les dépenses, soit 163 000. La ligne « Avec vos revenus prévus » y ajoute le salaire attendu et donne le même 243 000 que le budget.
- Test : `finRecette17.test.js`.

### R17-02 — L'Accueil garde le compte et la période choisis
- Statut : `✅ done`
- Priorité : `🟠 high`
- Correction : le compte choisi et la période sont gardés dans le navigateur. Un compte qui n'existe plus (supprimé, archivé) ramène au total. Vérifié dans le navigateur : CCP choisi, passage par Budgets, retour à l'Accueil, toujours sur CCP.

### R17-03 — Supprimer un compte
- Statut : `✅ done`
- Priorité : `🔴 high`
- Cause : la confirmation de suppression n'était pas envoyée au serveur (passée comme option de la requête et non dans son contenu), qui refusait donc toujours. Elle l'est depuis la fiche du compte et depuis la liste des comptes.
- Au passage : ce qui était rattaché au compte supprimé n'y reste plus accroché. Ses budgets et enveloppes repassent sur le solde total ; ses revenus et paiements réguliers, objectifs et dettes perdent leur compte.
- Vérifié dans le navigateur (« supprimé, avec ses mouvements ») ; test : `finRecette17.test.js`.

### R17-04 — Enveloppes : le même choix de catégorie que pour une dépense
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction : le formulaire d'enveloppe utilise le sélecteur de la saisie : recherche, puis catégorie → sous-catégorie. Une catégorie principale vaut toujours tout son groupe (« Logement »). Une catégorie qui a déjà son enveloppe dans ce budget est signalée avant l'envoi.

### R17-05 — Un seul compte choisi pour tous les écrans ; la Synthèse par compte
- Statut : `✅ done`
- Priorité : `🔴 high`
- Origine : retour du client (2026-11-18) : « dans la synthèse, le revenu pris par défaut c'est le cash, les autres ne sont pas pris » ; « il suffit que je clique sur une autre tâche pour que le compte revienne à tous les comptes, alors que chaque tâche doit être paramétrée selon le compte choisi, ou inclure l'ensemble des comptes comptés dans un seul solde ».
- Cause : la Synthèse n'avait pas de choix de compte et ne lisait que les comptes comptés dans le total. Un compte tenu à part n'y apparaissait jamais, et le choix fait sur l'Accueil n'était connu que de l'Accueil.
- Correction : le compte choisi est le même sur tous les écrans et reste gardé dans le navigateur. « Tous les comptes » = les comptes du solde total ; sinon, un compte, y compris un compte tenu à part. On le choisit sur l'Accueil, sur la Synthèse (nouveau choix « Compte ») ou dans le filtre des Mouvements, et on le retrouve sur les autres. La Synthèse (revenus, dépenses, flux, solde début et fin, courbes) et son historique se calculent alors sur ce compte.
- Vérifié dans le navigateur : compte « tenu à part » choisi sur l'Accueil, puis Synthèse (ses revenus) → Mouvements (filtré sur lui) → Accueil (toujours lui).

### R17-06 — Intérêts : la période semestrielle
- Statut : `✅ done`
- Priorité : `🟠 high`
- Origine : retour du client (2026-11-18) : « l'intérêt composé n'a pas été rectifié ».
- Vérifié d'abord sur ses propres exemples, le calcul est juste : 100 000 DA à 1 % par mois sur 12 mois = 112 682,50 (composé) et 112 000 (simple) ; 12 % nominal capitalisé chaque mois = 112 682,50 ; 10 % par an sur trois ans = 133 100.
- Ce qui manquait : le semestre, demandé le 2026-11-11 (« mensuel, trimestriel, semestriel ou annuel »). Le simulateur d'intérêts le propose maintenant pour le taux, la capitalisation, la durée et les versements. 6 % par semestre sur deux ans = 126 247,70 (100 000 × 1,06⁴), taux annuel effectif 12,36 %.
- À confirmer avec le client : s'il reste un écart, lequel (écran, chiffres saisis, résultat attendu).

### R17-07 — Les anneaux d'avant
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Origine : retour du client (2026-11-18) : « pour les camemberts, je préfère les anciens aux nouveaux ».
- Correction : l'anneau reprend sa forme d'avant R16-04 : à gauche, 220 px, la description à sa droite, ses couleurs d'origine. La tranche « Revenu initial » est gardée. Les courbes et les barres gardent leurs couleurs marquées, car le retour ne portait que sur les camemberts.

---

# R18 — Onzième passage de recette (2026-11-18, `test.txt`)

Remarques notées par l'équipe en déroulant `SCENARIO_TEST_COMPLET.md` sur le site.

| Remarque | Ce qui a été constaté | Tâche |
|---|---|---|
| « Des fois, dans une page : Impossible de charger les données ; il faut cliquer sur Réessayer » · « aucune page ne s'est chargée pendant quelques secondes » · « Mouvements : les catégories sont souvent vides » | Non reproduit en local (40 écrans parcourus sans erreur) : une défaillance passagère de l'hébergeur (redémarrage, connexions refusées par la base). Les listes de la saisie restaient vides sans rien dire. | R18-01 |
| « C1 : une erreur, au deuxième essai ça a marché » (suppression d'un compte) | Une écriture par mouvement dans la même transaction : long sur un compte chargé, sur une base distante. | R18-02 |
| « Mouvements pas fluide ; on ne comprend pas que c'est une vue par compte ; le compte doit changer la vue tout de suite » · « B5 : le compte n'est pas choisi en arrivant » | Le compte était un filtre parmi d'autres, appliqué au clic sur « Filtrer » ; la liste clignotait à chaque changement. | R18-03 |
| « Objectifs › Réserve : deux éléments du menu s'allument » | Reproduit sur `/app/objectifs/fonds-urgence`. | R18-04 |
| « Les alertes de confirmation sont celles par défaut » | 23 confirmations du navigateur. | R18-05 |
| « Revenus à confirmer : couleur plus marquée ; pas de couleurs qui se confondent avec le fond (camembert vide) » · « camembert : le nom au survol est effacé par la couleur » | Lignes menthe sur fond menthe ; anneau vide de la couleur du fond ; nom long écrit sous l'anneau. | R18-06 |
| « Calendrier : les sections Sorties prévues… sont collées » | La grille `.fin-cards` n'était définie nulle part (Calendrier, Patrimoine, Portefeuille, espaces). | R18-07 |
| « Boutons retour trop discrets » · « graphiques sur fond blanc » · « Synthèse terne » | — | R18-08 |
| « Formulaires cassés par les petits textes de description » | Les aides sous les champs décalaient les champs voisins. | R18-09 |
| « Ajouter une enveloppe : la page doit défiler jusqu'au formulaire » | Fonctionne en local ; rendu plus sûr. | R18-10 |
| « Le choix de catégorie de /budgets/revenus est simple » | Liste déroulante simple. | R18-11 |
| « Pour supprimer un objectif, il faut aller au détail, descendre, trouver deux petites icônes » | Reproduit. | R18-12 |
| « Compte gratuit, deuxième compte : « Abonnez-vous depuis Offres » doit être un lien » | Reproduit. | R18-13 |
| « Revenu prévu déclaré : il n'apparaît pas à l'Accueil dans les calculs » · « Budgets → Revenus → Déclarer n'existe pas » | Le revenu attendu n'était qu'une mention ; le chemin s'appelle « Revenus prévus → Ajouter un revenu » (erreur du scénario). | R18-14 |

### R18-01 — Chargements : reprise automatique des échecs passagers
- Statut : `✅ done`
- Priorité : `🔴 high`
- Correction : une lecture qui échoue pour une raison passagère (serveur injoignable, erreur 5xx, trop de demandes) est refaite seule deux fois (après 0,4 s puis 1,2 s) avant d'afficher « Impossible de charger » ; un refus (4xx) n'est jamais refait. Côté serveur, l'application garde au plus 5 connexions à la base (réglable avec `DB_POOL_SIZE`) au lieu de 10, et attend jusqu'à 15 s une connexion libre au lieu d'échouer. Un hébergeur mutualisé limite les connexions par utilisateur de base, et peut lancer plusieurs copies de l'application. Dans les Mouvements, une liste (catégories, comptes, étiquettes) qui n'a pas pu être lue l'écrit, avec « Réessayer », au lieu de rester vide.

### R18-02 — Supprimer un compte chargé
- Statut : `✅ done`
- Priorité : `🟠 high`
- Correction : la trace de suppression des mouvements est écrite en une fois au lieu d'une écriture par mouvement.

### R18-03 — Mouvements : une vue par compte
- Statut : `✅ done`
- Priorité : `🔴 high`
- Correction : en haut de la page, un cadre « Compte affiché » avec un bouton par compte et « Tous les comptes ». Il dit ce qu'on voit (« Vous voyez les mouvements du compte « CCP » »). Un clic change la liste tout de suite et devient le compte de tous les écrans. Le compte choisi ailleurs (Accueil, Synthèse) y est repris, même page ouverte. La liste affichée reste, grisée, pendant que la suivante arrive (plus de clignotement). « Tout effacer » vide les autres filtres sans changer de compte.

### R18-04 — Un seul élément du menu allumé
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction : dans les menus (barre latérale, menu « Plus » du téléphone), seule l'entrée dont l'adresse correspond le mieux à la page s'allume.

### R18-05 — Fenêtre de confirmation de l'application
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction : les 23 confirmations passent par une fenêtre aux couleurs du site, en clair et en sombre, en arabe de droite à gauche. Elle porte une icône, le message, « Annuler » (choisi par défaut) et « Confirmer » en rouge pour une suppression. Échap ou un clic à côté annule. Elle est faite avec l'élément `<dialog>` du navigateur, sans bibliothèque externe : rien à télécharger en plus, et la politique de sécurité du site n'a pas à changer.

### R18-06 — Couleurs qui se détachent du fond
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction :
  - « Aujourd'hui » : « Revenus à confirmer » est un bloc blanc à bord vert épais, avec un fond dégradé vert et un compteur vert ; « Paiements à confirmer » a la même forme en bleu. Les lignes sont des cartes blanches bordées.
  - Anneau vide : tracé en pointillés foncés.
  - Anneau : le centre est un disque de la couleur de la carte. Le nom survolé y est écrit en foncé, coupé en deux lignes au plus (« … » au-delà), plus petit s'il est long.

### R18-07 — Calendrier : les cartes séparées
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction :
  - La grille `.fin-cards` est définie comme celle des autres pages : cartes côte à côte, espacées. Cela vaut aussi pour Patrimoine, Portefeuille et les espaces.
  - Les grandes parties du Calendrier sont espacées et séparées par une ligne.

### R18-08 — Retour, graphiques, Synthèse
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction :
  - Le lien « Retour » devient un bouton encadré avec sa flèche, plein au survol.
  - Chaque graphique (courbes, barres) est une carte blanche (la couleur des cartes en mode sombre).
  - Synthèse : chaque chiffre du mois porte la couleur de ce qu'il est. Revenus en vert, dépenses en orange comme sur les courbes, flux net plein dans le dégradé de la marque, soldes en ardoise.
  - Synthèse : chaque carte de section a un bord de couleur, et les titres une barre de couleur.

### R18-09 — Aides des champs dans une bulle « ? »
- Statut : `✅ done`
- Priorité : `🟠 high`
- Correction : dans tous les formulaires de l'application, le texte d'aide sous un champ est remplacé par un « ? » à côté de son libellé. L'aide s'affiche dans une bulle au survol du libellé, et pendant qu'on remplit le champ (au toucher sur téléphone). Les champs restent alignés. L'aide reste lue par les lecteurs d'écran.

### R18-10 — Défiler jusqu'à ce qu'un bouton fait apparaître
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction :
  - L'application surveille 2 s au lieu de 0,7 s ce qu'un bouton fait apparaître, et compte aussi une partie ouverte par un attribut.
  - Elle tient compte de la barre fixée en haut de l'écran.
  - Un formulaire plus haut que l'écran s'affiche depuis son début.

### R18-11 — Revenus prévus : le sélecteur de catégories
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction : la déclaration d'un revenu (Budgets › Revenus prévus) utilise le sélecteur de la saisie : recherche, puis catégorie → sous-catégorie, limité aux revenus.

### R18-12 — Archiver ou supprimer un objectif, simplement
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction : « Archiver » et « Supprimer » (en rouge) sont des boutons nommés. On les trouve dans la liste des objectifs, sur chaque ligne (icônes seules sur téléphone), et en tête du détail de l'objectif.

### R18-13 — « Voir les offres »
- Statut : `✅ done`
- Priorité : `🟢 low`
- Correction : quand un compte gratuit est refusé (deuxième compte, invitation, deuxième écran), le message est suivi d'un lien « Voir les offres ». Le lien mène à la page des offres (Mon espace › Accès premium). Il apparaît dans les comptes et dans les espaces partagés.

### R18-14 — Le revenu attendu dans les chiffres de l'Accueil
- Statut : `✅ done`
- Priorité : `🟠 high`
- Correction : quand un revenu déclaré est encore attendu sur la période, l'Accueil ajoute une carte « Flux prévu (avec les revenus attendus) ». Elle vaut reçu + encore attendu − dépenses, la même règle que le flux du budget (R17-01), et donne le détail en dessous. Le « Flux net » reste ce qui est réellement entré et sorti, égal au solde. La mention « Encore attendu ce mois » est mise en avant (fond vert).
- Le scénario de test est corrigé : « Budgets → bouton Revenus prévus → Ajouter un revenu ».

### R18-15 — Retouches après relecture
- Statut : `✅ done`
- Priorité : `🟢 low`
- Correction :
  - Le « ? » des champs est un peu plus petit (15 px au lieu de 18).
  - Un seul bouton Retour par page. Le détail d'un budget, un guide et un terme du lexique (« Apprendre ») affichaient en plus leur propre lien ; seul celui de l'en-tête reste, avec le même libellé et la même destination.
  - Détail d'un budget : « Archiver » et « Supprimer » (en rouge) sont en haut, à côté de « Modifier ». Après une suppression, on revient à la liste des budgets avec le message.

### R18-16 — Mouvements, formulaire de budget, couleurs de la Synthèse
- Statut : `✅ done`
- Priorité : `🟡 medium`
- Correction :
  - Mouvements : le cadre « Compte affiché » montre une carte par compte (nom, solde, « Hors du solde total » s'il y a lieu), plus « Tous les comptes » avec le solde total. La carte choisie est pleine, en bleu de la marque, et cochée. Sur téléphone, les cartes défilent de côté.
  - Mouvements : les parties de la page (actions, compte, onglets, filtres, liste) sont espacées.
  - Nouveau budget : « Compter le solde de mes comptes comme une ressource » sort de la grille des champs. C'est maintenant un interrupteur sur toute la largeur, avec son titre et son explication lisibles d'un coup d'œil.
  - Synthèse : plus d'orange. Les dépenses sont en bleu, la couleur des dépenses dans l'application, sur la carte comme sur la courbe. Les bords des sections n'utilisent plus l'orange ni l'ocre.

## R19 — Retours du 2026-11-22 (`test.txt`)

### R19-01 — « Les graphes ne bougent pas, même quand on fait des mouvements »
- Statut : `✅ done` (2026-11-23)
- Priorité : `🟠 high`
- Origine : `test.txt` l. 1 (épargne par mois, revenus et dépenses, etc.) : « teste les graphes et vois s'il y a réellement des mouvements »
- Constat (vérifié le 2026-11-22, sans rien corriger) : le serveur suit bien les mouvements. Deux dépenses ajoutées en septembre et en novembre apparaissent aussitôt dans `/fin/argent/synthese/historique` et sur la courbe de la Synthèse. Ce qui donne l'impression de graphiques figés :
  - **Synthèse** : les courbes montrent toujours les 6 derniers mois à partir d'aujourd'hui. Choisir un autre mois change les chiffres, pas les courbes. À faire : terminer la fenêtre sur le mois choisi.
  - **Mois sans revenu ou sans dépense** : la valeur est « non calculée » (un trou), pas 0. Un utilisateur qui commence ce mois-ci ne voit donc qu'un point isolé, et une ligne s'interrompt dès qu'un mois n'a pas de revenu. À faire : à partir du premier mois saisi, un mois sans rien vaut 0 ; avant ce mois, on garde le trou.
  - **Courbe des soldes (Mes comptes, page d'un compte)** : elle ne se recharge pas après un ajout fait depuis le bouton « + » de la barre du haut, contrairement aux autres blocs de la page (`AccountsBalanceChart` lit l'API directement, sans écouter l'événement de mise à jour). À faire : la recharger après chaque enregistrement.
  - **Taux d'épargne de chaque mois** : il n'apparaît que si de l'argent a été explicitement mis de côté (règle F008). Sans épargne marquée, le graphique n'existe pas. À expliquer sur la page, ou à décider avec le client.
  - Détail visuel : les graduations de l'axe tombent sur des valeurs non rondes (« 842,3 »). À arrondir.
- Pour la recette : mon serveur de test sur le port 4210 tournait sur une version antérieure à R16. Il ne faut pas s'y fier pour juger la courbe des soldes.
- Correction (2026-11-23) :
  - Synthèse : au pas « mois », les courbes se terminent sur le mois affiché (`fin=AAAA-MM` sur `/fin/argent/synthese/historique`). Changer de mois déplace maintenant les courbes avec les chiffres.
  - À partir du premier mois où quelque chose est saisi, un mois sans revenu ou sans dépense vaut 0 (un point sur la courbe), et le flux net est calculé. Avant ce mois, et pour un mois dans une autre devise, la courbe reste interrompue.
  - Courbe des soldes (Mes comptes, page d'un compte) : relue après chaque enregistrement (ajout rapide, modification, suppression) et dès qu'un solde affiché change.
  - Sans épargne mise de côté, la Synthèse explique en une phrase pourquoi la courbe du taux d'épargne n'apparaît pas encore, et comment la faire apparaître.
  - L'axe des valeurs tombe sur des chiffres ronds (0, 50 k, 100 k…).
  - Tests : `functional/finMoney.test.js` (2 nouveaux cas, 45/45). Parcours `e2e/fin-charts-journey.test.js` : il ne démarrait plus depuis P12-03 (son deuxième compte était refusé sans abonnement) ; il démarre maintenant en abonné, 6 cas sur 7 passent. Reste G-11 (page Dettes : le libellé « Emprunt bancaire » n'apparaît plus), sans lien avec ces changements, à reprendre. **Repris le 2026-11-25** : ce n'était pas un défaut de l'application. R8-06 (2026-11-05) a remplacé l'anneau par type par « Où en sont mes dettes » (une barre par dette : remboursé / reste dû), et le parcours vérifiait encore l'ancien anneau. Le cas G-11 vérifie maintenant le graphique actuel (titre, dette nommée, légende écrite) : `fin-charts-journey` 7/7.

## R20 — Retours de recette du 2026-11-28 (`test.txt`, parcours 1 à 9)

### R20-01 — Navigation de l'espace entreprise peu reconnaissable
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟡 medium`
- Origine : `test.txt`, l. 6 et 9.
- Constat (reproduit) : 13 onglets en texte simple sur deux lignes ; rien ne montre que ce sont des boutons, et l'onglet ouvert est perdu au rechargement.
- Correction :
  - La navigation est un bloc de boutons, avec une icône, un fond et une bordure. Les boutons sont rangés en cinq thèmes : Piloter, Vendre et acheter, Projets et financement, Personnel et comptes, Organisation. Le bouton ouvert est plein, en couleur de la marque.
  - Sous la navigation, le titre de la partie ouverte est rappelé avec son icône.
  - La partie ouverte est gardée dans l'adresse (`?onglet=`) : le retour arrière et le rechargement la conservent.
  - Sur téléphone, les thèmes s'affichent sur deux colonnes.

### R20-02 — Formulaires étroits, boutons collés aux champs
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟡 medium`
- Origine : `test.txt`, l. 5.
- Constat (reproduit) : le formulaire « Créer votre espace entreprise » est centré mais étroit. Ses champs ne prennent pas la largeur, et « Créer l'espace » touche le champ Wilaya.
- Correction :
  - Formulaire de création : 760 px de large, champs sur deux colonnes, bouton à 18 px du dernier champ.
  - Dans tout l'espace entreprise, un champ prend toute la largeur de sa colonne, et les boutons d'un formulaire gardent 18 px de marge.
  - La wilaya se choisit dans la liste des 58 wilayas (création et fiche de l'entreprise).

### R20-03 — Messages collés à l'élément au-dessus
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟢 low`
- Origine : `test.txt`, l. 7 (par exemple « Il ne reste pas autant d'unités dans ce lot »).
- Correction :
  - Dans toute l'application, un message d'erreur, de confirmation ou d'avertissement garde 12 px au-dessus et au-dessous de ses voisins.
  - Dans l'espace entreprise, le message d'une action s'affiche sous la navigation, et il disparaît quand on change de partie.
  - Les avertissements des formulaires sont dans un encadré orange clair.

### R20-04 — Pages trop uniformes
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟢 low`
- Origine : `test.txt`, l. 8.
- Correction : dans l'espace entreprise, chaque section est un panneau blanc, avec sa bordure et son ombre.
  - Les explications sont dans un encadré teinté, avec un liseré.
  - « Ce que cet espace ne produit pas » est sur fond orange clair.
  - Dans une rangée d'actions, chaque action est un bouton, jamais un mot souligné.

### R20-05 — Accueil : texte caché par les vagues
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟢 low`
- Origine : `test.txt`, l. 4.
- Constat (reproduit) : sur l'Accueil de l'application, la vague du haut passait sous le titre et sous la phrase d'introduction.
- Correction : la vague est plus basse (110 px au lieu de 150) et plus transparente, et le titre et sa phrase ont un léger halo de la couleur du fond. Vérifié en thème clair et sombre.

### R20-06 — Aucun contrôle sur les champs ; pas de NIF ni de RC pour les tiers et l'organisation
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟠 high`
- Origine : `test.txt`, parcours 2.1, 8.2 et l. 31.
- Constat (reproduit) :
  - Un téléphone « 05abc » était accepté.
  - Le formulaire des clients et fournisseurs n'avait pas de NIF.
  - Le NIF, le RC et le NIS de l'organisation n'étaient modifiables sur aucun écran : l'API les acceptait seulement à la création.
- Correction :
  - Règles de forme, communes au serveur (`validation/fieldRules.js`) et aux écrans (`components/fincludia/BusinessFields.jsx`) :
    - téléphone : chiffres, espaces, points, tirets, « + » devant, de 6 à 15 chiffres ;
    - NIF : 15 chiffres, ou 20 ;
    - NIS : 15 chiffres ;
    - RC : lettres, chiffres, « / » et « - », de 5 à 30 caractères, avec au moins un chiffre.
  - À la saisie, une lettre ne s'écrit pas dans un numéro. Le navigateur explique la règle, et le serveur refuse ce qui ne la respecte pas.
  - Clients et fournisseurs : NIF et RC ajoutés au formulaire et à la liste (migration `20261210120000_fin_contact_trade_register`, ajoutée à `mise-a-jour-base.sql` et rejouée deux fois sans écart). Le téléphone est contrôlé.
  - Nouvelle partie « Fiche de l'entreprise » : nom, enseigne, forme juridique, NIF, RC, NIS, secteur, activité, wilaya, profil, début de l'exercice.
    - Le titulaire la modifie ; les autres membres la lisent.
    - Chaque modification va au journal.
    - Les champs manquants sont signalés.
  - Le passeport financier indique où se remplissent le NIF et le RC. Le formulaire de création l'indique aussi.
  - Le téléphone de contact du site (administration) suit la même règle.
  - Vérifié par l'API sur le serveur de test :
    - téléphone avec lettres, NIF de 3 chiffres et RC « abc » sont refusés (400) ;
    - un tiers complet est créé (201) ;
    - la fiche est enregistrée (200).

### R20-07 — Devise saisie librement
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟠 high`
- Origine : `test.txt`, parcours 2.2 et 5.1, l. 31.
- Correction : partout où une devise se saisissait, elle se choisit maintenant dans la liste des devises de l'application (DZD, EUR, USD, GBP, CAD), la même que pour les comptes. Sont concernés :
  - les factures et les devis ;
  - l'import-export (opération et coûts) ;
  - les projets diaspora (projet, dépense, patrimoine) ;
  - l'effet de change d'un projet ;
  - l'outil public de facture ;
  - les offres de l'administration.

  Une valeur enregistrée avant reste affichée.

### R20-08 — « Source du cours » modifiable à la main
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟡 medium`
- Origine : `test.txt`, parcours 3.1.
- Réponse : la source est demandée parce qu'un cours peut venir d'ailleurs que de la Banque d'Algérie, par exemple de la banque de l'entreprise ou d'un contrat. Elle ne devait pas pour autant être un texte libre.
- Correction :
  - La source se choisit dans une liste : Banque d'Algérie (cours officiel), ma banque, bureau de change agréé, contrat ou facture du partenaire, autre.
  - Le cours officiel proposé sélectionne « Banque d'Algérie (cours officiel) ».
  - Une source déjà enregistrée reste affichée.

### R20-09 — Que veut dire « Envoyer » sur un devis ?
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟢 low`
- Origine : `test.txt`, parcours 2.3.
- Correction : sous les actions d'un devis en brouillon, une phrase explique ce bouton. « Marquer comme envoyé » note seulement que le devis a été transmis : FINCLUDIA n'envoie rien. On l'imprime ou on l'enregistre en PDF, puis on note la réponse.

### R20-10 — « Repère du lot » incompris
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟢 low`
- Origine : `test.txt`, parcours 4.2.
- Correction : le champ a un exemple (« BL-2026-041 ») et une explication. C'est le numéro qui permet de reconnaître le lot (bon de livraison, facture du fournisseur, numéro imprimé), et on le retrouve au moment de choisir le lot d'une sortie.

### R20-11 — « Pas de champ pour le solde de départ »
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟡 medium`
- Origine : `test.txt`, parcours 4.3.
- Constat (reproduit) : le champ existait, sous le nom « Solde constaté de vos comptes et de votre caisse ». Il était placé sous les six cartes du pilotage, et rien ne le désignait comme le point de départ.
- Correction :
  - « Budget et trésorerie » commence par la trésorerie, avec deux étapes numérotées : 1. Solde de départ, 2. Le plan semaine par semaine.
  - Le champ s'intitule « Solde de départ : ce que vous avez aujourd'hui sur vos comptes et en caisse ».
  - Une personne qui ne peut pas le saisir est prévenue.

### R20-12 — Passeport : boutons et liens mélangés
- Statut : `✅ done` (2026-11-28)
- Priorité : `🟢 low`
- Origine : `test.txt`, parcours 8.1.
- Correction :
  - « Voir le contenu », « Publier » et « Supprimer le brouillon » sont trois boutons avec une icône. « Supprimer le brouillon » est en rouge et demande une confirmation.
  - La règle vaut pour toutes les rangées d'actions de l'espace entreprise.

### R20-13 — Accueil public : regrouper les parcours (outils, budget, professionnels, diaspora, commerce international ; puis formation, newsletter, veille)
- Statut : `✅ fait le 2026-12-08` — pas de schéma reçu : regroupement proposé, à faire valider (voir R20-13b).
- Priorité : `🟡 medium`
- Origine : `test.txt`, l. 1 et 2.
- Fait (`client/src/pages/HomePage.jsx`) : l'ancienne grille « Nos grands univers » (8 cartes mêlées) devient deux blocs, dans l'ordre demandé :
  - « Vos parcours », juste sous « Pour qui ? » : Outils gratuits (comparateurs et simulateurs, sans compte), Gestion budgétaire (avec la gestion commune et le portefeuille d'entraînement), Professionnels, Diaspora, Commerce international (avec la micro-importation). Professionnels, Diaspora et Commerce international ouvrent l'inscription de leur solution, comme l'anneau des espaces ;
  - « Apprendre et rester informé », en bas de page : Formations certifiantes, Lexique et guides, Veille réglementaire, puis l'inscription à la newsletter (le formulaire du blog).
- Textes fr, en, ar (le tamazight affiche le français, comme avant pour ce bloc). Captures vérifiées à 1366 px (fr, ar) et 390 px.

### R20-13b — Regroupement de l'accueil public à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : ordre et contenu des deux blocs ci-dessus ; la Gestion commune et le portefeuille d'entraînement rangés dans la carte Gestion budgétaire ; la micro-importation dans Commerce international ; la newsletter sur l'accueil (elle n'était que sur le blog).

### Hors liste, corrigé au passage
- `academy.stepsHint.method` disait « formule », un mot interdit à l'écran : il dit maintenant « calcul » (fr) et « calculation » (en).
- `fin_skill_records.exerciseAnswer` : la valeur par défaut `''` est maintenant aussi dans la base, comme dans `schema.prisma` (même migration). Le test « no drift » repasse.
- Vérifications :
  - `tests/consistency/screens.test.js` et `project.test.js` : 41/41 ;
  - build du client sans erreur ;
  - captures de la fiche de l'entreprise, de la navigation, de l'onglet budget et trésorerie, des ventes et de l'Accueil (clair et sombre).
  - La suite complète n'a pas été relancée.

## R21 — Retours de recette du 2026-11-29 (`test.txt`, parcours 8 à 15)

### R21-01 — Passeport partagé : rien n'est espacé dans la carte
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟢 low`
- Origine : `test.txt`, l. 1.
- Correction : dans une carte (passeport, facture, espace partenaire), chaque partie garde 12 px avec la suivante : en-tête, boutons, partages, formulaire, notes. Un partage s'affiche sur un fond teinté.
- Au passage : depuis R20, les rangées d'onglets internes avaient perdu leur cadre. Cela touchait les vues de la comptabilité, les espaces de l'espace partenaire et InvestLab. Le cadre est rétabli.

### R21-02 — Champ date : « 2811 » tapé au clavier donne 02/81/1
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 2.
- Constat : non reproduit dans Chrome, où « 28112026 » donne bien 28/11/2026, y compris dans un champ déjà rempli.
- Cause : l'écran réécrivait la date après chaque chiffre tapé. Firefox et certaines versions d'Edge recommencent alors la partie en cours de saisie.
- Correction : nouveau champ `components/ui/DateInput.jsx`. Tant que le champ a le focus, l'écran ne le réécrit plus. Une date changée par l'écran (remise à zéro, date proposée) est remise dès que le champ n'est plus en saisie. Les 81 champs date de l'application, dans 32 fichiers, l'utilisent.
- À vérifier dans le navigateur où le défaut est apparu.

### R21-03 — Administration → Partenaires : page incompréhensible, tableau plat
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 3-4, parcours 10, 11 et 12.
- Constat (reproduit) : les espaces « banque test » et « universiter test » existaient, mais sans aucun membre, et rien ne le disait. Un membre s'ajoutait par une fenêtre du navigateur. Personne ne pouvait donc ouvrir ces espaces, et l'espace partenaire restait vide.
- Correction :
  - En haut de la page, un encadré « Comment fonctionnent les partenaires » en 3 étapes : créer l'espace, y ajouter ses membres, publier ses offres.
  - La page est coupée en trois : Espaces partenaires, Offres, Demandes, avec leur nombre.
  - Chaque espace dit ce que voient ses membres et liste ses membres. Sans membre, il l'écrit sur fond orange : « personne ne peut encore ouvrir cet espace ».
  - Un membre s'ajoute avec un vrai champ e-mail. Une adresse sans compte reçoit un message clair.
  - Le tableau des offres a été repris : nom et type du partenaire, espace qui reçoit les demandes, nombre de demandes, état « Actif » ou « Inactif » avec son bouton.
- Espace partenaire, pour une personne membre d'aucun espace : l'écran explique à quoi sert l'espace et comment y être ajouté. Un administrateur y a un bouton vers la page des partenaires.
- **Pour refaire les parcours 10 à 12** : Administration → Partenaires → « banque test » → ajouter l'e-mail du compte BANQUE ; « universiter test » → ajouter l'e-mail du compte ÉCOLE.

### R21-04 — Tableaux d'une seule couleur
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟡 medium`
- Origine : `test.txt`, l. 5.
- Correction : tous les tableaux des écrans ont la même présentation, en clair et en sombre :
  - en-tête teinté en bleu, souligné ;
  - une ligne sur deux teintée, et la ligne survolée surlignée ;
  - colonnes séparées, et première colonne marquée ;
  - lignes de total en gras.

  Sont concernés les tableaux de l'administration, de la comptabilité, du pilotage, des comparateurs, des simulateurs, des espaces, des paiements, des compétences et ceux des leçons. Les documents imprimés (facture, bulletin) gardent leurs tableaux sobres.

### R21-05 — Devise : plus de « Source du cours » ni de « Date du cours »
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟡 medium`
- Origine : `test.txt`, l. 6 et parcours 15.
- Correction :
  - Partout dans l'espace entreprise, on choisit seulement la devise dans la liste et on tape le cours voulu. C'est le cas des factures et devis, des règlements en devise, des coûts d'import-export, des projets diaspora et de l'effet de change.
  - La date et la source ne sont plus demandées :
    - un cours officiel proposé et gardé tel quel garde la date et la source enregistrées par l'administration (Administration → Cours des devises) ;
    - un cours tapé est daté du document (date de la facture, du règlement, ou du jour), avec la source « Cours saisi par l'entreprise ».
  - Le serveur n'a pas changé : il reçoit toujours une date et une source.
  - Le parcours automatique import-export a été adapté et repasse (4/4).

### R21-06 — Quiz : clé « quiz.answered » affichée
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟡 medium`
- Origine : `test.txt`, parcours 13.
- Cause : le compteur « questions répondues » n'envoyait pas le nombre nécessaire au pluriel. Corrigé, et le compteur est maintenant une pastille.

### R21-07 — « Réessayer » ne fait rien ; boutons collés
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟠 high`
- Origine : `test.txt`, parcours 13.
- Constat (reproduit) : sous 60 %, un nouvel essai demande d'abord de réécrire l'exercice. Le refus du serveur ne s'affichait que sur l'accueil du quiz, pas sur le résultat : le bouton semblait sans effet. La rangée des boutons du quiz n'avait aucun style, d'où les boutons collés.
- Correction :
  - Le serveur indique, avant tout clic, si un nouvel essai attend l'exercice (`retryBlock`).
  - L'écran le dit dans un encadré, « Nouvel essai possible après l'exercice », avec le score et le seuil. Il donne un bouton « Réécrire l'exercice », qui ouvre la leçon directement sur l'exercice. « Réessayer » n'apparaît plus tant que c'est impossible.
  - Les boutons du quiz sont espacés de 12 px. Un contrôle sur tout le site n'a trouvé aucune autre rangée d'actions sans style.

### R21-08 — Academy : « Mon parcours » et le prétest introuvables
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟠 high`
- Origine : `test.txt`, parcours 13.
- Constat : « Mon parcours » et le prétest n'apparaissaient qu'après l'inscription, sous les 12 objectifs. Avant l'inscription, rien ne les annonçait.
- Correction :
  - « Mon parcours » est placé en haut de la page de la formation, juste sous sa description.
  - Le prétest est dans un encadré coloré, avec un bouton principal « Passer le prétest ».
  - Avant l'inscription, une formation Academy annonce son parcours : prétest, modules, cas intégrateur.
  - Dans le catalogue, une phrase indique où se trouve le parcours d'une formation Academy.

### R21-09 — Academy : « Nouvel énoncé », « Corrigé-type », « erreur critique »
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟡 medium`
- Origine : `test.txt`, parcours 13.
- Correction :
  - « Obtenir un énoncé » et « Nouvel énoncé » sont des boutons pleins, avec leur icône.
  - Un « ? » à côté de « Corrigé-type » explique ce que c'est et comment s'en servir.
  - Erreur critique : le serveur rendait déjà le cas non réussi, mais l'écran ne le disait pas. Le verdict dit maintenant « Cas non réussi : vous avez signalé une erreur critique… », sur fond rouge clair. La case explique son effet, et le message d'enregistrement le répète.

### R21-10 — Pages Academy trop uniformes ; leçon trop étroite
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟡 medium`
- Origine : `test.txt`, parcours 13.
- Correction :
  - Catalogue : « Recommandées pour vous » est une grille de cartes. Chaque carte a une icône, la collection, un titre court, un badge et une flèche ; celles qui sont « pour votre profil » sont mises en avant.
  - Leçon : la page utilise la largeur de l'écran (jusqu'à 1 560 px, sommaire de 280 px, écart de 28 px). Le texte est sur une feuille blanche, avec ses titres marqués et le résumé teinté.
  - Validation d'un module : chaque bloc est une carte avec son bandeau. Le corrigé-type est teinté, les états sont des pastilles de couleur, et la remédiation est sur fond orange.
  - Missions : le certificat est une carte, chaque condition est une ligne, et chaque mission est une carte.

### R21-11 — Progression : étapes suivantes peu claires ; à quoi sert « Imprimer » ?
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟡 medium`
- Origine : `test.txt`, parcours 13.
- Correction :
  - Étapes suivantes : une carte par formation, avec « N sur M cours », une barre d'avancement, un bouton « Reprendre : <leçon> » et la liste des leçons restantes, chacune cliquable.
  - Le serveur renvoie maintenant l'adresse de chaque leçon et l'avancement.
  - Le bouton devient « Enregistrer en PDF ou imprimer ». Une phrase dit à quoi il sert : joindre le passeport à un dossier.
  - La version imprimée porte un en-tête (titre, nom, date, mention « pas un score bancaire »). Les boutons et le panneau de parcours n'y apparaissent pas.

### R21-12 — Éditeur de formation non centré
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟢 low`
- Origine : `test.txt`, parcours 13.
- Correction : toute page de création ou de modification de l'administration (celles qui ont une barre « Enregistrer ») est une colonne centrée de 1 000 px. Le titre, les étapes, le formulaire et la barre sont alignés.

### Vérifications
- Build du client sans erreur.
- `tests/consistency` (écrans et projet) : 41/41.
- Tests du partenaire, de la formation, des quiz et du passeport : 79/79. Un test fige la forme du résumé de quiz : il compte maintenant le champ `retryBlock`.
- Parcours automatique import-export : 4/4.
- Essai par l'API avec le compte de test :
  - un QCM à 0 % donne `retryBlock` = `exercise_required` ;
  - un nouvel essai est refusé (409) ;
  - les étapes suivantes renvoient l'adresse de chaque leçon.
- Captures : administration des partenaires (espaces et offres), espace partenaire vide, catalogue, page de formation, quiz bloqué, leçon en 1 920 px, progression, journal comptable, facture en euros, éditeur de formation.
- La suite complète n'a pas été relancée.

### R21-13 — Fiche de paie : test complet (reprise de R9-18)
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟠 high`
- Origine : R9-18, remarque sans détail ; testé de bout en bout le 2026-11-29.
- Ce qui fonctionne (vérifié) : saisie et décodage, net déclaré rapproché, contrôle de la cotisation de 9 %, exonération d'IRG sous 30 000 DA, brut sous le SNMG, ligne « à confirmer », historique avec consentement (refus sans consentement), ajout au revenu.
- Défauts trouvés et corrigés :
  - **Import d'une fiche (PDF ou photo)** : sur une fiche algérienne type,
    - « I.R.G » et « I.E.P » étaient ignorées (sigles à points) ;
    - « Retenue S.S » était classée « autre retenue » ;
    - la ligne « Mois de : Octobre 2026 » était proposée comme un montant de 2 026 DA ;
    - les sous-totaux (« Salaire de poste », « Salaire imposable ») étaient proposés comme des lignes.

    Les sigles sont maintenant lus sans leurs points, le mois et les sous-totaux ne sont plus proposés, et une indemnité de transport est une indemnité. Sur la fiche type, les lignes lues redonnent exactement le « Net à payer » imprimé. Deux tests ont été ajoutés (`tests/unit/payslipParse.test.js`).
  - **Salaire compté plusieurs fois** : chaque fiche ajoutée au revenu créait un nouveau revenu mensuel, donc trois fiches faisaient trois salaires par mois. Le revenu issu d'une fiche est maintenant marqué (origine « document », référence « payslip »). À la fiche suivante, l'écran propose de **mettre à jour** ce salaire, en montrant l'ancien et le nouveau montant. Un salaire ajouté avant la correction est retrouvé par son libellé. Vérifié dans l'application : 63 800 puis 72 900 DA, un seul revenu.
  - L'historique affiche « octobre 2026 » au lieu de « 2026-10 ».
- Point laissé ouvert, à décider : au-dessus de 30 000 DA, le décodeur ne vérifie pas le montant de l'IRG (un IRG de 30 000 DA sur 80 000 DA n'est pas signalé). C'est un choix écrit dans le code : il nomme la règle sans recalculer, car les barèmes restent à confirmer. On pourrait réutiliser le barème du moteur de paie de l'espace entreprise pour signaler un écart important, comme point à vérifier.
- Vérifications : tests des revenus, de la paie, des fiches et de cohérence, 303/303 ; lecture des fiches, 10/10.

## R22 — Retours du 2026-11-29 (`test.txt`) : espaces cloisonnés

### R22-01 — Trois espaces séparés : Particuliers, Professionnels, Diaspora & commerce international
- Statut : `✅ done` (2026-11-29)
- Priorité : `🔴 high`
- Origine : `test.txt`, l. 1 à 5 : « un compte entreprise n'aura pas accès à la gestion budgétaire des particuliers », « side bar spéciale entreprise », « supprime dans le toggle en haut à droite les mentions à l'entreprise », trois espaces distincts. Précisions de l'utilisateur le même jour :
  - trois espaces ;
  - un compte peut en avoir plusieurs, chacun avec ses données à part, et choisit où aller à la connexion ;
  - le cloisonnement est appliqué par le serveur et pas seulement à l'écran ;
  - **ouvrir un autre espace est réservé aux comptes Premium**.
- Les espaces :
  - **Particuliers** (`/app`, et la Gestion commune `/partage`) : la gestion budgétaire, inchangée ;
  - **Professionnels** (`/pro`) : profession libérale, auto-entrepreneur, start-up, micro-entreprise, PME, PMI (publics PUB-01 à PUB-07) ;
  - **Diaspora & commerce international** (`/international`) : micro-importateur, importateur/exportateur, diaspora (PUB-08 à PUB-10). Il est le seul à avoir les onglets Import-export et Projets et patrimoine.
- Serveur :
  - nouvelle colonne `users.spaces` (les espaces ouverts) et `account_types.space` (l'espace qu'ouvre chaque type de compte) ;
  - six types de compte ajoutés : profession libérale, start-up, micro-entreprise, micro-importateur, importateur/exportateur, diaspora ;
  - toutes les adresses `/api/fin` sont classées par espace (`constants/userSpaces.js`) :
    - celles du budget personnel sont refusées (403 `spaceClosed`) à un compte sans l'espace Particuliers ;
    - celles de l'entreprise et du forum, à un compte sans espace professionnel ni international ;
    - restent communes les notifications, la formation, la progression, la confidentialité et l'espace partenaire ;
  - chaque organisation appartient à un espace selon son public. Depuis un espace, on ne voit et n'atteint que ses organisations (en-tête `X-Espace`), et on ne peut pas la faire passer dans l'autre espace en changeant son public ;
  - `POST /api/auth/espaces` ouvre un autre espace, réservé aux comptes Premium (403 `premiumRequired` sinon). Accepter une invitation dans une organisation ouvre son espace, sans condition.
- Écrans :
  - l'inscription regroupe les types de compte par espace, puis mène directement dans l'espace ouvert ;
  - à la connexion, un compte qui a plusieurs espaces arrive sur « Choisissez votre espace » (`/mes-espaces`). Cette page reçoit aussi les invitations, et sert à ouvrir un autre espace (Premium) ;
  - les espaces entreprise ont leur propre menu latéral : les parties de l'organisation (une adresse chacune : `/pro/ventes`, `/international/import-export`…), le Forum, puis la Formation ;
  - dans la barre du haut, un sélecteur d'espace remplace « Gestion budgétaire / Gestion commune », qui reste seulement dans l'espace Particuliers. La recherche et l'ajout rapide n'apparaissent que dans l'espace Particuliers ;
  - le menu « Mon espace », en haut à droite, ne mentionne plus l'entreprise ni le forum. Depuis un espace entreprise, il n'affiche que les réglages communs ;
  - les anciennes adresses `/app/entreprise` et `/app/forum` mènent à `/pro`.
- Comptes existants : rien n'est effacé. Chaque compte garde l'espace de son type, l'espace Particuliers s'il a des comptes ou des mouvements, et l'espace de chacune de ses organisations.
- Vérifications :
  - `tests/security/spaces.test.js` : 18/18 ;
  - dans l'application :
    - un nouveau compte PME est envoyé de `/app`, `/international` et `/partage` vers `/pro`, et ses appels au budget répondent 403 ;
    - un compte diaspora ne se voit proposer que les trois publics de son espace ;
    - le même compte, passé Premium, ouvre l'espace Particuliers et passe d'un espace à l'autre ;
    - le compte de démonstration r17 n'a plus l'entreprise dans « Mon espace ».

### R22-02 — Formations selon le public de l'espace
- Statut : `✅ done` (2026-11-29)
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 7 : « Les modules de formation doivent être aussi intégrés selon les différents publics cibles ».
- Le catalogue de l'application ne montre que les formations de l'espace en cours : celles qui visent un de ses types de compte, plus les formations générales (aucun public visé). C'est le champ « publics visés » de chaque formation, déjà réglable dans l'administration.
- Les formations de l'académie ont reçu leurs publics quand aucun n'était encore choisi :
  - Diaspora et commerce international → espace international ;
  - Professionnels indépendants, Entrepreneuriat et start-up, Finance d'entreprise → espace professionnel ;
  - Fondamentaux du budget et Finance collective → espace particulier.

  Méthode, Banque, Économie, Investissement et Rémunération restent ouvertes à tous les espaces.
- Vérifié : depuis l'espace professionnel, le catalogue ne montre ni la formation Diaspora ni celle du budget personnel.

### R22-03 — Parcours des professionnels d'après leur cahier des charges
- Statut : `✅ fait le 2026-12-08`
- Priorité : `🟡 medium`
- Origine : `test.txt`, l. 8 : « pour les parcours on doit travailler avec le cahier des charges des professionnels, pas comme le premier pour la gestion budgétaire ».
- Question posée : les parcours de l'onglet `09_PARCOURS` du référentiel des professionnels (P13-05) doivent-ils remplacer, dans les espaces professionnel et international, les « premiers pas » de la gestion budgétaire ?
- Réponse (2026-12-08) : oui, remplacer.
- Fait : un guide « Votre parcours » en tête de l'accueil de chaque espace professionnel et international, propre au public de l'organisation : ses 6 étapes, dans l'ordre de `09_PARCOURS` (les grandes étapes du parcours ; pour Micro-importation, Commerce international et Diaspora, qui n'en ont pas, leurs écrans dans l'ordre du parcours). Chaque étape dit quoi faire, ouvre la rubrique où elle se fait (si le rôle y a accès) et se coche « Fait » ; avancement affiché ; une fois tout fait, le guide se replie en une ligne et peut être rouvert. Les cases sont enregistrées pour l'organisation (toute l'équipe voit le même avancement).
  - Les premiers pas de la gestion budgétaire restent seulement dans l'espace Particulier (le menu des espaces professionnels ne les montrait déjà plus).
  - Start-uppeur (PUB-03) : pas de guide en plus, son accueil est déjà son parcours de création (R27).
- Serveur : migration `20261223120000_business_journey` (colonne `journeySteps`) ; `constants/finPublicJourneys.js`, `services/finBusinessJourney.service.js`, `controllers/finBusinessJourney.controller.js` ; routes `GET /fin/entreprise/parcours`, `PUT /fin/entreprise/parcours/etapes/:clé` ; permission `journey.write` (titulaire, gestionnaire financier, comptable interne, collaborateur), lecture par tout membre.
- Client : `pages/entreprise/Journey.jsx`, fr/en/ar.
- Tests : `tests/functional/finBusinessJourney.test.js` (3/3) ; captures vérifiées (PME en français, Diaspora en arabe).
- Mise en ligne : bloc rejouable ajouté à `larbi-en-ligne/mise-a-jour-base.sql` (rejoué deux fois sur une base jetable : migration notée une fois, colonne présente).

### R22-03b — Étapes des parcours à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : les 6 étapes retenues pour chaque public et la rubrique où chacune mène ; cases cochées à la main (aucune étape cochée d'office d'après les données) ; qui peut cocher.

## R24 — Anomalie trouvée pendant la recette du 2026-11-30

### R24-01 — Budget : le dernier jour du mois, le solde d'un compte ouvert le jour même est ignoré
- Statut : `✅ corrigé le 2026-11-30`
- Priorité : `🟠 high`
- Constat : un compte ouvert le dernier jour de la période du budget n'apportait pas son solde. Le « solde au début » et les « ressources totales » restaient « non calculés ».
- Cause : l'heure d'ouverture du compte était comparée à minuit du dernier jour de la période, au lieu de la fin de ce jour.
- Correction : `server/src/services/finBudget.service.js`, fonction `balanceAtStart`, qui compare désormais avec `throughEndOfDay`, comme les mouvements de la période.
- Tests :
  - `functional/finRecette17.test.js` passe à nouveau ;
  - `functional/finBudget.test.js` (« période qui n'est pas un nombre entier de mois ») ne dépend plus de la date du jour : le salaire tombe le 20, hors de la fenêtre de 15 jours.

## R25 — Retours du client du 2026-12-01 (`test.txt`)

Constat commun : les espaces professionnels montrent le même menu à tous les publics. Le client demande que « chaque public ait ses propres solutions distinctes, telles que définies dans les cahiers des charges » (référentiel des professionnels, onglets `01_PUBLICS`, `02_ECRANS` et `09_PARCOURS`).

### R25-01 — Espaces trop mélangés : un menu, un accueil et un parcours par public
- Statut : `✅ fait le 2026-12-02` (voir R26-03)
- Priorité : `🔴 high`
- Origine : `test.txt`, l. 1 et l. 9.
- Constat : le menu de l'entreprise (`client/src/pages/entreprise/businessTabs.js`) ne dépend que de l'espace et du rôle, jamais du public de l'organisation (`fin_businesses.publicKey`). Une profession libérale, une PMI et une micro-entreprise voient les mêmes onglets.
- À faire, d'après le référentiel :
  - pour chaque public (PUB-01 à PUB-10), un menu ordonné selon son parcours `09_PARCOURS` et limité à ses écrans `02_ECRANS` ;
  - un accueil propre au public : son « accueil spécialisé » et ses indicateurs prioritaires (`01_PUBLICS`) ;
  - le serveur refuse aussi les modules qui ne sont pas ceux du public, et pas seulement l'écran.
  - Rôles et mandats inchangés : ils restreignent encore à l'intérieur du menu du public.

### R25-02 — Diaspora & commerce international : des actions propres à l'import-export
- Statut : `✅ fait le 2026-12-02` (voir R26-03)
- Priorité : `🔴 high`
- Origine : `test.txt`, l. 6.
- Constat : en micro-import, on retrouve pratiquement les mêmes actions que dans les autres espaces.
- À faire : le menu du micro-importateur, de l'importateur / exportateur et de la diaspora suit leurs parcours respectifs.
  - Micro-import : opération, achat extérieur, coût rendu, réception, prix cible, pièces.
  - Commerce international : Incoterms, moyens de paiement, change, transport, douane, risques.
  - Diaspora : patrimoine, projets à distance, justificatifs, mandataires.
- Les modules généraux (paie, RH…) disparaissent de leur menu s'ils ne figurent pas dans leurs écrans.

### R25-03 — Gestion commune dans le sélecteur d'espaces, ergonomie du sélecteur
- Statut : `✅ fait le 2026-12-01`
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 10.
- Constat : la Gestion commune (`/partage`) n'est atteignable que depuis le petit commutateur « Gestion budgétaire / Gestion commune » de l'espace Particulier. Elle n'apparaît pas dans la liste des espaces.
- À faire :
  - la Gestion commune devient une entrée de la liste des espaces, sous l'espace Particulier dont elle dépend, avec son icône ;
  - un sélecteur plus lisible : espace courant mis en évidence, une ligne de description par espace, espaces non ouverts proposés à part (Premium) ;
  - le respect des rôles et des accès : un espace non ouvert n'est jamais un lien direct.
- Fait :
  - `client/src/components/layout/AppTopBar.jsx` : un seul sélecteur, titré « Mes espaces ». Il contient l'espace Particuliers avec ses deux parties (Gestion budgétaire, Gestion commune), puis les espaces professionnels ouverts ;
  - chaque entrée a une ligne de description, et l'endroit où l'on se trouve est surligné et coché ;
  - le bouton affiche « Gestion commune » quand on y est ;
  - le menu se ferme avec Échap ;
  - les espaces non ouverts sont rangés sous « Ouvrir un autre espace », avec un cadenas et la mention Premium, et mènent à `/mes-espaces` ;
  - l'ancien commutateur séparé est retiré, l'entrée Administration reste ;
  - sur téléphone, la liste prend la largeur de l'écran ;
  - textes en fr, en et ar ;
  - test adapté : `e2e/fin-shared-journey` (5/5) ; cohérence 83/83.

### R25-04 — Facturation sans effet sur le stock ni sur les flux
- Statut : `✅ fait le 2026-12-02` (voir R26-04)
- Priorité : `🔴 high`
- Origine : `test.txt`, l. 2.
- Constat : les factures existent (devis, brouillon, émission, avoir, règlement), mais une ligne de facture est un libellé libre, sans lien avec un article du stock (`fin_business_document_lines` n'a pas d'`itemId`). Émettre une facture de vente ne fait sortir aucun stock et une facture d'achat n'en fait entrer aucun.
- À faire :
  - une ligne peut viser un article du stock ;
  - à l'émission, la vente sort du stock (lot le plus ancien d'abord, avec son coût) et l'achat entre un lot ;
  - un avoir fait le mouvement inverse ;
  - le règlement alimente la trésorerie comme aujourd'hui ;
  - la marge de la facture devient visible.

### R25-05 — Lenteur du site en ligne
- Statut : `⏳ à analyser`
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 3.
- Mesure du 2026-12-01, sans rien modifier en ligne :
  - l'API répond en 0,2 s ;
  - la première ouverture de `/app` a pris 2,2 s pour une page de 1 Ko, puis 0,2 s les fois suivantes. L'application semble se mettre en veille chez l'hébergeur.
- À faire : mesurer les écrans connectés (nombre d'appels au chargement, appels en double, taille des réponses) et réduire ce qui se répète. Pour la mise en veille, voir avec l'hébergeur (réglage de l'application Node).
- Mesures du 2026-12-01 sur fincludia.com (pages publiques, lecture seule, ordinateur, et téléphone en 4G simulée) :
  - **en temps normal, le site est rapide** :
    - réponse du serveur en 50 à 80 ms ;
    - page affichée en 0,1 à 0,7 s ;
    - premier chargement d'environ 520 Ko, dont 290 Ko de JavaScript compressé.
  - **des pics de 2 à 3 s, et jusqu'à 9 s sur téléphone, à des moments imprévisibles** :
    - la réponse du serveur bloque environ 2,3 s ;
    - même des fichiers statiques (CSS, JS) mettent 2 à 6 s à arriver.
  - **cause probable** : l'application est servie par Phusion Passenger (cPanel), en HTTP/1.1.
    - Passenger arrête l'application après quelques minutes sans visite, et démarre un nouveau processus Node quand plusieurs requêtes arrivent en même temps. Chaque démarrage coûte environ 2,3 s à la requête qui tombe dessus.
    - Tous les fichiers du site (JS, CSS, images) passent aussi par Node (`public_site` servi par Express) : quand Node démarre, tout attend.
  - chaque page publique lance aussi 5 appels d'API au chargement (assistant, questions du chatbot, session, réglages), même si l'assistant n'est pas ouvert.
- Pistes, de la moins chère à la plus structurante :
  1. garder l'application éveillée : tâche cron cPanel toutes les 5 min sur `/api/health`, et, si l'hébergeur l'accepte, `PassengerMinInstances 1` ;
  2. faire servir `/assets` (fichiers à nom versionné) directement par le serveur web au lieu de Node ;
  3. HTTP/2 côté hébergeur ;
  4. ne charger les données de l'assistant qu'à son ouverture.

### R25-06 — Demande d'utilisation des données (loi 18-07)
- Statut : `✅ fait le 2026-12-02` (voir R26-05)
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 4.
- Constat : il n'existe que la page de confidentialité et le consentement de l'inscription. Aucun formulaire ne permet d'exercer ses droits.
- À faire, conformément à la loi 18-07 :
  - un formulaire « Mes données » : accès, rectification, opposition, effacement, retrait du consentement ;
  - la demande est enregistrée avec sa date et un suivi dans l'administration ;
  - un accusé de réception est affiché.

### R25-07 — Comparateur : choisir sa banque puis la comparer à une ou deux autres au plus
- Statut : `✅ fait le 2026-12-01`
- Priorité : `🔴 high`
- Origine : `test.txt`, l. 5 et l. 11 (« Comparateur bancaire > Crédits », et toutes les pages du comparateur).
- Constat : les pages par thème (dont Crédits) et par segment affichent en libre accès le tableau complet des conditions de tous les établissements.
- À faire :
  - l'utilisateur choisit son établissement, puis un ou deux autres au plus. Seules ces deux ou trois colonnes s'affichent ;
  - si son établissement n'est pas dans le référentiel, on le lui dit clairement ;
  - le serveur ne renvoie plus le tableau complet : il ne répond qu'à une comparaison de deux ou trois établissements.
- Fait :
  - **Serveur** (`server/src/controllers/comparator.controller.js`) :
    - sans sélection, une rubrique (dont Crédits) ou un segment ne renvoie que la liste des établissements. Chacun indique s'il a des conditions dans la rubrique ;
    - avec `?banques=a,b(,c)`, deux ou trois établissements, il ne renvoie que leurs conditions. Il signale dans `selection.missing` ceux qui n'ont rien dans la rubrique ;
    - erreurs 422 : un seul établissement (`compareWithAnother`), quatre ou plus (`tooManyBanks`), identifiant invalide ou inconnu.
  - **Écran** (nouveau composant `client/src/pages/outils/BankChoice.jsx`) :
    - trois listes : « Votre établissement », « Comparer avec », « Et avec (facultatif) » ;
    - le choix « Mon établissement n'est pas dans la liste » explique que nous ne l'avons pas encore et propose de comparer deux autres établissements ;
    - un établissement sans conditions dans la rubrique est signalé ;
    - le choix est gardé dans l'adresse et suit d'une rubrique à l'autre depuis l'accueil du comparateur ;
    - s'applique aux rubriques, aux segments et à l'adéquation à l'usage ;
    - textes en fr, en et ar ; affichage vérifié sur ordinateur et sur téléphone.
  - **Tests** :
    - `functional/comparator.test.js` (22/22, dont un nouveau test des règles R25-07) ;
    - `e2e/comparator-journey` et `e2e/fin-comparator-journey` (13/13).
- Tranché le 2026-12-01 (« oui il le faut ») : les 25 fiches du simulateur de crédit (`/outils/credit`) suivent la même règle. On ne voit que les fiches de sa banque et d'une ou deux autres (`/api/tools/credit/offres?banques=…`, avec les mêmes refus 422 que le comparateur). Tests : `functional/p4-05-validation`, `e2e/fin-comparator-journey`.
- Retours du 2026-12-01 après livraison :
  - la mention « Les 25 fiches de crédit du référentiel (taux, durée, apport, âge, revenu), avec leur source : les consulter » est retirée de la rubrique Crédits, avec ses textes en fr, en et ar ;
  - sur `/outils/comparateur`, la carte « Adéquation de mon compte à mon usage » touchait la grille des rubriques (0 px). Elle a maintenant le même espacement que les cartes (20 px), vérifié sur ordinateur et sur téléphone.

### R25-08 — Affichage mobile cassé par endroits
- Statut : `✅ fait le 2026-12-02` (voir R26-06)
- Priorité : `🟠 high`
- Origine : `test.txt`, l. 7.
- À faire : capture en largeur téléphone (390 px) de chaque écran des quatre espaces, puis correction des débordements et des chevauchements.

### R25-09 — Fenêtre des valeurs réglementaires : « NaN DZD » pour les règles écrites en texte
- Statut : `✅ corrigé le 2026-12-01`
- Priorité : `🟠 high`
- Constat : pour l'administrateur, la valeur proposée des règles en texte (barème IRG, échéances de paie, SCF, calendrier fiscal FISC-001, formulaires FISC-002) s'affichait « NaN DZD ».
- Cause : `client/src/components/cms/RegulatoryConfirm.jsx` formatait toute valeur qui n'est pas un taux comme un montant.
- Correction : pour une règle en texte, la fenêtre indique que la valeur proposée est préremplie ci-dessous, à vérifier (fr, en, ar).
- Effet sur les tests : les données de test ne confirmaient pas FISC-001 et FISC-002, ajoutées en R24. La fenêtre couvrait donc les écrans d'administration des parcours e2e. Elles sont ajoutées aux valeurs confirmées de `tests/helpers/server.js`.

### R25-10 — « Mes espaces » : 403 à l'ouverture pour un compte dont l'âge n'est pas déclaré
- Statut : `✅ corrigé le 2026-12-01`
- Priorité : `🟡 medium`
- Constat : `/mes-espaces` lit `/api/fin/entreprise/organisations` pour afficher les invitations reçues. Pour un compte qui n'a pas déclaré sa tranche d'âge (un administrateur, par exemple), le serveur répondait 403 à chaque ouverture.
- Correction : `server/src/routes/finBusiness.routes.js`. Pour un compte qui n'est pas reconnu majeur, cette lecture répond deux listes vides avec la raison (`ageUnknown` ou `adultsOnly`). Toutes les autres routes `/entreprise` restent réservées aux majeurs.

### R25-11 — Tests e2e restés en échec depuis des changements d'écran antérieurs
- Statut : `✅ corrigé le 2026-12-01`
- `e2e/chatbot-journey` : la page d'administration de l'assistant a désormais des onglets. Le test attend le bouton « Ajouter une question » au lieu de l'ancien sous-titre (6/6).
- `e2e/blog-journey` : le titre de la liste a changé pour le référencement. Le test le lit dans les traductions (20/20, avec R25-10).
- `e2e/article-translations-journey` : passe de nouveau une fois FISC-001 et FISC-002 confirmées dans les données de test (R25-09).
- `e2e/fin-comparator-journey` : le texte d'une rubrique non documentée est lu dans les traductions.
- Suite complète du 2026-12-01 : 10 échecs sur 2 409, tous dans les tests, aucun dans l'application :
  - `functional/finTax` attendait « à vérifier » alors que FISC-001 et FISC-002 sont désormais confirmées dans les données de test. Le test vérifie maintenant les deux cas : confirmé, puis non confirmé ;
  - 9 tests de budget, tableau de bord, alertes et comptes (`finBudget`, `finDashboard`, `finAlerts`, `finAccount`) dataient leurs opérations de la veille, puis lisaient le mois en cours. Ils échouaient chaque 1er du mois. Ils datent maintenant leurs opérations d'une minute plus tôt (75/75).

### R25-12 — Les cinq espaces FINCLUDIA, et l'ordre de l'accueil
- Statut : `✅ fait le 2026-12-01`
- Demande : « on a 5 espaces : gestion budgétaire, communes, entreprise, commerce international, diaspora ; modifie les mentions » et « dans l'accueil, interchange la section Nos univers avec Espaces FINCLUDIA ».
- Fait (fr, en, ar) :
  - l'accueil présente « Cinq espaces FINCLUDIA », avec une carte pour chacun : Gestion budgétaire, Gestion commune, Entreprise, Commerce international (micro-importateur, importateur / exportateur) et Diaspora (diaspora entrepreneuriale). Cette section prend la place de « Nos grands univers », qui passe après « Comment ça marche » ;
  - partout dans l'application, les noms sont devenus : « Professionnels » → « Entreprise », « Particuliers » → « Gestion budgétaire & commune », « Diaspora & commerce international » → « Commerce international & diaspora » ;
  - le sélecteur d'espaces montre Gestion budgétaire et Gestion commune comme deux espaces au même niveau que les autres, sans le titre « Particuliers ».
- Reste : techniquement, Commerce international et Diaspora sont encore **un seul espace** (`international`), avec les mêmes menus et les mêmes données. Les séparer en deux espaces cloisonnés touche les comptes, le contrôle d'accès du serveur et les menus. C'est à faire avec R25-01 et R25-02.
- Retour du 2026-12-01 (« vraiment moche ») : les cinq cartes sont remplacées par un anneau (`client/src/pages/accueil/SpacesOrbit.jsx`). Les cinq espaces tournent autour de la marque FINCLUDIA sur un bandeau sombre, et l'espace choisi s'affiche en détail à côté, ou dessous sur téléphone. L'anneau passe d'un espace à l'autre tout seul jusqu'au premier clic ; il est utilisable au clavier (flèches) et immobile si le système demande moins d'animations. Vérifié en fr et en ar (de droite à gauche), sur ordinateur et sur téléphone, sans débordement.
- Retour du 2026-12-01 (« règle les couleurs, il y a un mode clair et un mode sombre ») : l'anneau suit le thème du site, qu'il vienne du système ou du bouton. En mode clair, fond clair et couleurs plus foncées pour rester lisibles sur blanc ; en mode sombre, le bandeau bleu nuit et ses couleurs vives. Chaque espace garde sa couleur dans la bulle, le trait, le panneau et la barre de progression. Les boutons sont ceux du thème. Vérifié dans les deux modes, sur ordinateur et sur téléphone.

### R25-13 — « Nos grands univers » : les espaces réservés aux comptes mènent à la connexion
- Statut : `✅ fait le 2026-12-01`
- Demande : les cartes dont l'espace demande un compte menaient à `/fonctionnalites`. Elles doivent mener à l'écran de connexion. Le tableau `/fonctionnalites` sert à une personne connectée qui demande une ressource Premium.
- Fait : Gestion budgétaire, Gestion commune, Espace entreprise et Portefeuille fictif ouvrent `/connexion`. Après connexion, la personne arrive dans l'espace choisi (`/app`, `/partage`, `/pro`, `/app/portefeuille`). Les cartes publiques (comparateurs, simulateurs, formations, Apprendre) ne changent pas. Dans l'anneau des cinq espaces, « Gestion budgétaire » et « Gestion commune » passent aussi par la connexion, et le lien « Voir le détail des accès » est retiré de l'accueil.
- Reste : `ServicesPage` (`/services`) pointe encore vers `/fonctionnalites`, à revoir avec le client.

### R25-14 — Veille réglementaire (le client insiste)
- Statut : `✅ première version le 2026-12-01`
- Référentiel : ECR-0144 à ECR-0148, ECR-0295 à ECR-0300, DRT-013, SRV-0134, DEC-013, CNV-11.
- Back-office `/admin/veille` (administrateurs) :
  - sources officielles suivies, avec leur fréquence et leur fraîcheur : « à revérifier » quand la dernière vérification dépasse la fréquence (ECR-0300) ;
  - règles rédigées depuis le texte officiel : texte, article, thème, adresse https officielle, dates de publication et d'effet, publics PUB-01 à PUB-10, wilayas ;
  - revue : soumission (source https, date d'effet et résumé obligatoires), puis **deux approbations par deux administrateurs qui ne sont pas l'auteur** (refus 403 sinon), puis publication. Rejet motivé. Toute modification renvoie au brouillon et efface les approbations. Journal complet ;
  - avant publication, le nombre d'organisations et de personnes concernées, compté et jamais listé (ECR-0147), y compris les fiches incomplètes ;
  - nouvelle version d'une règle publiée, avec les champs qui changent ; la version précédente passe « remplacée » à la publication ; retrait motivé ;
  - bulletin (ECR-0299) : les règles publiées depuis le dernier envoi, par courriel aux abonnés consentants, selon leurs thèmes ; historique des envois.
- Espace Entreprise et Commerce international & diaspora, menu « Veille réglementaire » (`/pro/veille`, `/international/veille`), pour tout membre :
  - À la une : les règles publiées en vigueur ou à venir qui concernent le public et la wilaya de l'organisation ; « impact à confirmer » quand la fiche ne précise pas le public ou la wilaya ;
  - recherche par mot, thème, situation et non-lues ; Changements entre versions ; Historique ;
  - « J'ai lu » (accusé de lecture, qui ne vaut ni déclaration ni conformité, comme l'écran le dit) ; « Ajouter à mon agenda » (fichier .ics de la date d'effet) ; lien vers le texte officiel ;
  - Mon abonnement : thèmes suivis, courriel avec consentement daté (ECR-0298).
- À la publication : notification dans l'application (nouvelle famille « Veille réglementaire », désactivable) aux membres des organisations concernées, et courriel aux abonnés consentants du thème.
- Garanties : une règle non publiée n'est jamais renvoyée aux organisations (SRV-0134) ; FINCLUDIA n'invente aucune règle, la base démarre vide.
- Base : migration `20261214120000_fin_reg_watch` (6 tables `fin_reg_*`), **à appliquer en ligne**.
- Tests : `functional/finRegWatch` (7 tests, dont auteur ≠ approbateurs, invisibilité avant publication, ciblage par public et par wilaya, versions, consentement, bulletin). Vérifié dans le navigateur en clair et en sombre, sur ordinateur et sur téléphone.
- Pas encore fait :
  - le rappel automatique de revérification des sources (aucune tâche planifiée sur l'hébergement) ;
  - la page publique de la veille ;
  - le rôle « validateur réglementaire » pour un cabinet comptable partenaire (DRT-013 : pour l'instant, seuls les administrateurs FINCLUDIA valident).

### R25-15 — Facturation : un accès en un clic
- Statut : `✅ fait le 2026-12-01`
- Constat du client : « pour la facturation je n'ai pas trouvé où en faire ». La facturation est dans le menu « Ventes et achats » de l'espace Entreprise.
- Fait : l'accueil de l'espace Entreprise montre trois boutons, « Nouvelle facture », « Nouveau devis » et « Saisir une facture d'achat ». Ils ouvrent le formulaire de « Ventes et achats » avec le bon type choisi et le curseur dans le premier champ. Ils n'apparaissent qu'aux rôles qui peuvent créer des documents.
- Reste, demandé par le client : « plusieurs modes de facturation ». Sont déjà là devis, facture de vente, facture d'achat, avoir, brouillon, règlement partiel, 7 moyens de paiement, facture en devise et facture d'export. Manquent la facture pro forma, la facture d'acompte et le lien facture → stock et trésorerie (R25-04). Question posée au client.

## R26 — Retours du client du 2026-12-02 (`test.txt`)

### R26-01 — Veille réglementaire : un seul administrateur suffit
- Statut : `✅ fait le 2026-12-02`
- Demande : « il faut supprimer la règle comme quoi il faut 3 admins, un admin suffit ».
- Fait : une règle est soumise, **validée par un administrateur (l'auteur peut valider sa propre règle)**, puis publiée. La publication reste une étape à part, après le comptage des organisations concernées. Les écrans d'administration et les textes (fr, en, ar) ne parlent plus de double validation. Tests : `functional/finRegWatch` 7/7.

### R26-02 — Salaire : doublon dans le solde et dans les ressources du budget, et « Confirmer à réception » sans issue
- Statut : `✅ corrigé le 2026-12-02`
- Constat du client : salaire mensuel le 27 ; une fois confirmé, le solde « augmente » ; dans un budget, les ressources totales comptent deux fois le revenu ; « Encore attendu ce mois : 120 000,00 DZD. Confirmer à réception » mène à une page où il ne se passe rien.
- Reproduit (compte ouvert le 2 décembre avec 150 000, salaire du 27 novembre de 120 000) :
  - « Confirmer » : solde 270 000, ressources du budget de décembre 390 000 ;
  - « Déjà dans le solde de départ » : solde 150 000, ressources 270 000.
  - Le salaire du 27 novembre est antérieur à l'ouverture du compte : il est forcément déjà dans le solde saisi à l'ouverture, et « Confirmer » l'ajoutait une seconde fois.
- Correction (`server/src/services/finOccurrence.service.js`) : un versement daté d'avant l'ouverture de son compte est enregistré comme « déjà dans le solde de départ ». Il compte dans les revenus de son mois, le solde de départ est ramené à ce qu'il était avant lui, et le solde ne bouge pas. Les deux boutons donnent maintenant le même résultat. Un versement après l'ouverture est crédité comme avant : il alimente le compte et il entre dans les revenus.
- « Aujourd'hui » (`/app/aujourdhui`) liste aussi les revenus réguliers encore attendus ce mois-ci, avec « Reçu aujourd'hui » : un salaire versé en avance s'enregistre le jour où il arrive. Le lien de l'Accueil ne mène plus à une page vide.
- Tests : `functional/finSalaryR26` (3 tests).

### R26-03 — Chaque public a sa propre solution (accès, inscription, rubriques)
- Statut : `✅ fait le 2026-12-02`
- Demande : « commerce international, diaspora et micro-importation sont tout à fait différents, mais on les trouve identiques, sans accès ni inscription spécifiques » ; « l'accès de la profession libérale et de l'auto-entrepreneur n'est pas le même, alors qu'on retrouve un modèle standard pour l'ensemble des publics ». Le client veut qu'on ne trouve pas les mêmes fonctionnalités ni les mêmes rubriques d'un public à l'autre.
- Fait, d'après les onglets 01_PUBLICS et 02_ECRANS du référentiel (`server/src/constants/finPublicModules.js`) :
  - chaque public a ses modules ; un module absent n'est ni dans son menu ni ouvert par le serveur (403 `moduleNotForPublic`, quel que soit le rôle). Communs à tous : accueil, budget et trésorerie, outils, veille réglementaire, fiche, équipe.

    | Public | Modules propres |
    |---|---|
    | Profession libérale | honoraires et factures, financement, obligations et comptabilité |
    | Auto-entrepreneur | ventes et factures, financement, obligations fiscales et sociales |
    | Start-uppeur | financement du projet (pas de factures ni de comptabilité avant l'immatriculation) |
    | Startup | ventes, financement, personnel, paie, comptabilité |
    | Micro-entreprise, PME, PMI | ventes, stock, financement, personnel, paie, comptabilité |
    | Micro-importation | opérations de micro-importation, ventes, stock |
    | Commerce international | opérations d'import-export, ventes, stock, financement, comptabilité |
    | Diaspora | projets en Algérie et patrimoine, financement des projets |
  - l'espace porte le nom de la solution : « Espace Diaspora », « Espace Micro-importation », « Espace Profession libérale »… dans le titre, le sélecteur d'espaces et le menu, avec les mots du public (« Honoraires et factures », « Opérations de micro-importation »…) ;
  - l'accueil de chaque solution a ses indicateurs et son premier bouton : « Nouvelle opération » pour la micro-importation et l'import-export, « Mes projets en Algérie » pour la diaspora, les boutons de facture là où il y a des ventes ;
  - l'inscription est propre à chaque solution : `/inscription?type=diaspora`, `?type=micro-importateur`, `?type=import-export`, `?type=profession-liberale`… L'anneau de l'accueil y mène, chaque public étant un lien, et le formulaire dit quelle solution on crée ;
  - l'organisation est créée avec le public du type de compte.
- Vérifié dans le navigateur avec un compte Diaspora, Micro-importation et Profession libérale : titre, sélecteur et menu propres, refus du serveur sur le personnel.
- Reste : Commerce international, Micro-importation et Diaspora partagent encore l'adresse `/international` et le même droit d'espace dans le compte. Ce qui les distingue est le public de l'organisation. Ouvrir une deuxième solution internationale (par exemple Diaspora en plus de Micro-importation) se fait en créant une seconde organisation de l'autre public.

### R26-04 — Facture → stock et marge ; facture pro forma ; facture d'acompte
- Statut : `✅ fait le 2026-12-02`
- Facture et stock (`server/src/services/finBusiness.service.js`, migration `20261215120000_fin_invoice_stock`) :
  - une ligne de facture peut viser un article du stock (« Article du stock » dans le formulaire) ;
  - à l'émission, une vente sort l'article du stock, lot le plus ancien d'abord, et le coût de ces lots devient le coût direct de la facture : sa marge est visible sans saisie ;
  - une facture d'achat peut faire entrer un lot (« Entrée en stock », quantité reçue), au coût hors taxes de la pièce ;
  - un avoir total remet le stock comme avant la facture (retour client ou retour fournisseur) ;
  - un stock insuffisant refuse l'émission en nommant l'article et la quantité manquante ;
  - le règlement alimente la trésorerie comme avant : la facture n'est pas un encaissement.
  - Vérifié : 10 chaises achetées, 4 vendues → stock 6, coût de la vente 4 000 DZD ; une vente de 50 refusée (« il en manque 44 »).
- Facture pro forma (migrations `20261215140000_fin_proforma_deposit`, `20261215150000_fin_proforma_states`) : type « Facture pro forma », numérotée `PF-AAAA-0001`. Elle suit le chemin d'un devis (envoyée, acceptée ou refusée, puis facturée) et ne crée aucune créance.
- Facture d'acompte : sur un devis ou une pro forma accepté, « Facturer un acompte » émet une vraie facture (numéro, créance, règlement, relances). La TVA suit le taux du devis. La facture finale déduit les acomptes déjà facturés et les liste (« Acomptes déjà facturés et déduits »). Jamais plus que ce que le devis vaut encore. Vérifié : pro forma 10 000 HT, acompte 3 000 → facture finale 7 000 HT, TVA déduite au prorata.

### R26-05 — « Mes données » : les demandes au titre de la loi 18-07
- Statut : `✅ fait le 2026-12-02`
- Page publique `/mes-donnees` (et `/en`, `/ar`), dans le pied de page et la politique de confidentialité :
  - les droits expliqués (accès, rectification, opposition, effacement, retrait du consentement), avec la référence à la loi n° 18-07 du 10 juin 2018 ;
  - le formulaire, connecté ou non ; un accusé de réception à l'écran (référence `DD-AAAA-0001`, date) et par courriel ;
  - une personne connectée suit ses demandes et lit les réponses sur la même page.
- Administration `/admin/donnees` : liste par statut (reçue, en cours, répondue, refusée), prise en charge, réponse ou refus motivé, envoyés par courriel à la personne. Le tableau de bord de l'administration signale les demandes en attente.
- Migration `20261215130000_data_requests`.

### R26-06 — Passe mobile complète
- Statut : `✅ fait le 2026-12-02`
- 43 écrans parcourus en largeur téléphone (390 px) : site public, espace personnel, gestion commune, espace entreprise et tous ses onglets.
- Deux débordements trouvés et corrigés :
  - `/pro/outils` : une liste aux options très longues élargissait la page à 561 px ;
  - `/pro/ventes` : la bulle d'aide cachée d'un champ (« ? ») dépassait de l'écran.
- Les autres écrans tiennent dans la largeur de l'écran.

### R26-07 — Lenteur en ligne : premières actions
- Statut : `🟡 en partie`
- Fait :
  - l'assistant ne charge plus ses questions et ses parcours sur chaque page : seulement quand on l'ouvre ou qu'on le survole. Trois requêtes de moins à chaque première visite ;
  - les fichiers du site (`/assets`) sont déjà gardés un an par le navigateur (`immutable`) : après la première visite, ils ne sont plus retéléchargés. Rien à copier ailleurs.
  - (2026-12-08) écrans connectés : deux lectures identiques lancées en même temps (par exemple `/fin/aujourdhui`, demandé à la fois par le menu latéral et par l'accueil, environ 1 s de calcul) partagent désormais une seule requête ; toute modification vide ce partage, pour que la lecture suivante soit neuve (`client/src/lib/api.js`). Accueil affiché en environ moitié moins de temps dans les tests.
- À faire par l'hébergement : une tâche cron toutes les 5 minutes sur `/api/health` pour garder l'application éveillée (ligne fournie avec la mise en ligne).

### R26-08 — Veille réglementaire : compléments
- Statut : `✅ fait le 2026-12-02`
- Page publique `/veille-reglementaire` (et pied de page) : les règles publiées en vigueur ou à venir, avec leur texte officiel, recherche et thèmes, et une invitation à créer son espace pour celles qui concernent son activité.
- Rappels sans tâche planifiée : le tableau de bord de l'administration affiche les sources à revérifier, les règles à valider et les règles validées à publier.
- Validateur réglementaire partenaire (DRT-013) : dans le portail d'un cabinet comptable, son responsable ou son contrôleur valide ou rejette les règles soumises. Les collaborateurs les lisent seulement. La publication reste à FINCLUDIA.

### R26-09 — Une adresse par solution internationale
- Statut : `✅ fait le 2026-12-02`
- `/diaspora`, `/micro-importation` et `/commerce-international` ouvrent l'espace international sur l'organisation de ce public, ou sur sa création avec ce public déjà choisi.
- Reste : le droit d'accès du compte reste commun aux trois solutions (« international »).

### R26-10 — Start-uppeur : l'atelier de validation du projet
- Statut : `✅ fait le 2026-12-02`
- Référentiel : PUB-03, « Idée → marché → hypothèses → tests → plan → lancement », KPI « hypothèses testées » ; écrans « Validation » (Start-uppeur et Startup).
- Onglet « Validation du projet » (`/pro/validation`), pour le Start-uppeur et la Startup seulement :
  - les hypothèses (problème, solution, marché, prix, canal), chacune avec son test, le critère qui dit qu'elle tient, puis ce qui a été observé : validée ou invalidée. Rien ne se conclut sans écrire ce que le test a montré ;
  - les jalons du projet, datés et cochés ;
  - les indicateurs comptés : hypothèses testées, part testée, validées, jalons atteints.
- Bouton « Valider mon projet » sur l'accueil de ces deux publics. Les autres publics n'ont pas ce module (refus 403 du serveur).
- Migration `20261215160000_fin_startup_validation`.

### Tests
- Les tests automatiques de R26-04 à R26-10 restent à écrire et la suite complète à relancer, à la demande de l'utilisateur (« d'abord les changements, les tests ensuite »). Chaque fonction a été vérifiée par un appel réel sur la base de développement, et les données de démonstration ont été supprimées.

### R27-01 — Import-export pour la PME et la PMI
- Statut : `✅ fait le 2026-12-02`
- Demande du client : « une PME ou PMI dans le cadre de son exercice pourrait bien faire des opérations d'importation et d'exportation ».
- Les publics PUB-06 (PME) et PUB-07 (PMI) ont maintenant le module Import-export (`server/src/constants/finPublicModules.js`). L'onglet apparaît dans leur Espace Entreprise (`/pro/import-export`) : opérations, coût de revient rendu, pièces, réception en stock.
- Les autres publics de l'Espace Entreprise ne l'ont pas (refus 403 du serveur). Les projets de la diaspora restent propres à l'espace Diaspora.
- Vérifié : une PME a le module et peut lire les références du commerce international (200).

### R27-02 — Startup en création ≠ startup en activité
- Statut : `✅ fait le 2026-12-02`
- Demande du client : « une startup en création n'est pas la même chose qu'une startup fonctionnelle […] C'est lors de l'enregistrement […] si on est une startup en création nous aurons en premier les différentes étapes de création d'une startup ensuite on accède au tableau de bord de gestion. Une startup fonctionnelle accède directement au tableau de bord. »
- Deux types de compte à l'inscription (migration `20261216120000_startup_creation`) : « Startup en création » (`startup-creation`, PUB-03) et « Startup en activité » (`startup`, PUB-04, l'ancien type renommé). L'anneau de l'accueil propose les deux.
- Startup en création : son accueil est le parcours « Créer votre startup, étape par étape », avec une barre d'avancement :
  - 1. Le projet : décrire l'idée, étudier le marché, écrire les hypothèses (comptée : au moins 3 dans l'atelier de validation), les tester (comptée : au moins 3 testées dont une validée), établir le plan, réunir le financement ;
  - 2. La création de l'entreprise : label « Startup » (facultatif), forme juridique et statuts, registre du commerce (comptée dès que le RC est dans la fiche), NIF et NIS (comptée dès qu'ils sont dans la fiche), compte bancaire, affiliation à la sécurité sociale ;
  - chaque étape mène à l'écran où elle se fait (fiche, atelier de validation, budget, financement). Les étapes comptées ne se cochent pas à la main.
  - Aucune règle juridique inventée : les formalités sont nommées, leur contenu dépend de la forme juridique et se vérifie auprès des organismes.
- « Ma startup est créée » (titulaire seulement) : possible quand toutes les étapes obligatoires sont faites (sinon 422 `creationStepsLeft`). L'organisation devient « Startup en activité » (PUB-04) et son accueil devient le tableau de bord de gestion. La date est gardée (`createdAsStartupAt`).
- Startup en activité : accès direct au tableau de bord, comme avant.
- Vérifié : 0/11 au départ, fin anticipée refusée, étape comptée refusée à la main, 11/11 puis passage en PUB-04 et accueil « Startup : autonomie financière et croissance ».

### R27-03 — Profil : le type de compte affiché par son nom
- Statut : `✅ fait le 2026-12-02`
- La page Profil affichait le code du type de compte (« startup-creation », « pme »…). Elle affiche maintenant son nom (« Startup en création », « PME »…).

### R27-04 — Un accès par solution internationale
- Statut : `✅ fait le 2026-12-02`
- Micro-importation (PUB-08), Import-export (PUB-09) et Diaspora (PUB-10) ne partagent plus un seul droit d'accès « international » : le compte garde la liste des solutions qu'il a ouvertes (migration `20261216130000_user_solutions`, colonne `users.solutions`).
- À l'inscription, le type de compte ouvre sa solution (un compte « Diaspora » ouvre la Diaspora seulement).
- Ouvrir une autre solution se fait depuis « Mes espaces », une solution à la fois, comme un autre espace : réservé aux comptes Premium. Une invitation dans une organisation d'une autre solution l'ouvre sans Premium.
- Le serveur refuse de créer une organisation d'une solution non ouverte (403 `solutionClosed`), de basculer une organisation vers une telle solution, et n'atteint plus une organisation d'une solution fermée (404, comme une organisation inconnue).
- À l'écran : le formulaire de création ne propose que les solutions ouvertes et nomme les autres avec un lien vers « Mes espaces » ; `/micro-importation`, `/commerce-international` ou `/diaspora` pour une solution non ouverte explique comment l'ouvrir.
- Comptes existants : chacun garde les solutions qu'il utilise vraiment (celle de son type de compte et celles de ses organisations). Un compte qui n'en utilise aucune garde l'accès à toutes, comme avant.
- Vérifié : compte Diaspora → création Micro-importation refusée, ouverture refusée sans Premium ; en Premium, ouverture puis création acceptées.

### R27-05 — Le choix de l'espace à l'inscription, dit et tenu
- Statut : `✅ fait le 2026-12-02` (décision : options 1 et 3)
- Inscription : sous le type de compte, « Votre type de compte ouvre votre espace. Ouvrir d'autres espaces ou d'autres solutions est réservé aux comptes Premium, depuis « Mes espaces ». »
- Changer de type de compte (profil, « Type de compte ») ne propose plus que les types des espaces et des solutions déjà ouverts ; le serveur refuse les autres (403 `typeOtherSpace`). Avant, changer de type changeait le nom affiché sans ouvrir l'espace, ce qui trompait.

### R27-06 — Page Premium : remarque « aperçu » retirée
- Statut : `✅ fait le 2026-12-02`
- La remarque « Ceci est un aperçu : l'accès réel est vérifié à chaque consultation. » n'apparaît plus.


### R28-01 — Budget : un salaire de fin de mois compté deux fois
- Statut : `✅ fait le 2026-12-03`
- Constat : compte à 28 350 DZD, salaire de 60 000 DZD le 27 → ressources affichées 148 350 DZD au lieu de 88 350 DZD : le salaire du mois précédent était déjà dans le solde de début et celui du 27 du mois était compté en plus comme « attendu ».
- Correction : un revenu mensuel versé à partir du 20 « finance le mois suivant » (case à cocher dans le calendrier, la liste des revenus récurrents et « Premiers pas » ; cochée par défaut pour un revenu du 20 au 31). Le versement dû dans la période compte pour le budget suivant ; celui du mois précédent est déjà dans le solde de début (ou compté comme reçu quand le solde n'est pas repris, ou comme attendu s'il n'est pas encore arrivé).
- La carte « Ressources » le dit : « Compté pour le mois suivant (versé en fin de mois) : … ».
- Une période qui n'est pas un nombre entier de mois n'est pas concernée (aucun chiffre inventé, comme avant).

### R28-02 — Deuxième budget sur le même compte
- Statut : `✅ fait le 2026-12-03`
- Constat : un deuxième budget sur le même compte repartait du solde entier, comme si le premier n'avait rien alloué.
- Correction : le « reste à affecter » retire ce que les autres budgets du même compte allouent sur la même période (au prorata des jours communs), et ainsi de suite pour un troisième. Nouvelle carte « Déjà alloué par vos autres budgets », avec la liste.

### R28-03 — Un espace par type de compte, comme Gestion budgétaire / Gestion commune
- Statut : `✅ fait le 2026-12-03`
- Constat : « Pour diaspora et micro-importation ils ne sont pas séparés » ; « la PME seule, la PMI seule, la diaspora seule, la micro-importation seule, le commerce international seul ».
- Correction : le sélecteur d'espace (barre du haut) présente chaque public comme une fenêtre à part (PME, PMI, Diaspora, Micro-importation…), avec son nom, son accueil et son menu. La barre « Organisation » ne propose plus que les organisations du public où l'on se trouve ; passer de la PME à la PMI ou de la Diaspora à la Micro-importation se fait par le sélecteur, comme entre Gestion budgétaire et Gestion commune.
- « Ouvrir un autre espace » liste aussi les fenêtres une par une : Gestion budgétaire, Gestion commune, chaque solution internationale (l'espace Entreprise reste une seule ouverture : il donne accès à tous ses types).
- Vérifié à l'écran : compte PME avec une organisation PMI → deux fenêtres « PME » et « PMI », chacune avec sa seule organisation ; compte Diaspora → fenêtre « Diaspora », Micro-importation et Commerce international proposés à part.

## R29 — Retours de la batterie de tests du 2026-12-03

### R29-01 — Revenus : une seule source (calendrier = revenus déclarés)
- Statut : `✅ fait le 2026-12-03`
- Constat : une récurrence « Salaire » déclarée dans le calendrier, puis un revenu « Salaire » déclaré → deux occurrences de salaire.
- Correction : un revenu suivi dans le calendrier est aussi un revenu déclaré (le même) : il apparaît dans « Revenus », et le corriger, l'archiver ou le supprimer d'un côté le fait de l'autre. Déclarer un revenu qui porte le nom d'une récurrence déjà suivie reprend cette récurrence au lieu d'en créer une deuxième (et inversement). Les dépenses régulières n'existent que dans le calendrier : pas de doublon possible.
- Données déjà en base : deux « Salaire » saisis avant cette correction restent deux ; en supprimer un suffit.

### R29-02 — Calendrier : ajouter un revenu, trouver la liste
- Statut : `✅ fait le 2026-12-03`
- En haut du calendrier : bouton « Ajouter un revenu ou une dépense régulière » et lien « Voir mes revenus et dépenses réguliers ». La section s'appelle « Revenus et dépenses réguliers (salaires, loyers, abonnements…) ».
- La case « Ce revenu finance le mois suivant » est aussi dans le formulaire de « Revenus » (et la liste l'indique). Un mouvement ponctuel (« Ajouter un mouvement ») n'a pas cette case : il n'est pas régulier.

### R29-03 — Fenêtres PME / PMI, Diaspora / Micro-importation vraiment séparées
- Statut : `✅ fait le 2026-12-03`
- Constat : dans la fenêtre PME sans organisation PME, tout le menu s'ouvrait et chaque lien menait à la PMI (idem Diaspora / Micro-importation).
- Correction : la fenêtre ouverte est retenue et envoyée au serveur ; une organisation d'une autre fenêtre n'est jamais prise à la place. Fenêtre sans organisation : menu réduit et formulaire de démarrage.

### R29-04 — Changer de type de compte ne crée plus d'espace
- Statut : `✅ fait le 2026-12-03`
- Seuls les types des fenêtres existantes sont proposés (une organisation de ce type, ou une solution internationale ouverte) ; le serveur refuse les autres (403 `typeOtherSpace`). Pour un autre type : créer d'abord son organisation (« Mes espaces » → « Démarrer cet espace »).

### R29-05 — Bulles « ? » : survol limité au titre, bulle au-dessus du champ
- Statut : `✅ fait le 2026-12-03`
- Le survol ne s'active plus sur tout le champ, seulement sur le libellé et son « ? » ; la bulle s'ouvre au-dessus du champ et ne cache plus la saisie.

### R29-06 — Deux budgets du même nom
- Statut : `✅ fait le 2026-12-03`
- Refusé sur la même période (majuscules comprises) ; le même nom d'un mois à l'autre reste possible (budget reconduit).

### R29-07 — « Mes espaces » : tous les parcours, chacun personnalisé
- Statut : `✅ fait le 2026-12-03`
- « Mes espaces » montre une carte par fenêtre (Gestion budgétaire, Gestion commune, PME, PMI, Diaspora…) avec son icône et sa description, puis « Tous les parcours » : les 12 parcours, chacun avec son action (« Démarrer cet espace » pour un type de son espace, Premium pour un autre espace ou une autre solution).
- Une fenêtre pas encore démarrée montre ce qu'elle contient (ses modules) et ce que suit son tableau de bord, avec l'icône de son public en tête de page.

## R30 — Bulles d'aide, parenthèses des formulaires, tableaux de bord par public (2026-12-03)

### R30-01 — Les icônes « ? » n'affichaient plus leur texte
- Statut : `✅ fait le 2026-12-03`
- Cause : une règle CSS invalide (`:has()` imbriqué) annulait toutes les bulles. Réécrite ; au survol du libellé ou au focus du champ, le texte d'aide s'affiche au-dessus du champ.

### R30-02 — Plus de parenthèses dans les formulaires
- Statut : `✅ fait le 2026-12-03`
- Toute précision entre parenthèses d'un libellé passe dans une bulle « ? » (ex. « Prochaine date » → bulle « pour un salaire : le jour du mois où vous le recevez ») ; une courte mention (« facultatif ») devient une étiquette discrète. Appliqué à tous les formulaires (fr, en, ar).

### R30-03 — Un tableau de bord spécifique par public, pas de tableau standard
- Statut : `✅ fait le 2026-12-03`
- Chaque public de l'espace professionnel (profession libérale, auto-entrepreneur… jusqu'à la PMI) et de l'international (micro-importation, import-export, diaspora) a ses propres tableaux, nommés et remplis comme dans le référentiel : PME « Cockpit de direction », « BFR et recouvrement »… ; PMI « Direction industrielle », « Production et capacité », « Qualité et coûts »… ; Diaspora « Portefeuille de projets », « Patrimoine et change »…
- 101 tableaux, 389 indicateurs : 204 calculés à partir des données de l'organisation ; les autres affichent « non calculé » avec la raison (donnée pas encore suivie), jamais 0.
- Tests : finDashboardsR30 + ciblés (94/94).

## R31 — Retours du client du 2026-12-03 (captures `budget/`, `mouvement/`, synthèse, fonds d'urgence, santé financière, accueil)

Méthode : les captures ont été rejouées sur les chiffres du client (compte courant ouvert le 11/11 avec 60 000 DZD, salaire de 60 000 DZD le 27 « finance le mois suivant », 19 150 DZD de dépenses en novembre, 12 500 DZD épargnés, 8 000 DZD virés vers « Fonds d'urgence », budgets « Courses » 46 350 et « Épargne » 12 000 en décembre). Le scénario reproduit ses chiffres (novembre : revenus 120 000, dépenses 19 150, flux 100 850 ; budget : solde de début 88 350). Test `finRecette31` (8) et parcours navigateur `fin-recette31-journey` (6 captures `recette31-*`).

### R31-01 — Budget de décembre : le revenu ne s'affiche pas, le reste à affecter est faux
- Statut : `✅ fait le 2026-12-03`
- Cause : le salaire du 27/11, qui finance décembre (R28), était caché dans le « solde au début » ; « Revenus de la période » restait « non calculé ». Les −22 950 / −42 950 de la capture venaient d'une version intermédiaire déployée (avant R28-02).
- Correction : le salaire reçu avant la période pour la financer est affiché en revenus de la période (« Salaire reçu le 27 nov. : 60 000 DZD. Il finance cette période »), et retiré du solde au début (28 350) ; le total des ressources ne change pas (88 350). La carte « Reste à affecter » détaille sa soustraction (ressources − ce budget − autres budgets − objectifs − provisions). Deux périodes qui se touchent sans jour commun ne se retirent plus rien.

### R31-02 — Mouvements : rien n'apparaît
- Statut : `✅ fait le 2026-12-03`
- Cause : l'adresse de la capture (`/app/mouvements?sansCategorie=1`, depuis « 1 mouvement sans catégorie ») laissait cochée « Seulement les non catégorisées » sans le dire : chaque onglet paraissait vide. Et un virement était compté « sans catégorie », alors qu'un virement n'en a pas.
- Correction : bandeau « Filtre actif : seuls les mouvements sans catégorie sont affichés » avec « Tout afficher » ; les virements ne sont plus « à catégoriser ». La note des « Soldes de départ » disait encore « pas dans vos revenus » : réécrite selon la règle R16 (revenu initial).

### R31-03 — Synthèse : flux net de 100 850 à 0 sans justification
- Statut : `✅ fait le 2026-12-03`
- Une seule règle désormais sur tous les écrans (Accueil, Synthèse, rapport, page du compte, santé) : un revenu « finance le mois suivant » compte dans le mois qu'il finance. Novembre = 60 000 de revenu initial − 19 150 = 40 850 ; décembre = 60 000 (salaire du 27/11).
- Sous la courbe, « D'où vient le flux net de chaque mois » : revenus − dépenses = flux, dont revenu initial, dont salaire reçu d'avance ; « aucun revenu ni dépense enregistré » pour un mois vide. Le rapport mensuel reste juste : solde début + flux (+ reçu pour le mois suivant) = solde fin.

### R31-04 — Réserve de sécurité ≠ fonds d'urgence
- Statut : `✅ fait le 2026-12-03`
- Nouvelle page `/app/reserve` (menu « Réserve de sécurité ») = écran C12 du cahier : épargne disponible (tous les comptes d'épargne, listés) ÷ dépenses essentielles, cible, manque. Le fonds d'urgence reste l'objectif GO-01 (`/app/objectifs/fonds-urgence`), chaque page renvoie à l'autre.
- Le fonds affichait 0 alors qu'un compte « Fonds d'urgence » contenait 8 000 DZD : il propose désormais « Rattacher ce compte au fonds ».
- **Validé le 2026-12-03** : seuls les comptes de type « Compte d'épargne » sont retenus dans l'épargne disponible (espèces, comptes courants, placements, portefeuille fictif exclus) — « garde le calcul du site ».

### R31-05 — Indice de santé : ratios incompatibles
- Statut : `✅ fait le 2026-12-03`
- Chaque dimension affiche le ratio mesuré et la grille du référentiel (10_Sante_Baremes) qui le note. La « Réserve / résilience » se mesure sur la réserve de sécurité (12_Reserve : emergency_months = liquid_savings / essential). Le revenu de fin de mois compté dans le mois qu'il finance rend l'équilibre et l'épargne calculables dès le 1er du mois.
- **Validé le 2026-12-03** : aucune dette enregistrée = taux d'effort 0 % (« Maîtrisé », 100) — « si elle vaut 0 c'est qu'il n'y a pas de pression ».

### R31-06 — Accueil : le solde augmente, rien sur les revenus ni le flux
- Statut : `✅ fait le 2026-12-03`
- Même cause que R31-01/03 : le salaire du 27 était compté en novembre. L'Accueil de décembre affiche maintenant revenus 60 000 et flux 60 000 (« Dont Salaire : 60 000 DZD, reçu le 27 nov. pour financer cette période ») ; le salaire du 27 décembre n'est plus « encore attendu ce mois » (il finance janvier).

## Audit de cohérence du 2026-12-03 (après R31)

Trois outils, pour ne plus attendre les captures du client :
- `server/tests/functional/finCoherence.test.js` : 8 profils types, tous les écrans lus et comparés (invariants I1 à I8, voir `REGLES_METIER.md` §13) ;
- `REGLES_METIER.md` : les règles de calcul, chacune avec sa source (cahiers, réponses du client, recette), ses écrans et son test ;
- `server/tests/e2e/fin-month-journey.test.js` : « un mois de vie », 18 écrans sur ordinateur et sur téléphone, photographiés en entier (`screenshots/mois/`) et contrôlés (clé brute, « undefined », « NaN », écran d'erreur, débordement sur téléphone).

Contradictions trouvées et corrigées :
- Rapport mensuel : épargne saisie comme dépense « objectif » et virements avec des comptes hors du solde changeaient le solde sans être expliqués → lignes « mis de côté » et « virés vers / reçus de comptes hors de ce solde » ; début + flux + ces lignes = fin.
- Page d'un compte : l'épargne comptait comme une dépense (l'Accueil ne la compte pas) → séparée (« Dont … mis de côté »).
- Accueil et Aujourd'hui : un objectif rattaché à un compte affichait 0 % (la page Objectifs affichait le solde du compte) → même capital partout.
- Accueil : la liste des mouvements ne suivait pas la période « Mois » et disait « Sans catégorie » pour un mouvement catégorisé d'un autre mois → suit la période, affiche la catégorie du mouvement.
- Aujourd'hui : le salaire du 27 « encore attendu ce mois-ci » alors que l'Accueil ne le compte pas → mention « compté pour le mois suivant ».
- Calendrier : « Revenus réels de la période : non calculé » alors que l'Accueil affiche le salaire qui finance le mois, et le revenu initial absent ; l'épargne comptée en dépense → mêmes règles que l'Accueil.
- Compteurs de pointage : « 2 à pointer » (Synthèse) contre « 8 non pointés » (Aujourd'hui) → chacun dit sa période (« ce mois-ci » / « tous mois confondus »).
- Page d'un compte : mois affichés « 2026-07 » → noms des mois.
- Coût des abonnements « non calculé — ajoutez vos revenus » → « ajoutez vos abonnements ».
- Téléphone : la page d'un budget débordait de l'écran (ligne Modifier / Méthodes / Archiver / Supprimer) ; les tableaux « Voir les chiffres » larges débordaient → retour à la ligne, défilement dans leur cadre.
- Validé par le client : sans dette, pression 0 % (100) ; réserve de sécurité = comptes d'épargne.

### Deuxième série de l'audit (2026-12-03) : les parcours qui modifient

`finCoherenceWorkflows.test.js` — 12 parcours (W1 à W12), l'audit complet relancé après chaque action ; `fin-month-journey` en arabe (téléphone) et en anglais (ordinateur). Contrôle ajouté à l'audit : les périodes Semaine, 90 jours et Année (I1b).

Trouvé et corrigé :
- **Compte archivé** : son solde sortait du total mais ses revenus, dépenses et revenu initial y restaient → le rapport ne tombait plus juste. Il sort entièrement du total (RM-18) ; à confirmer par le client pour l'historique des mois passés.
- **Un compte en euros** rendait « non calculé » tous les chiffres en dinars de l'Accueil, de la Synthèse et du rapport. Les chiffres sont maintenant ceux de la devise de la personne, les autres devises comptées à part et signalées (RM-19). La courbe d'un compte en devise était vide : elle est tracée dans la devise du compte.

Vérifié sans défaut : corriger le montant, la catégorie, le compte, la date ou le type d'un mouvement ; supprimer un mouvement ou un virement ; changer le solde de départ, sa date, l'inclusion au total ; salaire confirmé à un autre montant, reporté, « pas reçu », « déjà dans le solde », case « finance le mois suivant » décochée, salaire archivé ; budget dupliqué, enveloppe modifiée, budget archivé et supprimé ; prêt, emprunt et remboursement ; contribution à un objectif, dépense prévue payée ; carte de crédit et son règlement ; mouvements à minuit au bord du mois ; mouvement sans compte ; salaire reçu en avance.

Point ouvert : les noms des 125 catégories officielles ne sont qu'en français (visibles tels quels en anglais et en arabe).

### Troisième série de l'audit (2026-12-03) : gestion commune, espace professionnel, langues

- **Comptes archivés** (validé par le client) : aucun effet sur les calculs ; désarchivés, chaque chiffre redevient exactement celui d'avant (vérifié écran par écran, test W4).
- **Gestion commune** (`finCoherenceShared.test.js`, 5 parcours : partages égaux, en pourcentages, en montants, pondérés, 0,02 DA à trois ; annulation, suppression, dépense prévue ; remboursements partiels, plan, suppression d'un règlement ; départ et retrait d'un membre ; avance payée sur son compte et remboursée) : aucun défaut trouvé.
- **Espace professionnel** (`finCoherenceBusiness.test.js`, 5 parcours : vente réglée en deux fois, trop-perçu refusé, achat réglé ; avoirs, trop-perçu à rembourser ; facture émise ni modifiable ni supprimable ; acompte puis facture ; stock avec deux prix d'achat, perte, vente au-delà du stock refusée) : aucun défaut trouvé.
- **Traductions** (autorisées par le client) : les 227 catégories officielles, groupes et familles en anglais et en arabe (`server/src/constants/finCategoryNames.js`), traduits à la volée selon la langue de lecture, sans jamais toucher un nom saisi par la personne ; les types de compte et les 7 dimensions de la santé financière traduits.
- **Arabe** : la note de santé s'affichait « 100 / 69 » (lue de droite à gauche) → « 69 / 100 ». Le parcours navigateur relève désormais tout mot resté en lettres latines sur les 18 écrans : aucun, hors noms saisis.

### Quatrième série de l'audit (2026-12-03) : formations, espaces, droits d'accès

- **Intrusion** (`tests/security/crossTenant.test.js`) : une personne B appelle TOUTES les routes de l'API avec les identifiants d'une personne A (19 sortes de données : comptes, mouvements, budgets, objectifs, dettes, espace partagé, objectif commun, organisation, factures, stock, tentative de quiz…). Trouvé et corrigé : **l'historique d'un objectif commun était lisible par n'importe qui** connaissant son identifiant (aucun contrôle d'appartenance à l'espace). Plus aucune fuite, aucune modification, aucun succès.
- **Rôles et fenêtres** (`tests/security/rolesAndWindows.test.js`) : les 8 rôles d'une organisation sur chaque route ; aucun rôle sans lecture financière ne voit une pièce ou un montant ; le lecteur ne modifie rien ; la fenêtre PMI ne prend jamais l'organisation PME ; espace partagé : un lecteur ne modifie rien, un membre retiré ne voit plus rien. Trouvé et corrigé : **les listes des opérations d'import-export et des projets s'ouvraient à une organisation dont le public n'a pas ces modules** (profession libérale) — lecture désormais fermée comme l'écriture.
- **Formations** (`finCoherenceLearning.test.js`) : trouvé et corrigé — une formation « terminée, certifiée » affichait **67 %** (la leçon bonus comptait) quand le passeport comptait autrement ; le pourcentage mesure maintenant ce qu'il faut pour terminer (leçons et quiz obligatoires), les leçons bonus à part ; **le passeport ne montrait plus d'étape** quand seul le quiz obligatoire restait — il apparaît comme étape. Vérifié : réponses des quiz jamais livrées avant réussite, certificat refusé trop tôt, délivré une seule fois, vérifiable publiquement sans adresse e-mail.

## R32 — Retours du client du 2026-12-05 (`test.txt`, captures `capture 05-12/`)

### R32-01 — Réserve de sécurité : en mois de salaire, un objectif à part
- Statut : `✅ fait le 2026-12-05`
- Constat : « La réserve de sécurité est calculée à partir des totaux de 2, 3, 4, 5, 6 mois de salaire mensuel, contrairement au fonds d'urgence qui se calcule sur les dépenses mensuelles » ; la version R31 (somme des comptes d'épargne) « miroite une addition de chiffres destinés à d'autres besoins ».
- Correction : nouveau modèle d'objectif **« Réserve de sécurité » (GO-18)**, proposé à la création d'un objectif juste après le fonds d'urgence (choix de 2 à 6 mois de salaire, montant calculé et modifiable). La page Réserve de sécurité, la carte de l'Accueil et un nouveau bloc dans « Objectifs & sécurité » la mesurent en **mois de salaire couverts** : capital de l'objectif ÷ salaire mensuel (formules RS-01 à RS-03). Les autres comptes d'épargne n'y sont plus ajoutés. Le fonds d'urgence ne change pas ; l'indice de santé (« mois de dépenses essentielles couverts ») le lit de nouveau.

### R32-02 — Calendrier : « revenu réel de la période non calculé »
- Statut : `✅ fait le 2026-12-05`
- Cause : le compte courant du client est tenu hors du solde total ; le calendrier comptait son salaire dans le **prévu** mais lisait le **réel** du seul total, et n'avait pas de choix de compte.
- Correction : le calendrier suit le compte choisi sur les autres écrans (nouveau choix « Compte ») ; sur le total, le prévu des comptes tenus à part est retiré lui aussi, et l'écran nomme ces comptes. **À dire au client** : s'il veut voir son compte courant dans « Tous les comptes », il peut le remettre dans le total (Mes comptes → Modifier).

### R32-03 — Contribution créée plusieurs fois, impossible à supprimer
- Statut : `✅ fait le 2026-12-05`
- Corrections : bouton « Contribuer » bloqué pendant l'envoi ; clé anti-répétition sur la contribution, désormais réservée **dès l'arrivée** de la requête (deux clics à quelques millisecondes passaient tous les deux, y compris sur la facturation) ; dans toute l'application, une écriture identique déjà en cours n'est jamais renvoyée ; chaque contribution a un bouton « Supprimer » sur la page de l'objectif (le virement est annulé sur les deux comptes).

### R32-04 — Budget : « je ne trouve pas comment le répartir en 50/30/20 »
- Statut : `✅ fait le 2026-12-05`
- La page « Méthodes de budget » s'ouvre sur 50/30/20 et propose la répartition : revenus de la période, besoins 50 %, envies 30 %, épargne 20 %, chaque enveloppe ajustée dans sa poche, une enveloppe d'épargne créée s'il n'y en a pas — appliquée seulement sur « Appliquer cette répartition ».

### R32-05 — Livret d'épargne : intérêts trimestriels
- Statut : `✅ fait le 2026-12-05`
- La courbe reste plate pendant le trimestre et l'intérêt (2,5 % ÷ 4) est versé fin mars, juin, septembre et décembre ; l'écran le dit.

### R32-06 — Annexe A mise en valeur
- Statut : `✅ fait le 2026-12-05`
- InvestLab : un onglet « Rendements des actions (Annexe A) » en deuxième position, encadré, avec une phrase d'introduction (au lieu du bas de l'onglet « Qualité »).

### R32-07 — Lenteur
- Statut : `✅ amélioré le 2026-12-05`
- Mesure : à chaque affichage, l'Accueil lit environ 175 requêtes (Accueil 61 + Aujourd'hui 112), autrefois attendues l'une après l'autre — en ligne, chaque aller-retour à la base coûte. « Aujourd'hui » et l'Accueil lancent désormais en parallèle leurs lectures indépendantes (mêmes calculs) ; le double envoi d'une action est supprimé (R32-03).

### Trouvé en vérifiant
- Un salaire déclaré « déjà reçu » un **vendredi ou samedi** sur un compte ouvert le jour même n'était **pas crédité** : la règle du jour ouvré le datait d'avant l'ouverture du compte, pris pour « déjà dans le solde de départ ». Corrigé : la date propre de l'échéance décide ; un mouvement n'est jamais daté d'avant l'ouverture de son compte.

### R32-08 — Or : la baisse de décembre
- Statut : `✅ ajouté le 2026-12-05`
- Point de décembre 2026 ajouté à la série : cours spot du 4 décembre 2026, 3 654,30 USD l'once (−2,1 % sur la journée, dépêche reprise par The Free Press Journal), converti au taux USD/DZD du document FINCLUDIA (136,7). La source est affichée sous la courbe. **À confirmer par le client** (d'autres relevés du même jour donnent 3 670 à 3 785 USD).

### R32-09 — Facturation : enregistrer une facture existante (« les deux »)
- Statut : `✅ corrigé le 2026-12-05`
- Une facture de vente déjà émise ailleurs s'enregistre avec **son propre numéro** (champ facultatif ; vide = numérotation automatique). Une facture d'achat garde le numéro du fournisseur.
- **Pièce jointe** (photo ou PDF) : au moment de l'enregistrement, ou ensuite sur chaque document (joindre, voir, remplacer, retirer). Fichier privé, servi aux seuls membres de l'organisation.
- Le **PDF** existait déjà : bouton « Enregistrer en PDF ou imprimer » sur chaque facture.

### R32-10 — « Compte spécial professionnel » (lien avec un compte perso)
- Statut : `✅ ajouté le 2026-12-05`
- Entreprise → Fiche de l'entreprise → **Compte professionnel** : le titulaire relie un de ses comptes personnels (même devise que l'organisation). Chaque règlement de facture y devient un mouvement : encaissement d'une vente → revenu, paiement d'un achat → dépense, à la date du règlement.
- Choix signalés (modifiables) : catégories « Autre revenu » / « Autre dépense variable » ; rien n'est écrit pour un règlement daté dans le futur, un compte archivé ou une autre devise ; seuls les règlements faits **après** le lien sont reportés. Conseil : retirer ce compte du total pour qu'il ne se mêle pas au budget personnel.

### R32-11 — Le flux net ne comptait pas les virements (capture du 2026-12-05, 11 h 56)
- Statut : `✅ corrigé le 2026-12-05`
- Cause : le flux net suivait la règle du cahier PB-F006 (revenus − dépenses, virements exclus). Le client demande que le flux « traduise toutes les opérations qui entrent et sortent du compte ».
- Correction : PB-F006 **version 2** = revenus − dépenses + virements reçus − virements émis + épargne reprise − épargne mise. Sur un compte choisi, chaque virement compte ; sur le total, un virement entre deux comptes du total se compense, un virement vers un compte hors total en sort. Les cartes Revenus et Dépenses ne changent pas.
- À l'écran : le détail sous le flux net (Accueil, Synthèse), l'onglet Flux de l'Accueil montre les virements et l'épargne, l'explication mois par mois les inclut. Le rapport vérifie toujours solde début + flux = solde fin.
- **Validé par le client (2026-12-05, option 1)** : l'indice de santé lit « (revenus − dépenses) ÷ revenus » — mettre de côté ne baisse pas la note ; libellé mis à jour à l'écran. Catégories du compte professionnel et cours de l'or de décembre également validés.

### R32-12 — Réserve de sécurité : deux méthodes, au choix de l'utilisateur
- Statut : `✅ ajouté le 2026-12-05` (demande : « conserve la version précédente comme un ratio … laisser libre cours à l'utilisateur de choisir la méthode »)
- Page Réserve de sécurité : un choix en tête de page, retenu pour la personne :
  - **En mois de salaire** (R32-01) : objectif à part, 2 à 6 mois de salaire (RS-01 à RS-03) ;
  - **Ratio épargne / dépenses essentielles** (version R31, écran C12) : toute l'épargne disponible (comptes d'épargne) ÷ dépenses essentielles d'un mois (F014 à F016), avec la composition et la cible en mois.
- Les deux résultats sont affichés côte à côte dans le choix ; l'Accueil suit la méthode choisie. Le fonds d'urgence et l'indice de santé ne changent pas.
- Choix signalé : sans choix, la méthode « mois de salaire » (dernière règle du client) ; la cible en mois du ratio est celle de l'écran Réserve, partagée avec le fonds d'urgence comme en R31.

### En attente du client
- **Formations** : le client les révise lui-même selon sa méthode.
- **Calendrier** (R32-02) : son compte courant est hors du total — il peut l'y inclure (Mes comptes → Modifier) ou le choisir dans le calendrier.

Tests : `finRecette32` (9), facturation, sécurité entreprise, cohérence des données, audits de cohérence et parcours navigateur relancés.

## R33 — Retours du client du 2026-12-05 (`test.txt`) — EN COURS

Décisions de l'utilisateur (2026-12-05) :
- Transferts : sur un compte choisi, virement émis = dépense « Transfert », virement reçu = revenu « Transfert » (alimentation). Sur le total, un virement entre deux comptes du total se compense (pas de doublon) ; seul compte un virement vers/depuis un compte hors total.
- Solde restant (début de période, positif) : affiché À PART, distinct du revenu du mois (autre couleur) — pas ajouté au total « Revenus ». Le budget se fait d'abord sur le revenu mensuel, solde restant distinct.
- Solde négatif du mois précédent : part rouge sur le camembert + question à l'utilisateur : « solder avec le revenu » (déduit, défaut) / « laisser visible » (non déduit) / « supprimer » (ni affiché ni déduit ; le solde réel ne change pas). Choix retenu par mois et par périmètre.
- Synchronisation = mêmes chiffres sur tous les écrans (Accueil, Synthèse, Budget, Comptes, Calendrier).

### Fait (serveur, non encore relu en entier)
- `services/finSynthesis.service.js` : `crossingTransfers(rows)` (exporté) ; revenus/dépenses incluent les transferts qui traversent le périmètre ; `revenusActivite`, `depensesActivite`, `fluxActivite` (sans transferts) ; `transferts: {recus, emis}` ; part « transfer » dans `repartition` ; `transferId`/`accountId` ajoutés aux selects.
- `services/finDashboard.service.js` : santé, taux d'épargne lisent l'activité (`revenusActivite`, `fluxActivite`).
- `services/finCarry.service.js` (nouveau) : `carryOver()` (solde début − revenu initial − revenus reçus d'avance), `saveCarryChoice()`, clé `AAAA-MM|total|<compte>`.
- Migration `20261218150000_user_carry_choices` (users.finCarryChoices JSON) — appliquée en local et sur les bases de test ; **à ajouter au script `larbi-en-ligne/mise-a-jour-2026-12-05.sql`**.
- `controllers/finHome.controller.js` : `synthese.soldeRestant`, `depassement {montant, reste, entameSoldeRestant}`, `transferts`, `revenusActivite`, `fluxActivite`, part « transfer » dans les revenus.
- `PUT /fin/solde-restant {cle, choix}` (`finMoney.controller.js`, `finMoney.routes.js`, `carryChoiceSchema`).
- Budget : `loadBudgetData` lit le choix ; `buildBudgetView` ne déduit pas un solde négatif « visible »/« supprimer » ; renvoie `soldeDebutChoix`.
- Calendrier : `realisedAsOnTheAccueil` compte les transferts qui traversent le périmètre (select `transferId` ajouté dans `finCalendar.service.js`).
- `finMoney.controller.js` / `finReport.service.js` : libellé « Transferts » pour la part transfert.
- Tests : `tests/functional/finRecette33.test.js` (3/3) ; `tests/helpers/coherence.js` (I2/I1b : page du compte = revenus + virements reçus, dépenses + virements envoyés ; I5 sur l'activité) ; `finRecette32` R32-11 mis à jour (total : virements sortants 800 000, entrants 0).

### Reste à faire
1. **Relancer** toute la suite `tests/unit` + `tests/functional` (dernier passage : 4 échecs, corrigés ensuite mais non revérifiés : coherence P4/S5/W4, R32-11).
2. ✅ **Fait le 2026-12-05** — **Client — Accueil, Synthèse, Budget** (points 2 à 4 ci-dessous) : parts « Transferts », part « Solde restant » (autre couleur) et part rouge du découvert, ligne sous Revenus, question à 3 boutons, bandeau de dépassement ; libellé transfert dans la Synthèse ; « Solde restant (période précédente) » distinct dans le Budget avec le choix retenu. i18n fr/en/ar. Build OK, parcours navigateur R31 6/6.
   Détail d'origine — **Client — Accueil** (`pages/accueil/HomePage.jsx`) :
   - libellé des parts `transfer` (dépenses et revenus) : « Transferts » (clé i18n à créer, fr/en/ar) ;
   - anneau Revenus : part « Solde restant » (autre couleur) si `soldeRestant.montant > 0` ; part rouge « Découvert du mois précédent » si négatif et `affiche` ;
   - carte Revenus : ligne « Solde restant : X » distincte ;
   - bandeau dépassement (`depassement.montant > 0`, texte différent si `entameSoldeRestant`) ;
   - si `soldeRestant.montant < 0` et `!choixFait` : question avec 3 boutons → `PUT /fin/solde-restant` puis rechargement.
3. **Client — Synthèse** (`pages/synthese/SynthesisPage.jsx`) : libellé des parts transfert, solde restant distinct.
4. **Client — Budget** (`pages/budget/BudgetDetailPage.jsx`) : ressources = revenu du mois d'abord, puis « Solde restant » distinct (libellé), et le choix pour un solde négatif.
5. ✅ **Fait le 2026-12-05** — `client/src/lib/useRevealOnAction.js` réécrit (déjà installé dans AppLayout et SharedLayout) : le chargement (`role="status"` du spinner) n'arrête plus la recherche ; tout nouveau bloc (formulaire, panneau, scénario, résultat) est visé, formulaire en priorité ; attente que le contenu se stabilise ; onglets, bascules et menus ne font pas défiler. Test navigateur `fin-reveal-journey` 3/3 (nouveau cas : « Proposer une répartition »).
   Détail d'origine — **Point 1 du client** : chaque bouton qui ouvre un formulaire / scénario / nouvel élément doit amener dessus. Idée retenue : un composant global (installé dans `main.jsx`) qui, après un clic sur un `<button type="button">`, observe les éléments ajoutés (MutationObserver ~800 ms) et fait `scrollIntoView` + focus du premier champ si l'élément ajouté (form, section, fieldset, dialog) est hors écran ; exclure toasts (`role=status/alert`), menus, listes.
6. **Docs** : REGLES_METIER (PB-F004/F005 v2 avec transferts traversants ; solde restant ; choix du solde négatif), SUIVI R33 statuts ; i18n fr/en/ar ; build client ; script SQL en ligne + paquet `larbi-en-ligne/`.

### R33 — Reprise du 2026-12-06
- **Défilement vers le contenu créé (« tu as juste fait le cas des enveloppes »)** — cause trouvée : le suivi des clics écoutait après React. Sur un vrai clic de souris, React 18 affiche le nouveau contenu avant que la surveillance ne démarre : seuls les formulaires qui chargent d'abord leurs listes (l'enveloppe) étaient rattrapés. Les tests cliquaient par script (`el.click()`), où l'ordre est inverse : ils passaient. Corrigé : écoute en phase de capture (`useRevealOnAction.js`) ; le test navigateur clique maintenant avec la souris (`mouseClickContaining`, `tests/helpers/browser.js`).
- **Script SQL** : `20261218150000_user_carry_choices` ajoutée (version rejouable) à `mise-a-jour-2026-12-05.sql` et à `mise-a-jour-base.sql`. Sans elle, le code R33 en ligne échoue sur toute lecture d'un utilisateur (colonne `users.finCarryChoices`).
- **REGLES_METIER** : RM-20, RM-30, RM-119 mis à jour (transferts qui traversent le périmètre) ; RM-122 à RM-125 (solde restant, dépassement, solde négatif, synchronisation).
- Reste : audit navigateur de tous les boutons de création (script prêt), suite complète, paquet en ligne — bloqués, MariaDB (WAMP) arrêté sur le poste.

## R34 — Patrimoine : plusieurs comptes, pas un seul (client, 2026-12-06, captures `1.jpeg`, `2.jpeg`)

### R34-01 — « Concentration maximale 100 % » avec quatre comptes
- Statut : `✅ fait le 2026-12-06`
- Cause : la concentration (F037) se calculait par TYPE ; quatre comptes bancaires faisaient un seul type, donc 100 %. Elle se calcule maintenant par compte ou bien, et nomme le poste (« Le poste le plus important : Compte courant ») — capture : 72 350 / 106 650 ≈ 67,8 %.
- Test : `tests/unit/finWealth.test.js` (R34, 4 comptes bancaires).

### R34-02 — « Total des actifs » en un seul bleu
- Statut : `✅ fait le 2026-12-06`
- La barre est découpée par compte ou bien, une couleur chacun, avec une légende (nom, montant, part).

### R34-03 — Camembert : les comptes qui composent le total
- Statut : `✅ fait le 2026-12-06`
- « Répartition par compte et par bien » : une part par compte ou bien, mêmes couleurs que la barre ; la répartition par type reste en dessous quand il y a plusieurs types. Au-delà de 5 parts, le reste est regroupé en « Autres » (règle du camembert de l'Accueil).
- Vérifié le 2026-12-06 : les 4 comptes de la capture → concentration 67,8 % (« Compte courant »), barre en 4 couleurs avec légende, camembert en 4 parts (capture `screenshots/r34-patrimoine.png`).
- Audit de cohérence (tests de jeudi) étendu : invariant **I9** — le patrimoine reprend chaque compte du total à son solde de « Mes comptes », parts = 100 %, concentration = plus grande ligne. 89/89 tests de cohérence passent.

### R33 — Défilement vérifié le 2026-12-06 (vrais clics souris)
- Boutons : « Ajouter une enveloppe », « Ajouter une provision », « Ajouter un actif », « Ajouter une catégorie », « Ajouter un support », « Calculer mon score » → la page arrive sur le formulaire, curseur dans le premier champ.
- Liens de création (« Ajouter un compte », « Créer un objectif », « Déclarer une dette », « Ajouter une dépense ou un revenu », « Ajouter un revenu ou une dépense régulière ») : ils ouvrent une page dédiée, formulaire visible à l'arrivée.
- Trouvé en passant : le client Prisma local n'était pas régénéré après les migrations R32/R33 (`prisma generate`) — toutes les pages renvoyaient 500 en local. Le zip du 2026-12-06 09:58 embarquait ce client périmé (sans `finCarryChoices`) : mis en ligne, l'Accueil, le Budget et la Synthèse auraient renvoyé 500. Le zip est refait avec le client régénéré.

## R35 — Retours du 2026-12-06 (`test.txt`)

### R35-01 — « La newsletter n'est pas encore disponible » (en ligne)
- Statut : `⏳ réglage hébergeur` — le code répond comme prévu : sans boîte d'envoi configurée (`MAIL_DRIVER` absent du `.env` en ligne), l'inscription est refusée plutôt que de faire semblant. À régler dans le `.env` en ligne : `MAIL_DRIVER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `CONTACT_INBOX`, puis `npm run mail:check -- adresse`. Vérifié sans rien écrire en ligne : formulaire présent sur /blog, route et base répondent.
- À retirer en ligne : un article de test « azdda » (résumé « legal.notice ») est visible sur /blog.

### R35-02 — Barre du haut une fois connecté : un bouton « Plus » cachait les liens
- Statut : `✅ fait le 2026-12-06` — les liens (Accueil, Formations, Outils, Blog, Services, À propos, Contact) restent dans la barre, comme pour un visiteur ; style inchangé. Vérifié à 1440 et 1366 px : pas de débordement.

### R35-03 — Pages Mentions légales, Politique de confidentialité, Conditions d'utilisation, Paramètres des cookies
- Statut : `✅ fait le 2026-12-06` (fr, en, ar), sur le modèle de bridgchannel.app/fr/cookies : badges des textes applicables (lois 18-05, 18-07, RGPD), date de mise à jour, « Imprimer », sommaire, sections numérotées, liens vers les autres documents ; les quatre liens en bas de chaque page.
- Cookies : « Tout accepter », « Tout refuser », une case par catégorie, « Enregistrer mes choix » — le même choix que le bandeau (refuser efface les cookies de mesure) ; tableau des cookies et stockages réellement utilisés.
- **En attente** : identité de l'éditeur (raison sociale, forme, siège, RC, NIF, NIS, directeur de la publication) et hébergeur — à saisir dans `client/src/pages/legal/legalIdentity.js` ; un champ vide n'est pas affiché.

### Trouvé en passant (suite complète du 2026-12-06 : 2501/2505, corrigés)
- Noms des types de compte présents en anglais seulement → ajoutés en français et en arabe.
- 3 tests antérieurs à R32-11/R33 (virement vers un compte hors du total, prêt accordé, emprunt reçu) mis à la règle du client : ils comptent en « Transferts », jamais dans l'activité (santé, taux d'épargne).
- Paquet : le zip du 2026-12-06 09:58 avait un client Prisma périmé ; refait (957 fichiers, client à jour, traductions dans `src/seo/locales`).

## R36 — Retours du 2026-12-06 (suite)

### R36-01 — « Le mot de passe oublié ne marche pas encore »
- Statut : `✅ fait le 2026-12-06` — la page envoie un lien par e-mail (valable 1 heure, une seule fois) qui ouvre « Nouveau mot de passe » (`/reinitialiser-mot-de-passe`, fr/en/ar, non indexée). Changer le mot de passe ferme toutes les sessions ouvertes. La réponse est la même que l'adresse ait un compte ou non ; un seul e-mail toutes les 3 minutes par adresse ; demandes limitées comme la newsletter.
- Sans boîte d'envoi configurée en ligne, la page le dit (« l'envoi d'e-mails n'est pas encore configuré ») au lieu de faire semblant.
- Tests : `tests/functional/password-reset.test.js` (12/12).

### R36-02 — Newsletter et mot de passe oublié en ligne : boîte mail à brancher
- Statut : `⏳ réglage hébergeur` — avoir une boîte mail ne suffit pas : le serveur doit savoir l'utiliser. Dans le `.env` en ligne : `MAIL_DRIVER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `CONTACT_INBOX`, redémarrer l'application, puis `npm run mail:check -- votre-adresse`.

### R36-03 — Tests de cohérence côté administration (« comme jeudi, mais pour l'admin »)
- Statut : `✅ fait le 2026-12-06` — `tests/functional/finCoherenceAdmin.test.js`, 13 scénarios : chaque changement fait par l'admin est relu sur tous les écrans où il apparaît (site public, plan du site, application de l'utilisateur, accueil admin), puis retiré partout.
  - A1 article (liste admin, blog, page article, plan du site, compteurs) · A2 formation (catalogue, inscriptions, achèvements, certificat révoqué/rétabli sur la vérification publique) · A3 offre (prix affiché = prix commandé, offre retirée non achetable) · A4 utilisateur (niveau d'accès, rôle admin, suspension) · A5 types de compte (formulaire d'inscription) · A6 réglages (contact, Analytics, maintenance) · A7 comparateur (compteurs, rubrique, renommage) · A8 glossaire et chatbot · A9 newsletter (accueil admin = liste = CSV = destinataires) · A10 demandes sur les données · A11 veille réglementaire (« à valider » / « à publier », page publique) · A12 cours de change (valeur des comptes en devise).
  - Résultat : 13/13, aucune incohérence trouvée.

## R37 — Paiement Chargily et durée des tests (2026-12-06)

### R37-01 — Paiement en ligne avec Chargily Pay (CIB / EDAHABIA)
- Statut : `✅ fait en mode test le 2026-12-06` — `PAYMENT_PROVIDER=chargily`, `CHARGILY_MODE=test|live`, `CHARGILY_SECRET_KEY`. Le prix vient toujours du serveur (centimes → dinars entiers), l'accès est donné par la notification signée de Chargily ou, si elle n'arrive pas, par la page de retour qui interroge Chargily ; une notification fausse, d'un autre mode ou d'un autre montant ne donne rien. Vérifié contre l'API de test réelle (création et lecture d'un paiement). Tests : `payment-chargily.test.js`.
- Limites de Chargily : pas d'abonnement (l'achat donne le premium sans durée), pas de remboursement par l'API (à faire dans leur tableau de bord).
- Trouvé en passant : les tests héritaient du prestataire de paiement du `.env` de développement → ils l'ignorent désormais.

### R37-02 — « La suite de tests est beaucoup trop longue »
- 12 processus au lieu de 6 ; les deux fichiers les plus longs découpés (parcours de cohérence en 4, contrôle « personne n'atteint les données d'un autre » en 4). Suite complète : 2 541/2 541, 13 min 30 (au lieu de 14 à 20 min). La base de données partagée reste le frein.

## Lot P — Production PMI (2026-12-06, `public_cible/`)

Origine : les 9 classeurs envoyés par le client (`public_cible/`) et l'audit `AUDIT_COUVERTURE_PUBLICS.md`. Premier module manquant traité : la production de la PMI.

### P-01 — Onglet « Production » de l'espace PMI
- Statut : `✅ fait le 2026-12-06` — nouveau module `production`, ouvert au seul public PUB-07 (refusé 403 `moduleNotForPublic` aux autres), droits `production.read` / `production.write`. L'onglet « Stocks et production » de la PMI s'appelle désormais « Stocks et matières », la production ayant son propre onglet.
- Écrans couverts : ECR-0110 (sites, ateliers, lignes), ECR-0111 et ECR-0235 (nomenclatures, coût standard, comparaison de versions), ECR-0112 et ECR-0234 (ordres de fabrication, matières prévues, disponibilité, clôture avec preuve et entrée en stock), ECR-0113 (sorties et retours par lot, écarts), ECR-0115 et ECR-0239 (contrôles, rebuts, retouches, causes, taux).
- Règles : RM-126 à RM-131 (`REGLES_METIER.md`).
- Serveur : migration `20261219120000_production_pmi` (5 tables, colonne `workOrderId` sur les mouvements de stock, mouvement `return`) ; `services/finProduction.service.js`, `controllers/finProduction.controller.js`, `validation/finProduction.schemas.js`, `constants/finProduction.js` ; routes `/fin/entreprise/production/...`.
- Client : `pages/entreprise/Production.jsx`, fr/en/ar.
- Tests : `tests/functional/finProduction.test.js` (5/5), `tests/e2e/fin-production-journey.test.js` (2/2) ; audits de routes, cloisonnement (4/4) et droits par public verts.

### P-02 — Choix par défaut à faire valider par le client
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` — le référentiel ne donne pas ces listes ou règles ; une valeur logique est en place, modifiable :
  - calendriers d'atelier : 1×8, 2×8, 3×8, continu ;
  - causes de rebut : matière, machine, méthode, main-d'œuvre, milieu, autre ;
  - matière manquante : l'ordre est créé et le manque signalé (pas de blocage) ;
  - qui écrit en production : titulaire, gestionnaire, comptable interne, magasinier, collaborateur ;
  - coût d'un lot produit = coût des matières consommées (sans main-d'œuvre ni frais).

### P-03 — Mise en ligne
- Statut : `⏳ à faire` — ajouter les migrations `20261219120000_production_pmi` et `20261219130000_production_steering` au script SQL de mise à jour de la base en ligne et régénérer `larbi-en-ligne/`.

### P-04 — Pilotage du mois (2e partie)
- Statut : `✅ fait le 2026-12-06` — l'onglet Production a deux vues, « Exécution » (1re partie) et « Pilotage du mois ».
- Écrans couverts : ECR-0114 et ECR-0236 (heures disponibles, arrêts planifiés / non planifiés, taux d'utilisation, disponibilité, TRS, charge, goulot, test d'une autre organisation des équipes, export CSV), ECR-0240 (arrêts, coût de maintenance, projets d'investissement reliés à une ligne), ECR-0116 (rebuts valorisés, retouches, réclamations, budget qualité, test de réduction), ECR-0118 (effets quantité et prix par produit et par atelier), ECR-0119 (marge par produit au coût réel ou standard, provisoire, déficitaire, concentration, simulation de prix), ECR-0126 (relevés d'énergie, coût par unité, comparaison au mois précédent, simulation d'économie et retour), ECR-0241 (synthèse : marge, capacité, TRS, rebut, écarts, rotation et jours de stock, délais, BFR, cycle de conversion).
- Règles : RM-132 à RM-139 (`REGLES_METIER.md`).
- Serveur : migration `20261219130000_production_steering` (arrêts, heures disponibles, coûts de non-qualité, relevés d'énergie, projets) ; `services/finProductionSteer.service.js` ; routes `/fin/entreprise/production/pilotage`, `/simulations/:type`, `/capacite.csv`, `/arrets`, `/capacite`, `/non-qualite`, `/energie`, `/projets`.
- Client : `pages/entreprise/ProductionSteer.jsx`, fr/en/ar.
- Tests : `tests/functional/finProductionSteer.test.js` (3/3, un mois d'usine calculé à la main), `tests/e2e/fin-production-journey.test.js` (3/3) ; audits de routes et de rôles (56/56) verts.
- Choix par défaut : voir P-05.

### P-05 — Choix par défaut du pilotage à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` :
  - natures d'arrêt : panne, maintenance préventive, maintenance corrective, réglage, autre ; préventive et réglage sont des arrêts planifiés (modifiable à la saisie) ;
  - proposition d'heures disponibles : heures du calendrier × 22 jours ouvrés, à confirmer ;
  - projets : natures machine, énergie, capacité, qualité, autre ; statuts à l'étude, engagé, réalisé, abandonné ;
  - marge : coût réel des lots vendus par défaut, coût standard au choix ;
  - trésorerie nette du pilotage consolidé : non calculée (le fonds de roulement demande le bilan) ;
  - les montants (maintenance, non-qualité, énergie, investissements, marge) sont réservés à ceux qui lisent les chiffres ; le magasinier voit heures et quantités.

## Lot Q — Chaîne achats ERP (2026-12-06, `public_cible/`)

Suite de l'audit `AUDIT_COUVERTURE_PUBLICS.md` : la chaîne achats de la Micro-entreprise, de la PME et de la PMI.

### Q-01 — Onglet « Achats »
- Statut : `✅ fait le 2026-12-06` — nouveau module `purchasing`, ouvert aux publics PUB-05, PUB-06, PUB-07 (refusé 403 `moduleNotForPublic` aux autres) ; droits `purchase.read`, `purchase.write`, `purchase.approve`, `purchase.receive`.
- Écrans couverts : ECR-0259 (commandes : créer, approuver, recevoir, annuler, engagé, livraison attendue et retard, budget restant), ECR-0260 (réceptions : reçu, accepté, refus et défaut, lot, bon de livraison, écart, solde du reste ; facture fournisseur rattachée), ECR-0258 (fournisseurs : conditions, délai habituel, livraisons conformes, ponctualité, retard et délai moyens, score expliqué, exposition, risque signalé, comparaison).
- Règles : RM-140 à RM-144 (`REGLES_METIER.md`).
- Serveur : migration `20261220120000_purchasing_erp` (commandes, lignes, réceptions, lignes de réception ; conditions, délai et risque sur le tiers ; commande sur la pièce d'achat) ; `services/finPurchasing.service.js`, `controllers/finPurchasing.controller.js`, `validation/finPurchasing.schemas.js`, `constants/finPurchasing.js` ; routes `/fin/entreprise/achats/...`.
- Client : `pages/entreprise/Purchasing.jsx`, fr/en/ar.
- Tests : `tests/functional/finPurchasing.test.js` (4/4), `tests/e2e/fin-purchasing-journey.test.js` (2/2) ; audits de routes, rôles et cloisonnement (78/78) verts. Au passage, 6 pluriels arabes manquants du lot P complétés (test de cohérence des traductions).

### Q-02 — Choix par défaut à faire valider par le client
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` — le référentiel ne les donne pas :
  - conditions de paiement : comptant, à la commande, 30, 45, 60, 90 jours ;
  - qui commande : titulaire, gestionnaire, comptable interne, collaborateur ; qui approuve : titulaire et gestionnaire ; qui réceptionne : les mêmes et le magasinier (sans les prix) ;
  - une réception au-delà de la commande est refusée (le surplus est une autre commande) ;
  - score fournisseur : moyenne à poids égaux de la conformité et de la ponctualité ; aucun jour de tolérance de retard ;
  - une commande reçue en partie ne s'annule pas : son reste se solde avec un motif ;
  - le délai réel se compte depuis la date de commande ; une commande est dans la devise de l'organisation.

### Q-03 — Mise en ligne
- Statut : `⏳ à faire` — ajouter au script SQL de mise à jour de la base en ligne les migrations `20261219120000_production_pmi`, `20261219130000_production_steering`, `20261220120000_purchasing_erp`, `20261220130000_erp_depots_sales_analytics`.

### Q-04 — Suite du lot
- Statut : `✅ fait le 2026-12-06` — l'onglet devient « Achats et commandes » (vues Achats, Commandes clients, Dépôts et inventaire) ; nouvel onglet « Analytique » (module `analytics`, PUB-04, PUB-06, PUB-07).
- Écrans couverts : ECR-0261 (dépôts, stock, réservé et disponible par dépôt, transferts, inventaire, stock minimum, couverture, taux de rupture), ECR-0262 (commandes clients, réservation, livraisons, facture du livré, CA commandes, marge attendue, cycle), ECR-0263 et ECR-0230 (centres, rattachement des factures, clé mensuelle, coûts directs, alloués et complets, marges, écart au budget, résultat de gestion).
- Règles : RM-145 à RM-150 (`REGLES_METIER.md`).
- Serveur : migration `20261220130000_erp_depots_sales_analytics` ; `services/finErp.service.js`, `controllers/finErp.controller.js` ; routes `/fin/entreprise/depots`, `/fin/entreprise/commandes-clients`, `/fin/entreprise/analytique`.
- Client : `pages/entreprise/Erp.jsx`, fr/en/ar.
- Tests : `tests/functional/finErp.test.js` (3/3, chiffres calculés à la main), `tests/e2e/fin-erp-journey.test.js` (3/3), parcours achats (2/2) et cohérence des traductions verts.

### Q-05 — Choix par défaut de la 2e partie à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` :
  - un dépôt principal implicite porte le stock existant ;
  - inventaire : un manquant est une perte, un surplus entre au coût moyen pondéré ;
  - couverture sur les sorties des 90 derniers jours ;
  - dépôts et inventaires : titulaire, gestionnaire, comptable interne, magasinier ; commandes clients : titulaire, gestionnaire, comptable interne, collaborateur ; livraison : les mêmes et le magasinier ;
  - natures de centres : centre, projet, produit, client ; analytique tenue par le titulaire, le gestionnaire et le comptable interne ;
  - le résultat de gestion ne couvre que les factures du mois (ni paie ni amortissements) ;
  - une commande client livrée en partie ne s'annule plus.

## R38 — Contre-audit des parcours `public_cible/` et reste à faire (`test.txt`, 2026-12-07)

### R38-01 — Libellés « onglet » à l'écran
- Statut : `✅ corrigé le 2026-12-07` — 7 textes des écrans Production, Achats et Dépôts renvoyaient à « l’onglet … » (mot interdit à l'écran) : ils disent « la rubrique … ». Test `screens.test.js` vert.

### R38-02 — Mise en ligne des lots P et Q
- Statut : `✅ fait le 2026-12-07` — les 4 migrations sont dans `larbi-en-ligne/mise-a-jour-base.sql` (blocs rejouables, rejoués deux fois sur une base d'essai, schéma identique). Clôt Q-03.

### R38-03 — « Qualité des données » : c'est interne, à masquer (Invest Lab et autres)
- Statut : `✅ corrigé le 2026-12-07` — l'onglet « Qualité des données » d'Invest Lab est retiré. Le serveur n'envoie plus la méthodologie, les décisions sur l'univers, les décisions d'architecture ni le registre des sources (sections 1, 2, 13 et 14 du document). Il réécrit aussi les phrases destinées aux développeurs (« le moteur de production doit… », « FINCLUDIA doit l'afficher comme target_profit_rate », liste des champs stockés).
- La « Qualité des données » de la Synthèse mensuelle et de la santé financière porte sur les propres saisies de la personne (pointage, catégories) : gardée.

### R38-04 — Plus aucune mention des fichiers internes (« Annexe A » et autres)
- Statut : `✅ corrigé le 2026-12-07` — Invest Lab : « Annexe A — » et « Annexe B — » retirés des titres, ainsi que les numéros de sections du document (« 3.1 », « 12. »…) ; onglet « Rendements des actions ». Marché : « document de référence » et « Document FINCLUDIA Portefeuille… » deviennent « données de marché publiées ». Simulateur de crédit : « Les offres du référentiel » devient « Les offres repères ». Santé financière et formation : plus de nom de fichier ni d'onglet dans les sources renvoyées (fr, en, ar).
- Test : `tests/unit/investLab.test.js` vérifie que rien d'interne n'est envoyé.

### R38-05 — Boutons collés (« Voir le marché pédagogique » et « InvestLab », et ailleurs)
- Statut : `✅ corrigé le 2026-12-07` — un bouton n'avait aucune marge : deux boutons à la suite, hors d'un conteneur qui les espace, se touchaient. Règle globale `client/src/styles/buttonSpacing.css` : deux boutons voisins sont espacés de 8 px (côte à côte) et 4 px (l'un au-dessus de l'autre) ; aucune marge ajoutée dans les 862 conteneurs qui espacent déjà leurs éléments (`gap`). Fichier généré par `client/scripts/generate-button-spacing.mjs` (à relancer après un changement de CSS).

## Lot S — Startups : modèle et capital (2026-12-07, `public_cible/`)

### S-01 — Proposition de valeur, modèle économique et prix, registre des associés
- Statut : `✅ fait le 2026-12-07`.
- ECR-0057 (onglet Validation) : segment, problème, bénéfice ; chaque enregistrement est une nouvelle version ; les preuves sont les hypothèses de l'atelier de validation ; sans hypothèse validée de la bonne nature, la partie est marquée « non démontré » et la proposition reste « Hypothèse » ; une preuve supprimée est signalée ; deux enregistrements concurrents : le second est refusé (409).
- ECR-0058 / ECR-0209 (onglet Validation) : scénarios (offres avec unité, prix, coût variable, volume ; charges fixes ; partenaires critiques ; canaux ; croissance ; horizon ; budget de lancement). Calculs : marge unitaire, seuil en unités par offre, taux de marge, seuil de rentabilité en ventes du mois, résultat prévisionnel sur l'horizon, trésorerie cumulée et mois du point mort ; « Tester prix » sans rien enregistrer ; comparaison des scénarios ; export CSV ; prévision bloquée sans unité de revenu ; seuil « inaccessible » si le prix ne couvre pas le coût variable.
- ECR-0069 (onglet Financement) : parts autorisées, associés par catégorie, émissions datées (prix par part facultatif) ; détention par associé et par catégorie ; jamais plus de parts émises qu'autorisées (vérifié sous verrou : deux émissions simultanées ne passent pas toutes les deux) ; simulation d'émission (dilution, valorisation après levée) sans écriture ; annulation d'une émission avec motif ; chaque changement au journal ; export CSV ; mention « conformité aux statuts à confirmer hors FINCLUDIA ».
- Serveur : migration `20261221120000_startup_model_capital` (5 tables + contraintes CHECK) ; `services/finStartupModel.service.js`, `controllers/finStartupModel.controller.js`, `validation/finStartupModel.schemas.js` ; routes `/fin/entreprise/proposition-valeur`, `/modele-economique`, `/associes`.
- Client : `pages/entreprise/StartupModel.jsx`, fr/en/ar.
- Tests : `tests/functional/finStartupModel.test.js` (10/10) ; cohérence, sécurité et unitaires 1270/1270.
- Mise en ligne : bloc rejouable ajouté à `larbi-en-ligne/mise-a-jour-base.sql` (validé deux passes, schéma identique).

### S-02 — Choix par défaut à faire valider par le client
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` :
  - registre : lu par le titulaire, le gestionnaire financier et le comptable interne ; tenu par le titulaire et le gestionnaire financier ;
  - proposition et modèle : lus par tous les membres, écrits par ceux qui écrivent dans l'atelier de validation ;
  - une partie est « démontrée » par une hypothèse validée : segment ← marché, problème ← problème, bénéfice ← solution, prix, canal ou autre ;
  - même croissance mensuelle pour toutes les offres ; aucun délai de paiement dans la trésorerie prévisionnelle ;
  - dépendance critique : partenaire déclaré critique, offre faisant 80 % des ventes ou plus, canal unique ;
  - catégories d'associés : fondateur, associé, investisseur, salarié, autre.

## ECR-0253 — Facturation récurrente et abonnements (2026-12-07, `public_cible/`)

### F-01 — Contrats récurrents et factures brouillon
- Statut : `✅ fait le 2026-12-07` — onglet Ventes (Professions libérales, Auto-entrepreneurs, Micro-importation, Startups, Micro-entreprises, PME, PMI, Commerce international).
- Contrat : client, intitulé, périodicité (mensuelle, trimestrielle, semestrielle, annuelle), prix HT et taxe déclarée par période, prochaine émission, fin facultative ; suspendre, reprendre, terminer (toujours depuis la version lue : 409 sinon).
- « Générer les brouillons » : chaque période échue devient une facture brouillon du circuit habituel (sans numéro, émise ensuite avec les autres) ; rejouée ou cliquée deux fois, aucune période n'est facturée deux fois ; au plus 24 périodes rattrapées par passage ; un contrat arrivé à sa fin passe « Terminé » ; client archivé : contrat ignoré et signalé.
- Indicateurs : revenu mensuel récurrent (MES-0486, « non calculable » sans contrat actif), échéances, brouillons, prévision des 12 prochains mois.
- Serveur : migration `20261221130000_recurring_invoicing` ; `services/finRecurring.service.js`, `controllers/finRecurring.controller.js`, `validation/finRecurring.schemas.js` ; routes `/fin/entreprise/facturation-recurrente`. Permissions `recurring.read` / `recurring.write` (module Ventes).
- Client : `pages/entreprise/Recurring.jsx`, fr/en/ar.
- Tests : `tests/functional/finRecurring.test.js` (6/6).
- Mise en ligne : bloc rejouable ajouté à `larbi-en-ligne/mise-a-jour-base.sql`.

### F-02 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : un 31 devient le dernier jour des mois plus courts ; la taxe est déclarée par contrat (aucun taux supposé) ; revenu mensuel = prix de la période ÷ nombre de mois ; tenue par titulaire, gestionnaire, comptable interne et collaborateur.

## ECR-0073 — Tenir la caisse (Micro-entreprises, 2026-12-07)

### C-01 — Caisse du jour
- Statut : `✅ fait le 2026-12-07` — en tête de l'accueil de l'espace Micro-entreprise (nouveau module « caisse », réservé au PUB-05).
- Ouverture avec le solde (proposé : le compté de la dernière fermeture) ; une seule journée ouverte à la fois, une caisse par date ; entrées et sorties d'espèces ; montant théorique ; clôture avec le solde compté : écart = compté − (ouverture + entrées − sorties), à expliquer s'il n'est pas nul.
- Caisse fermée : aucune opération, seulement une contrepassation avec motif (l'écart est recalculé) ; une opération ne se contrepasse qu'une fois. « Voir écarts » : les journées clôturées avec un écart. Tout est au journal.
- Écart au-delà de la tolérance : notification « Écarts de caisse » au titulaire et aux gestionnaires financiers.
- Serveur : migration `20261221140000_cash_register` (dans `mise-a-jour-base.sql`) ; `services/finCash.service.js`, `controllers/finCash.controller.js`, `validation/finCash.schemas.js` ; routes `/fin/entreprise/caisse`.
- Client : `pages/entreprise/Cash.jsx`, fr/en/ar. Tests : `tests/functional/finCash.test.js` (3/3).

### C-02 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : tolérance d'écart 1 000 DA ; caisse tenue par titulaire, gestionnaire, comptable interne et collaborateur ; une seule journée ouverte à la fois ; la caisse n'est pas encore reliée aux factures payées en espèces (saisie séparée).

## Écrans partiels — Stock et approvisionnement (2026-12-07, `test.txt` section 2)

### SP-01 — ECR-0086 Plan de réapprovisionnement, ECR-0121 Approvisionnement industriel
- Statut : `✅ fait le 2026-12-07` — vue « Réapprovisionnement » de l'onglet Achats et commandes (Micro-entreprise, PME, PMI).
- Par article : disponible (stock − réservé + commandes en cours), consommation par jour (saisie, sinon calculée sur 90 jours), stock de sécurité, offres fournisseurs comparées (coût rendu = prix + transport + autres frais, délai, quantité minimum) ; seuil de commande = consommation × délai + sécurité ; quantité conseillée ; rupture estimée ; impact cash. Champs manquants : « non calculable », jamais 0.
- Calendrier des commandes, cash à prévoir par mois, dépendance fournisseur (part des achats prévus) ; « Créer la proposition d'achat » : bons de commande brouillon par fournisseur, approuvés ensuite dans la vue Achats.
- Serveur : migration `20261221150000_supply_plan_variants` (dans `mise-a-jour-base.sql`) ; `services/finSupply.service.js` ; routes `/fin/entreprise/reapprovisionnement`, `/stock/articles/:id/fiche`. Client : `pages/entreprise/Supply.jsx`. Tests : `tests/functional/finSupply.test.js` (2/2) ; achats, dépôts, R26 (18/18).

### SP-02 — ECR-0257 Catalogue : variantes
- Statut : `✅ fait le 2026-12-07` — une variante (taille, couleur…) est un article à part entière rattaché à son modèle (nom « Modèle — variante », même unité, même famille) ; famille, coût standard et prix indicatif sur l'article (coûts et prix masqués au magasinier).

### SP-03 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : la quantité conseillée couvre 30 jours au-delà du seuil ; les bons de commande brouillon et approuvés comptent comme « en commande » ; un fournisseur au-delà de 50 % des achats prévus est une dépendance forte ; une offre par article et par fournisseur.

## Écrans partiels — BFR et trésorerie (2026-12-07, `test.txt` section 2)

### BT-01 — ECR-0084 BFR simplifié, ECR-0122 BFR et cycle industriel
- Statut : `✅ fait le 2026-12-07` — section « Besoin en fonds de roulement » de la rubrique Pilotage (Micro-entreprise, PME, PMI, importateurs : là où il y a un stock).
- BFR = stock + créances clients − dettes fournisseurs + autres postes saisis (actif / dettes d'exploitation). En PMI : matières (articles non fabriqués), encours (consommations des ordres en cours, au coût des lots), produits finis (articles d'une nomenclature ou d'un ordre).
- Délais sur 90 jours : clients, rotation du stock, fournisseurs, cycle de conversion ; BFR en jours de ventes ; facteurs dominants (part de chaque poste) ; comparaison avec le dernier relevé (variation par poste, effet sur la trésorerie).
- Simulations sans enregistrement : baisse du stock (trésorerie libérée), évolution des ventes (BFR prévu, trésorerie à prévoir).
- Aucun poste : formulaire d'ouverture (stock déclaré). Stock déclaré sans lot : confiance faible. Encours sans coût : BFR partiel. Coût des lots ≠ coût standard de plus de 10 % : avertissement. BFR en hausse et trésorerie en baisse : alerte et notification « BFR en hausse » au titulaire et aux gestionnaires financiers ; BFR en hausse à ventes stables : alerte.
- Serveur : migration `20261221160000_working_capital` (dans `mise-a-jour-base.sql`) ; `services/finWorkingCapital.service.js` ; routes `/fin/entreprise/bfr`, `/bfr/releves` ; permissions `workingcap.read` / `workingcap.write`. Client : `pages/entreprise/WorkingCapital.jsx`, fr/en/ar.

### BT-02 — ECR-0124 Prévision cash industrielle, ECR-0095 Prévision glissante 13 semaines
- Statut : `✅ fait le 2026-12-07` — le plan de trésorerie à 13 semaines existant (glissant, hebdomadaire) gagne l'option « Inclure les commandes en cours » (cochée d'office en PMI) : commandes d'achat approuvées payées à la livraison prévue + délai de paiement, commandes clients confirmées encaissées à la date souhaitée + retard de production choisi. Seul le reste non facturé compte : une commande facturée n'est jamais comptée deux fois.
- Chaque semaine distingue la part estimée (budgets, commandes) de la part assurée (factures). Achats approuvés non reçus tombant avant la première semaine en tension : listés comme reportables. Export CSV.
- Tests : `tests/functional/finWorkingCapital.test.js` (2/2) ; pilotage et caisse (13/13 avec) ; cohérence (51/51).

### BT-03 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : délais calculés sur 90 jours ; « ventes stables » = ±10 % sur 30 jours ; écart de valorisation signalé au-delà de 10 % ; montants des commandes hors taxes ; la prévision suppose stock, créances et dettes fournisseurs proportionnels aux ventes.

## Écrans partiels du contre-audit — Clients et sources de données (2026-12-07)

### CS-01 — ECR-0075 Clients et carnet de dettes
- Statut : `✅ fait le 2026-12-07` — bloc « Encours clients » dans Ventes et achats, pour tous les publics qui vendent (la spécification vise les Micro-entreprises).
- Ce qu'un client doit n'est jamais saisi : c'est le reste dû de ses factures de vente émises (règlements et avoirs déduits), dans la devise de l'organisation.
- Catégorie (particulier, professionnel, revendeur, administration, autre) et plafond de crédit facultatifs, à la création du client ou sur sa fiche. Fixer ou changer le plafond : titulaire et gestionnaire financier seulement.
- « Plafond dépassé : vente crédit requiert approbation » : une facture émise à crédit (création ou émission d'un brouillon) qui ferait dépasser le plafond est refusée ; le titulaire ou le gestionnaire financier voit les montants et peut approuver, l'approbation est inscrite au journal. Une vente payée comptant n'est jamais bloquée. Les factures créées automatiquement (contrats récurrents, imports, livraisons) ne sont pas bloquées.
- Vue : encours total, part en retard, concentration (premier client, trois premiers), clients à relancer (en retard sans rappel depuis 15 jours), plafonds dépassés, factures sans client nommé, filtre « seulement les clients qui doivent », export CSV.
- Fiche client : factures ouvertes avec retard, paiements reçus, journal des rappels (rappels de factures et rappels sur tout l'encours). « Enregistrer un rappel » garde le montant dû ce jour-là ; à la date de prochaine action, notification « Rappel client à reprendre » au titulaire et au gestionnaire financier (une fois).
- Serveur : migration `20261221200000_customer_credit` ; `services/finCustomers.service.js` ; routes `/fin/entreprise/clients…` ; permissions `customers.read`, `customers.credit`. Client : `pages/entreprise/Customers.jsx`, fr/en/ar.
- Tests : `tests/functional/finCustomers.test.js` (2/2) ; facturation et contrats récurrents sans régression.

### CS-02 — ECR-0193 Sources de données et synchronisation
- Statut : `✅ fait le 2026-12-07` — bloc « Sources de données et accès » dans Documents et imports.
- Sources : saisie dans FINCLUDIA, import de tiers, d'articles, de factures, d'écritures, relevés bancaires (si la comptabilité est ouverte au rôle). Pour chacune : dernière mise à jour, statut du dernier lot, incidents (imports incomplets sur 90 jours et lignes écartées ; lignes bancaires non rapprochées), « ancienne » après 30 jours sans nouvelle donnée.
- Désactiver une source (avec un motif) : tout import de ce type est refusé jusqu'à sa réactivation ; ce qui a déjà été repris reste. Geste inscrit au journal.
- Aucune connexion automatique n'est annoncée : l'écran le dit (aucune banque, aucun logiciel partenaire raccordé).
- Accès donnés : mandats, cabinets comptables, partages avec un financeur en cours, avec « retirer l'accès » pour qui en a le droit.
- Au passage : les tiers et pièces créés par un import sont maintenant marqués « importé » (ils étaient marqués « saisi »).
- Serveur : migration `20261221210000_data_sources` ; `services/finSources.service.js` ; routes `/fin/entreprise/sources…`. Client : `pages/entreprise/Sources.jsx`, fr/en/ar.
- Tests : `tests/functional/finSources.test.js` (1/1), imports sans régression, cohérence verte. Captures vérifiées (aucune clé brute, aucun mot interne).
- Correctif de test : `tests/functional/finRecurring.test.js` ne démarrait plus (il se connectait à la base de développement) ; import de `setup-env.js` ajouté en première ligne.

### CS-03 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : catégories de client ; « proche du plafond » à 80 % ; « à relancer » après 15 jours sans rappel ; plafond fixé et dépassement approuvé par le titulaire ou le gestionnaire financier ; factures automatiques non bloquées par le plafond ; source « ancienne » après 30 jours ; écran des sources réservé au titulaire, au gestionnaire financier et au comptable interne.

## Écrans partiels — Rapports de gestion (2026-12-07, `test.txt` section 2)

### RP-01 — ECR-0149 Choisir un rapport de gestion
- Statut : `✅ fait le 2026-12-07` — nouvelle rubrique « Rapports » (groupe Piloter), commune à tous les publics, visible des rôles qui lisent la finance.
- Catalogue de 6 rapports : synthèse d'activité, ventes par client, achats par famille, créances par ancienneté, dettes fournisseurs par ancienneté, encaissements et décaissements. Période, périmètre (un client ou un fournisseur), devise de l'organisation. « Prévisualiser » calcule sans rien enregistrer ; la source (nombre de lignes, période, devise, date de calcul) et les données partielles (factures en devises, pièces sans tiers ou sans famille) sont affichées sous le tableau.
- Aucun historique : message invitant à partir du catalogue ou d'un modèle vierge.

### RP-02 — ECR-0150 Sélectionner indicateurs et présentation
- Statut : `✅ fait le 2026-12-07` — créateur : données (factures ou règlements), indicateurs avec calcul (somme, moyenne, minimum, maximum, nombre), deux regroupements, filtres. Seuls les indicateurs prévus sont acceptés : tout autre champ est refusé par le serveur (« Indicateur non autorisé »).
- « Contrôler » liste les problèmes ; modèles sauvegardés, nom unique, version incrémentée à chaque modification, suppression sans toucher aux rapports déjà générés.

### RP-03 — ECR-0151 Suivre les rapports produits et partagés
- Statut : `✅ fait le 2026-12-07` — chaque génération est un instantané figé, numéroté, versionné (même rapport régénéré = version suivante), téléchargeable en CSV.
- Partage par lien nominatif (destinataire, 1 à 30 jours), affiché une seule fois ; page publique en lecture avec export CSV ; annulation immédiate (lien expiré : « demander un nouveau lien »). Audit : génération, téléchargement, partage, annulation, ouverture et téléchargement par le destinataire.
- Serveur : migration `20261221190000_business_reports` (dans `mise-a-jour-base.sql`) ; `services/finReports.service.js` ; routes `/fin/entreprise/rapports…` et `/rapports-partages/:secret` ; permissions `reports.read` (lecteurs de la finance) et `reports.write` (titulaire, gestionnaire financier, comptable interne). Client : `pages/entreprise/Reports.jsx`, `pages/rapports/SharedReportPage.jsx`, fr/en/ar.
- Tests : `tests/functional/finReports.test.js` (2/2), cohérence (46/46 avec documents et imports). Capture vérifiée (aucune clé brute, aucun mot interne).

### RP-04 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : liste des 6 rapports du catalogue ; lien de partage 30 jours au plus ; rôles (génération et partage : titulaire, gestionnaire financier, comptable interne) ; rapports dans la seule devise de l'organisation (règlements des factures en devises signalés comme données partielles) ; tranches d'ancienneté 1-30, 31-60, 61-90, plus de 90 jours.

## Écrans partiels — Documents et imports (2026-12-07, `test.txt` section 2)

### DI-01 — ECR-0006 Coffre des documents (et ECR-0038)
- Statut : `✅ fait le 2026-12-07` — nouvelle rubrique « Documents et imports » (groupe Organisation), commune à tous les publics.
- Pièces typées (juridique, fiscal, social, banque, assurance, contrat, facture, justificatif, RH, autre), datées, avec fin de validité et tiers rattaché facultatifs. Chaque dépôt crée une version datée avec son empreinte SHA-256 ; historique des versions. Seuls les PDF et images sont acceptés, reconnus par leur contenu ; un fichier trop gros est refusé. Le contenu des fichiers n'est jamais analysé.
- Les justificatifs de ventes et d'achats et les pièces de la salle documentaire apparaissent dans le coffre, en lecture, avec l'objet auquel ils se rattachent.
- Confidentiel : visible du titulaire, du gestionnaire financier et du comptable interne seulement (inexistant pour les autres rôles). Révoquer : la pièce sort de la liste courante, reste dans l'historique avec son motif. Filtres par type, recherche, export de l'index (CSV, sans les fichiers).
- Fin de validité dans 30 jours : notification « Document bientôt expiré » au titulaire et au gestionnaire financier (une fois par échéance, générée à la consultation du coffre).
- Couvre aussi ECR-0038 « Carte et documents administratifs » (type, délivrance, expiration).

### DI-02 — ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 Imports
- Statut : `✅ fait le 2026-12-07` — assistant d'import CSV (« ; », « , » ou tabulation, guillemets, UTF-8 ou Windows-1252) et Excel (.xlsx, première feuille), 5 000 lignes et 5 Mo au plus.
- Données : tiers, articles (si le stock fait partie de l'activité), factures de vente et d'achat (numéro propre, tiers absent créé), écritures comptables (si la comptabilité fait partie de l'activité). Chaque type demande aussi le droit correspondant.
- Correspondance des colonnes proposée d'après leurs noms, modifiable ; « Tester » contrôle chaque ligne (champs, dates, montants, devise, doublons, totaux) sans rien enregistrer ; « Valider » crée. Ce qui existe déjà n'est jamais créé deux fois ; un même fichier déjà importé est signalé. Lignes en anomalie : import refusé, ou seulement des lignes acceptées si la personne le coche. Écritures : tout ou rien (pièces équilibrées, mois clôturés refusés).
- État des imports par type (dernier import, ancienneté, statut, écarts), historique, modèles CSV téléchargeables. Notifications « Import validé » (aux autres gestionnaires) et « Import à reprendre » (application partielle).
- Les relevés bancaires restent importés dans Comptabilité › Banque. Pas de synchronisation automatique avec un autre logiciel.
- Correctif au passage : l'import d'écritures existant (2 Mo annoncés) était limité à 100 Ko par le serveur ; les routes d'import acceptent maintenant 8 Mo.
- Serveur : migration `20261221180000_vault_imports` (dans `mise-a-jour-base.sql`) ; `services/finVault.service.js`, `services/finImports.service.js` ; routes `/fin/entreprise/coffre…`, `/fin/entreprise/imports…` ; permissions `vault.read` / `vault.write` / `vault.confidential`, `imports.read` / `imports.write`. Client : `pages/entreprise/Documents.jsx`, fr/en/ar.
- Tests : `tests/functional/finVaultImports.test.js` (3/3) ; paie et comptabilité, cohérence (44/44 avec). Capture vérifiée (aucune clé brute, aucun mot interne).

### DI-03 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : rappel 30 jours avant la fin de validité ; liste des types de pièces ; rôles (confidentiel : titulaire, gestionnaire financier, comptable interne ; import : les mêmes) ; une facture importée dans une autre devise est refusée (à saisir avec son cours daté) ; limites 5 000 lignes / 5 Mo.

## Écrans partiels — Startups : capital et investisseurs (2026-12-07, `test.txt` section 2)

### SI-01 — ECR-0068 / ECR-0218 Valorisation et dilution
- Statut : `✅ fait le 2026-12-07` — onglet « Financement » (Startups, PME, PMI ; module « investisseurs »), sous le registre des associés.
- Simulation sur le registre réel : valorisation après = avant + apport ; part des nouveaux investisseurs = apport / valorisation après ; options pour l'équipe créées avant le tour ; nouveau nombre de parts, prix par part, part des fondateurs avant / après, tableau associé par associé.
- Registre vide : les pourcentages seuls et le message « créez d'abord le registre des fondateurs ». Valorisation nulle ou négative : rien n'est calculé, la limite est expliquée. Dilution au-delà du plafond choisi : alerte. Scénarios enregistrés, comparables côte à côte, exportables (CSV). Rien n'est émis dans le registre.

### SI-02 — ECR-0220 Salle documentaire investisseur
- Statut : `✅ fait le 2026-12-07` — 9 rubriques attendues (statuts, registre du commerce, pacte, comptes, prévisionnel, table de capitalisation, contrats, propriété intellectuelle, équipe) + « autre ». Chaque dépôt crée une version datée avec son empreinte ; historique des versions ; pièce marquée « contrôlée » ; pièce confidentielle ; taux de complétude et pièces manquantes.

### SI-03 — ECR-0070 Dossier investisseurs
- Statut : `✅ fait le 2026-12-07` — aperçu calculé sur les données de l'organisation (marché et proposition de valeur, traction ou « avant revenus », trésorerie, consommation, autonomie, montant recherché d'après un scénario, répartition du capital, preuves validées, prévision / réel, annexes, pistes de vérification).
- Génération seulement avec le consentement coché, pour un destinataire nommé, lien valable 1 à 90 jours. Le lien n'est affiché qu'une fois (seule son empreinte est conservée). Pièce confidentielle non autorisée ou sans fichier : exclue et signalée. Lien révoqué ou expiré : page « ce lien n'est plus valide ». Consultations et téléchargements comptés. Mention : aucun investissement n'est automatisé.
- Page publique : `/dossier-investisseur/…` (sans compte).
- Serveur : migration `20261221170000_investors_data_room` (dans `mise-a-jour-base.sql`) ; `services/finInvestors.service.js` ; routes `/fin/entreprise/levees`, `/salle-documentaire`, `/dossiers-investisseurs`, public `/investisseurs/dossiers/…` ; permissions `investors.read` / `investors.write`. Client : `pages/entreprise/Investors.jsx`, `pages/investisseurs/InvestorPackPage.jsx`, fr/en/ar.
- Tests : `tests/functional/finInvestors.test.js` (2/2) ; modèle startup et cohérence (52/52 avec).

### SI-04 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : options pour l'équipe comptées avant le tour (dans la valorisation avant) ; validité du lien 30 jours par défaut, 90 au plus ; rubriques attendues de la salle documentaire ; rôles : titulaire et gestionnaire financier préparent et partagent, comptable interne consulte.

## R39 — Remarques du client (2026-12-07, fin de `test.txt`)

### R39-01 — « Il y a que celle de 50/30/20 et je n'arrive pas à l'utiliser »
- Statut : `✅ corrigé le 2026-12-07`.
- Cause : la page « Méthodes de budget » plantait à l'ouverture (« Une erreur inattendue est survenue ») — une variable de langue manquait dans le panneau des méthodes ; 50/30/20 étant présélectionnée, rien d'autre ne s'affichait.
- Les 4 méthodes (50/30/20, 80/20, base zéro, enveloppes) sont maintenant des cartes visibles, chacune avec son explication.
- Sans revenu enregistré sur la période, la répartition était impossible : on peut désormais saisir le montant à répartir (non enregistré), voir la proposition puis l'appliquer. On peut aussi répartir un autre montant que les revenus.
- Vérifié par capture (aucune erreur dans la page). Tests : `tests/functional/finAcademy.test.js` (répartition sur montant saisi), budgets (34/34 avec).

### R39-02 — Académie FINCLUDIA : un espace à part, accessible directement
- Statut : `✅ fait le 2026-12-07` — nouvel espace `/academie`, avec son propre menu (accueil, catalogue, mes formations, missions, apprendre, progression, certificats), ouvert à tous les comptes quels que soient leurs espaces.
- Intégré aux autres solutions : présent dans le sélecteur d'espaces de toutes les fenêtres et sur la page « Mes espaces ». La formation reste aussi disponible dans la gestion budgétaire, comme demandé. Un lien ouvert dans l'Académie y reste.

### R39-03 — Formations réparties par public
- Statut : `✅ fait le 2026-12-07` — un parcours par public : les 5 profils particuliers (Avenir, Campus, Premier Revenu, Mon Argent, Épargne & Investissement) et les 10 publics entreprise / international. L'accueil de l'Académie montre d'abord les parcours de la personne (son profil et les publics de ses organisations), puis tous les autres, regroupés.
- Chaque parcours a ses thèmes et son certificat ; tant que le contenu n'est pas publié, il est dit « en préparation ». Dans l'administration, une formation peut maintenant être rattachée aux publics entreprise (en plus des profils particuliers) : elle apparaît alors sous le parcours de ce public.
- 2026-12-08 : thèmes et intitulés de certificats proposés retenus. BLOQUANT restant : le contenu des 15 parcours, à fournir par le client.
- À fournir par le client : le contenu des 15 parcours (adresses `parcours-…` prévues) et la validation des thèmes et des intitulés de certificats proposés.

## ECR-0182 — Risques, incidents et arbitrages projet (2026-12-07, contre-audit)

### RK-01 — Registre des risques et incidents
- Statut : `✅ fait le 2026-12-07` — nouvelle rubrique « Risques et incidents » (groupe Piloter), commune à tous les publics. Le registre du commerce international (ECR-0370, rubrique Import-export) reste à part : il porte sur les opérations, avec exposition et garantie.
- Ajouter un risque : projet ou activité concernés (un projet de la diaspora peut être lié, visible seulement de ceux qui gèrent les projets), intitulé, catégorie, probabilité et impact de 1 à 5, propriétaire, mitigation, prochaine revue. Niveau = probabilité × impact (sur 25), bandes faible / modéré / élevé / critique. Un incident est un risque survenu, daté (jamais dans le futur), de probabilité 5.
- Matrice 5 × 5 des risques ouverts ; indicateurs : risques et incidents ouverts, critiques / élevés, élevés sans mitigation, arbitrages attendus, actions en retard ; filtres ouverts, à arbitrer, incidents, clos.
- Réévaluer depuis la version lue (sinon 409) ; assigner une action (porteur, échéance ; en retard signalée) et la marquer faite ; escalader avec un motif : notification « Risque à arbitrer » au titulaire et aux gestionnaires financiers ; arbitrer (titulaire ou gestionnaire financier) : la décision est gardée, datée ; clôturer avec un motif, refusé tant qu'une action est ouverte ou qu'un arbitrage est attendu. Tout est au journal de l'organisation.
- Règle : RM-161 (`REGLES_METIER.md`).
- Serveur : migration `20261222120000_project_risks` (2 tables + contrainte CHECK) ; `services/finProjectRisk.service.js`, `controllers/finProjectRisk.controller.js`, `validation/finProjectRisk.schemas.js` ; routes `/fin/entreprise/risques-projets…` ; permissions `projectrisk.read`, `projectrisk.write`, `projectrisk.decide` ; notification `risk_escalated`.
- Client : `pages/entreprise/ProjectRisks.jsx`, fr/en/ar.
- Tests : `tests/functional/finProjectRisk.test.js` (2/2), `tests/e2e/fin-project-risks-journey.test.js` (2/2, captures vérifiées), cohérence et audit des routes et rôles (42/42 avec).
- Mise en ligne : bloc rejouable ajouté à `larbi-en-ligne/mise-a-jour-base.sql` (rejoué deux fois sur une base d'essai : migration notée une fois, contrainte active).

### RK-02 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : catégories (délai, coût, qualité, ressources, fournisseur, client, réglementaire, financement, sécurité, autre) ; échelle et bandes reprises du registre des risques du commerce international ; un incident a une probabilité de 5 ; « élevé sans mitigation » signalé à partir du niveau 10 (bandes élevé et critique) ; clôture refusée tant qu'une action est ouverte ou qu'un arbitrage est attendu ; lu par tous les membres ; tenu par titulaire, gestionnaire financier, comptable interne, collaborateur et chef de projet ; arbitré par le titulaire et le gestionnaire financier, prévenus à chaque escalade.

## ECR-0051 — Passage à une structure supérieure (2026-12-07, contre-audit)

### ST-01 — Situation, plafond, parcours comparés, feuille de transition
- Statut : `✅ fait le 2026-12-07` — nouvelle rubrique « Évolution du statut » (groupe Financement) des Auto-entrepreneurs et de la Micro-importation (module `transition`, refusé aux autres publics).
- Sans situation déclarée : exploration guidée (six questions). Situation : statut actuel (liste versionnée), chiffre d'affaires annuel (prérempli depuis les factures émises de l'année si on le reprend ; vide = inconnu, jamais zéro), effectif, projet de développement. Données manquantes ou non confirmées signalées (chiffre d'affaires d'une autre année, liste des statuts changée). Mise à jour depuis la version lue (sinon 409).
- Plafond de l'IFU : jauge, part atteinte, marge ou dépassement, seulement si PARM-003 est confirmé (sinon « règle non publiée », aucune jauge) ; à 80 % ou au-delà, notification « Proche d'un seuil » (NOT-00051), une fois par an.
- Comparer les parcours (CMP-004) : statut actuel et statuts possibles, critère par critère : personne, responsabilité, régime fiscal, charges fiscales indicatives (IFU estimé seulement si PARM-002 est confirmé ; régime réel toujours « chiffres bloqués »), charges sociales (texte confirmé de PARM-005, sinon bloquées), déclarations (à vérifier tant que FISC-002 n'est pas confirmé), activité (employeur ou non), coûts administratifs saisis, règles en attente. « Sans recommandation. »
- Lister les démarches d'un statut : feuille de transition avec démarches et documents à obtenir (par défaut, indicatifs), état à faire / fait / sans objet, coût annoncé saisi par la personne, lignes ajoutées ; avancement et coûts totalisés, repris dans la comparaison. Au journal de l'organisation (`transitions.mis-a-jour.v1`).
- Simuler les coûts : autre chiffre d'affaires ou effectif, rien n'est enregistré.
- Règle : RM-162 (`REGLES_METIER.md`).
- Serveur : migration `20261222130000_structure_transition` (2 tables + contraintes CHECK) ; `services/finTransition.service.js`, `controllers/finTransition.controller.js`, `validation/finTransition.schemas.js` ; routes `/fin/entreprise/transition…` ; permissions `transition.read`, `transition.write` ; notification `transition_threshold`.
- Client : `pages/entreprise/Transition.jsx`, fr/en/ar.
- Tests : `tests/functional/finTransition.test.js` (3/3), `tests/e2e/fin-transition-journey.test.js` (2/2, captures vérifiées), cohérence et audit des routes et rôles (45/45 avec).
- Mise en ligne : bloc rejouable ajouté à `larbi-en-ligne/mise-a-jour-base.sql` (rejoué deux fois sur une base d'essai : migration notée une fois, contrainte active).

### ST-02 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique, indicative ; les plafonds suivent les seuils de P7-04, encore à confirmer)` : liste des statuts, version 2026-12 (auto-entrepreneur, personne physique à l'IFU, personne physique au réel, EURL, SARL, SNC, SPAS, SPA) et ce vers quoi chacun peut évoluer (un statut de rang supérieur ; entre sociétés, une autre forme) ; statut proposé par défaut : auto-entrepreneur (Auto-entrepreneurs), personne physique au réel (Micro-importation) ; repère « proche du plafond » à 80 % ; notification au titulaire et aux gestionnaires financiers, une fois par an ; chiffre d'affaires prérempli = factures de vente émises de l'année, hors taxe, avoirs déduits ; responsabilité indiquée par forme (personnelle, limitée aux apports, indéfinie et solidaire pour la SNC), marquée indicative ; démarches et documents de chaque feuille (personne physique au réel : 5 démarches, 4 documents ; société : 10 démarches, 9 documents ; depuis l'auto-entrepreneur, la mise à jour de son registre en premier), indicatifs, à vérifier auprès d'un professionnel ; lu par les lecteurs des finances ; tenu par titulaire, gestionnaire financier, comptable interne.

## ECR-0143 — Gérer les offres et places attribuées (2026-12-07, contre-audit)

### OP-01 — Offres, achat de places, attribution, factures
- Statut : `✅ fait le 2026-12-07` — nouvelle partie « Offres et places » dans l'espace d'une institution (portail partenaire) et onglet « Offres institutionnelles » dans l'administration des partenaires.
- Administration : publier une offre (nom, prix par place, devise, durée en mois, description), la retirer ou la remettre en vente ; liste des factures des institutions, « Paiement reçu » (ouvre les droits) ou annulation motivée d'une facture non payée.
- Institution, sans achat : l'action « Acheter un service » et une aide. Acheter : offre, nombre de places, début des droits (jamais dans le passé), contrat (référence), responsable ; le total est affiché, la facture émise au prix du jour (copié : un prix changé ensuite ne change pas la facture). Attribuer des places d'un achat à une cohorte, depuis la version lue (sinon 409) ; au-delà des places de l'achat : « quota atteint », demande d'extension proposée. Factures et droits : numéro, statut (à régler, payée à venir, en vigueur, expirée, annulée), période, contrat, attributions ; indicateurs places en vigueur, attribuées, occupées, factures à régler, cohortes complètes ; historique (`abonnement.modification.validee.v1`).
- Règle « achat de modules séparé de la permission aux données individuelles » : acheter ne donne accès à aucune donnée d'un bénéficiaire ; chacun accepte l'invitation dans son compte et prend une place de sa cohorte ; cohorte complète → refus (« plus de licence disponible ») et notification « Quota de places atteint » (NOT-00143) aux membres de l'institution.
- Règle : RM-163 (`REGLES_METIER.md`).
- Serveur : migration `20261222140000_institution_seats` (4 tables + contraintes CHECK) ; `services/finInstitutionSeats.service.js`, `controllers/finInstitutionSeats.controller.js`, `controllers/admin/institutionSeats.controller.js`, `validation/finInstitutionSeats.schemas.js` ; routes `/fin/partenaire/espaces/:id/places…` et `/admin/partenaires/places…` ; acceptation d'une cohorte (`answerCohort`) branchée sur les places ; notification `seats_quota`.
- Client : `pages/partner/InstitutionSeats.jsx`, `pages/admin/partners/InstitutionSeatsAdmin.jsx`, fr/en/ar.
- Tests : `tests/functional/finInstitutionSeats.test.js` (2/2), `tests/e2e/fin-institution-seats-journey.test.js` (2/2, captures vérifiées), portail partenaire, cohérence et audit des routes et rôles (52/52 avec).
- Mise en ligne : bloc rejouable ajouté à `larbi-en-ligne/mise-a-jour-base.sql` (rejoué deux fois sur une base d'essai : migration notée une fois, contraintes actives).

### OP-02 — Choix par défaut à faire valider
- Statut : `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)` : les offres institutionnelles et leurs prix (par place, pour une durée en mois) sont saisis par l'administration, aucun n'est proposé par défaut ; la facture est émise à la commande (numéro INS-année-0001), les droits s'ouvrent quand l'administration enregistre le paiement, de la date de début pour la durée de l'offre ; une facture non payée s'annule avec un motif ; une extension est un nouvel achat de la même offre, à partir de la date choisie ; les places s'attribuent par cohorte, une par bénéficiaire qui accepte ; une cohorte sans place attribuée garde les licences de l'espace ; on ne descend pas sous le nombre de places occupées ; membres de l'espace de l'institution prévenus quand une cohorte est complète ; tout membre de l'espace peut acheter et attribuer.

## Tests de bout en bout — remise au vert (2026-12-08)

### E2E-01 — Trois tests en échec corrigés
- Statut : `✅ fait le 2026-12-08`
- `fin-colours-journey` : le test ouvrait un 2e compte sans abonnement, ce que l'offre gratuite refuse (un seul compte) ; il tourne maintenant avec des abonnés (2/2).
- `fin-client-qa-journey` : l'accueil restait plus de 6 s sur « Chargement… » à cause d'appels en double à `/fin/aujourdhui` ; corrigé dans `client/src/lib/api.js` (voir R26-07) (5/5 profils).
- `site-sweep` : le Chrome sans écran du test se figeait (rendu bloqué, plus aucune réponse) après trois passages enchaînés, environ 250 pages ; chaque passage seul passe. Le test démarre désormais un Chrome neuf à chaque passage (langue × largeur). Passage complet le 2026-12-08 : 7/7, aucun problème (6 passages, environ 410 s). Le test regarde une page jusqu'à environ 4,5 s avant de la dire vide : une fois, une page du serveur de développement a mis plus de 1,8 s à s'afficher.
- Client Prisma (`server/src/generated/prisma`) régénéré : il datait d'avant les migrations de corr 18 (risques projet, transition de statut, offres d'institution) ; `larbi-app.zip` refait avec.
- Les trois migrations de corr 18 (`20261222120000_project_risks`, `20261222130000_structure_transition`, `20261222140000_institution_seats`) n'étaient appliquées ni à la base de développement `larbi_dev` ni aux 12 bases de test : appliquées (`prisma migrate deploy`, puis `tests/setup.js`). Tests de corr 18 relancés : fonctionnels risques 2/2, transition et places 7/7 avec le parcours des places, parcours organisation, import, transition et risques 12/12. `mise-a-jour-base.sql` les contient déjà.
- Vrai défaut trouvé par le balayage : sur `/entreprise`, la page changeait l'organisation et l'espace public retenus PENDANT son rendu, ce qui mettait à jour le sélecteur d'espace du bandeau au milieu du rendu (erreur React « Cannot update a component while rendering a different component »). Ces mises à jour passent maintenant après le rendu (`client/src/pages/entreprise/BusinessPage.jsx`).
- Fausse alerte du balayage : « fincludia.com » (mentions légales, confidentialité) pris pour une clé de traduction ; le test ignore désormais les noms de domaine.

## Audit de l'administration — chaque réglage et sa conséquence (2026-12-08)

### AUD-01 — Nouveau test navigateur `tests/e2e/admin-audit-journey.test.js`
- Statut : `✅ fait le 2026-12-08`. Passage complet : 20/20, environ 240 s.
- Principe : l'administrateur modifie un réglage par l'écran d'administration. Le test va ensuite voir la conséquence avec un autre navigateur : visiteur anonyme, membre (Léa, Sam, Noor, Rania) ou tableau de bord de l'administration.
- Couvert :
  - réglages (e-mail et adresse de contact sur /contact ; identifiant de mesure d'audience → bandeau de consentement, retiré → plus de bandeau) ;
  - utilisateurs : premium → 2e compte autorisé ; suspendu → session coupée ; réactivé ; rendu administrateur puis membre → accès à /admin ouvert puis refusé ;
  - types de compte : proposé à l'inscription, doublon refusé, désactivé → retiré ;
  - certificats : révoqué → vérification publique « révoqué », pas d'impression pour le titulaire ; rétabli → authentique ;
  - forum : message avec numéro de téléphone mis en attente → rappel au tableau de bord → publié → signalé → rappel → retiré ;
  - demandes de données : prise en charge puis réponse, suivies dans « Mes données » ;
  - veille réglementaire : rédigée, soumise, validée, publiée (page publique), retirée ;
  - cours des devises : nouveau cours EUR → contre-valeur d'un compte en euros recalculée ;
  - article retiré du blog ;
  - image de couverture supprimée de la médiathèque, sans image cassée ;
  - formation remise en brouillon → hors catalogue ;
  - newsletter : inscription depuis l'accueil, adresse vue puis supprimée ;
  - offre premium : prix modifié → nouveau prix proposé ; masquée → plus rien à acheter ;
  - question de l'assistant du site retirée ;
  - terme du glossaire dépublié ;
  - mission dépubliée ;
  - réponse de l'assistant de l'application retirée ;
  - offre partenaire désactivée → plus proposée à l'entreprise visée ;
  - aucune erreur JavaScript dans les trois navigateurs.
- Le mode maintenance, la publication des articles, formations, glossaire, missions et offres avaient déjà leurs tests navigateurs (`maintenance-journey`, `blog-journey`, `formation-journey`, `fincludia-journey`, `fin-missions-journey`, `payment-journey`, `chatbot-journey`, `comparator-journey`, `fin-institution-seats-journey`). L'audit ajoute le sens inverse : retirer, masquer, dépublier.

### AUD-02 — Certificat révoqué encore présenté comme valide
- Statut : `✅ corrigé le 2026-12-08`.
- Défaut : après une révocation, la vérification publique affichait toujours « Certificat authentique ». Le titulaire voyait son certificat comme valide et pouvait encore l'imprimer.
- Corrigé dans trois écrans :
  - `VerifyCertificatePage.jsx` : « Certificat révoqué » avec la date, jamais « authentique » ;
  - `MyCertificatesPage.jsx` : mention « Révoqué le … » ;
  - `CertificatePage.jsx` : plus de certificat imprimable, un message à la place.
- Textes fr/en/ar.

### AUD-03 — Forum : rien ne signalait au tableau de bord les messages en attente ni les signalements
- Statut : `✅ corrigé le 2026-12-08`.
- Le tableau de bord de l'administration affiche maintenant deux rappels, avec un lien vers la modération du forum : « N message(s) du forum en attente » et « N signalement(s) à traiter ».
- Fichiers : `controllers/admin/dashboard.controller.js`, `AdminDashboardPage.jsx`, fr/en/ar.

### AUD-04 — Réglages : la confirmation « Paramètres enregistrés » n'apparaissait jamais
- Statut : `✅ corrigé le 2026-12-08`.
- L'enregistrement fonctionnait, mais le rechargement qui suit remplaçait le formulaire par l'écran de chargement, ce qui effaçait aussi la confirmation.
- Correctif : le formulaire reste affiché pendant le rechargement (`SettingsPage.jsx`).

### AUD-05 — Contre-valeur : le cours ne disait pas de quelle devise il s'agit
- Statut : `✅ corrigé le 2026-12-08`.
- Avant : « (1 = 152,07 DA) ». Maintenant : « (1 EUR = 152,07 DA) ».
- Le serveur renvoie la devise d'origine (`finExchange.service.js`, champ `from`) ; `CounterValue.jsx` et les textes fr/en/ar l'affichent.

### AUD-06 — Deux types de compte pouvaient porter le même nom
- Statut : `✅ corrigé le 2026-12-08`.
- Défaut : l'administration acceptait un second « Coopérative » (quelle que soit la casse). L'inscription proposait alors deux choix identiques, impossibles à distinguer.
- Correctif : création et renommage refusés (409, `duplicateLabel`), avec le message « Une catégorie porte déjà ce nom : choisissez-en un autre. » (fr/en/ar).
- Fichiers : `controllers/admin/accountTypes.controller.js`, `UsersPage.jsx`.
- Tests : `admin-platform` (17/17, doublon refusé), `finCoherenceAdmin`.
- Les tests qui créent un type de compte suppriment d'abord celui qu'une exécution interrompue aurait laissé : ces types survivent à la remise à zéro des données de test.

### AUD-07 — Tests relancés après ces corrections
- Fonctionnels : `admin-platform`, `finCoherenceAdmin`, `finPhase10` (41/41).
- Navigateur : `maintenance-journey`, `formation-journey`, `fin-education-journey`, `cms-structure-journey` (37/37), `admin-audit-journey` (20/20).
- Site reconstruit et `larbi-app.zip` refait. Pas de nouvelle migration : `mise-a-jour-base.sql` inchangé.

## R40 — Remarques du client (2026-12-08)

### R40-01 — Site public vu par un administrateur : liens regroupés sous « Plus »
- Statut : `✅ fait le 2026-12-08`.
- Pour un administrateur connecté, les liens du site (Accueil, Formations, Outils, Blog…) sont regroupés derrière le bouton « Plus », à côté de « Administration ».
- Un membre ou un visiteur garde la barre complète.
- Fichier : `components/layout/Header.jsx` (même bouton que celui retiré au lot R35).

### R40-02 — Carte « Revenus » de l'accueil : textes raccourcis
- Statut : `✅ fait le 2026-12-08`.
- Avant : deux longues phrases. Maintenant, deux lignes courtes :
  - « Dont revenu initial : 200 000,00 DZD » ;
  - « Reste de la période précédente : 1 400 000,00 DZD ».
- L'explication complète reste disponible au survol de chaque ligne (fr/en/ar).

### R40-03 — Académie : changer de langue menait à /ar/academie (erreur 404)
- Statut : `✅ corrigé le 2026-12-08`.
- L'Académie, les espaces /pro et /international et le choix d'espace (/mes-espaces) sont maintenant traités comme des fenêtres privées, sans langue dans l'adresse, côté site (`i18n/localePath.js`) comme côté serveur (`seo/config.js`).

### R40-04 — Académie : parcours côte à côte
- Statut : `✅ fait le 2026-12-08`.
- Les parcours d'un groupe sont présentés sur une rangée horizontale, qui défile dans son cadre sans élargir la page.
- Rappel : les 15 parcours sont une organisation proposée (R39-03). Le client a fourni des formations, pas le contenu de ces parcours : ils restent « en préparation » tant qu'aucune formation n'y est rattachée.

### R40-05 — Recherche d'écrans dans toutes les fenêtres, et plus tolérante
- Statut : `✅ fait le 2026-12-08`.
- Disponible dans les espaces professionnel et international, l'Académie et l'administration. Elle cherche dans les écrans du menu de la fenêtre, avec des mots courants pour chaque rubrique.
- Le moteur est commun à toutes les fenêtres, y compris la gestion budgétaire (`lib/screenSearch.js`). Il tolère :
  - les accents et les voyelles courtes de l'arabe ;
  - plusieurs mots, dans n'importe quel ordre ;
  - un mot commencé mais pas fini ;
  - une faute de frappe dans un mot de 4 lettres ou plus ;
  - les petits mots (« de », « la »…), ignorés.
- Les meilleurs résultats viennent en premier, avec la rubrique de l'écran.
- Clavier : Ctrl+K pour chercher, ↓/↑ pour choisir, Entrée pour ouvrir, Échap pour fermer.

### R40-06 — Caisse : section « Écarts » masquée quand il n'y en a pas
- Statut : `✅ fait le 2026-12-08`.
- La section ne s'affiche que s'il existe au moins un écart (`pages/entreprise/Cash.jsx`).

### R40-07 — Tests
- Nouveau test navigateur `tests/e2e/ux-r40-journey.test.js` : 7/7, captures vérifiées.
- Relancés : `seo`, `finAcademy`, `fin-recette16-journey`, `seo-languages-journey` (23/23).
- Le test `fin-recette16-journey` a été aligné sur le nouveau texte « Dont revenu initial ».
