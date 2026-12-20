# Suivi de recette — FINCLUDIA (version courte)

Version courte du 2026-12-08 : une ligne par point de recette, avec son statut. Le détail complet (fichiers, tests, décisions) d'avant le 2026-12-08 est dans `archives/SUIVI_RECETTE_complet_2026-12-08.md`. Les nouveaux points s'ajoutent en bas, en quelques lignes.

## Encore ouvert

- R25-05 — Lenteur du site en ligne — `🟡 en cours` : tâche cron de réveil en place (confirmé le 2026-12-10) ; journal des incidents livré (R43-01), à lire quelques jours après la mise en ligne pour cibler les écrans lents (R25 — Retours du client du 2026-12-01 (`test.txt`))
- R26-07 — Lenteur en ligne : premières actions — `🟡 en partie` (R26 — Retours du client du 2026-12-02 (`test.txt`))
- R43-03 — Accélérer les écrans lents relevés par le journal des incidents — `⏳ après la mise en ligne` (R43 — Retours du 2026-12-10)
- R35-01 — « La newsletter n'est pas encore disponible » (en ligne) — `⏳ réglage hébergeur` (R35 — Retours du 2026-12-06 (`test.txt`))
- R36-02 — Newsletter et mot de passe oublié en ligne : boîte mail à brancher — `⏳ réglage hébergeur` (R36 — Retours du 2026-12-06 (suite))
- P-03 — Mise en ligne — `⏳ à faire` (Lot P — Production PMI (2026-12-06, `public_cible/`))
- Q-03 — Mise en ligne — `⏳ à faire` (Lot Q — Chaîne achats ERP (2026-12-06, `public_cible/`))

## Historique

### Avancement
- R1-01 — Création de compte : erreur puis « compte déjà existant » — `✅ done`
- R1-02 — `/app/calendrier/regulier` cassée — `✅ done`
- R1-03 — `/app/progression` cassée — `✅ done`
- R1-04 — `/app/parametres/premium` cassée, et erreur d'API affichée telle quelle — `✅ done`
- R1-05 — Formulaires cassés dans `/partage/:id/depenses` — `✅ done`
- R1-06 — La page Objectifs se casse avec de gros montants — `✅ done`
- R1-07 — « Date cible (optionnel) » refusée si elle est vide — `✅ done`
- R1-08 — La page Aujourd'hui annonce des choses déjà faites — `✅ done`
- R1-09 — « 6 transactions à catégoriser » sans moyen de corriger — `✅ done`
- R1-10 — Montants au-delà de 21 474 836,47 DA — `✅ done`
- R2-01 — L'espace est confondu avec la personne — `✅ done`
- R2-02 — Le créateur peut supprimer l'espace et transmettre ses droits — `✅ done`
- R2-03 — Barre supérieure de la gestion commune identique à celle de la gestion budgétaire — `✅ done`
- R2-04 — « Contribution requise » incompréhensible dans Ressources — `✅ done`
- R2-05 — Champs « Mois » sans style dans toute la gestion commune — `✅ done`
- R2-06 — Règle des dépenses payées par un membre (rappel `P9-15`) — `✅ done`
- R2-07 — Changer son nom dans un espace — `✅ done`
- R3-01 — Un seul style pour tous les champs de formulaire — `✅ done`
- R3-02 — Marges uniformes — `✅ done`
- R3-03 — Largeur et centrage identiques sur toutes les pages — `✅ done`
- R3-04 — Bouton retour sur toutes les pages de second niveau — `✅ done`
- R3-05 — Aller directement au résultat après un clic — `✅ done`
- R3-06 — Vraies icônes pour les catégories — `✅ done`
- R3-07 — Choix de catégorie : recherche et navigation — `✅ done`
- R3-08 — Mouvements : le contenu déborde avec beaucoup d'informations — `✅ done`
- R3-09 — `/app/parametres/categories` à refaire — `✅ done`
- R4-01 — Barre latérale repliable — `✅ done`
- R4-02 — Langue et thème clair/sombre dans la barre supérieure de l'application — `✅ done`
- R4-03 — « Accéder à mon espace » réduit à une icône — `✅ done`
- R4-04 — « Mes premiers pas » en haut de la barre latérale — `✅ done`
- R4-05 — Les astuces ouvrent la FAQ — `✅ done`
- R4-06 — Lien de l'accueil vers chaque tâche « à faire » — `✅ done`
- R5-01 — Supprimer toute mention du client — `✅ done`
- R5-02 — Supprimer toute mention de formule ou de calcul interne — `✅ done`
- R5-03 — Refonte de `/outils/postal` — `✅ done`
- R5-04 — Clés de traduction brutes dans `/app/parametres/confiance` — `✅ done`
- R5-05 — La FAQ ne marche qu'en français — `✅ done`
- R5-06 — Erreurs techniques affichées — `✅ done`
- R6-01 — Fonds d'urgence : une page qu'on comprend — `✅ done`
- R6-02 — Détail d'un objectif : « affecter » et « contribuer » — `✅ done`
- R6-03 — Champs incohérents dans le détail d'un objectif — `✅ done`
- R6-04 — Simulation des objectifs illisible — `✅ done`
- R6-05 — `/app/dettes/pret` à reprendre — `✅ done`
- R6-06 — Revue de compréhension des pages — `✅ done`
- R6-07 — Pages vides en arabe sur téléphone (connu avant la recette) — `✅ done`
- R7-01 — Une base commune pour tous les graphiques — `✅ done`
- R7-02 — Courbes à un seul point (« boules sur un même axe ») — `✅ done`
- R7-03 — Simulation des objectifs — `✅ done`
- R7-04 — Graphique triangulaire de la Vue d'ensemble — `✅ done`
- R7-05 — Revue de tous les autres graphiques — `✅ done`
- R8-01 — Sélecteur de catégorie : affichage des résultats de recherche — `✅ done`
- R8-02 — Sous-catégorie saisie en texte libre — `✅ done`
- R8-03 — Expliquer « pointée », « rapprochée », « à vérifier » — `✅ done`
- R8-04 — Fonds d'urgence : dire comment régler les dépenses essentielles — `✅ done`
- R8-05 — Portefeuille fictif presque vide — `✅ done`
- R8-06 — Graphiques des dettes : montrer ce qui reste dû — `✅ done`
- R8-07 — Outils : retirer les codes (CAL-01…) — `✅ done`
- R8-08 — Chaque « non calculé » dit comment l'obtenir — `✅ done`
- R8-09 — Accès à l'administration — `✅ done`
- R8-10 — Barre supérieure d'un administrateur : le « + » chevauche le nom — `✅ done`
- R8-11 — `/admin/missions-fincludia` incompréhensible — `✅ done`
- R8-12 — Marché pédagogique fictif (écran EP06) — `✅ done`
- R9-01 — Dépense : seulement les catégories de dépense ; revenu : seulement celles de revenu — `✅ done`
- R9-02 — Le flux net de l'anneau additionne au lieu de soustraire — `✅ done`
- R9-03 — Anneau de l'Accueil : visible dès un premier revenu, vide sans mouvement — `✅ done`
- R9-04 — Budgets liés aux catégories de dépenses, et création d'un second budget — `✅ done`
- R9-05 — Impossible de changer le compte d'un revenu — `✅ done`
- R9-06 — Comptes : chaque mouvement sur un compte, et des calculs par compte — `✅ done`
- R9-07 — Premiers pas : « Choisir mon profil » et « Confirmer mon revenu » ne s'enregistrent pas — `✅ done`
- R9-08 — Fonds d'urgence et réserve de sécurité : définition et calcul — `✅ done`
- R9-09 — Abonnements : coût mensuel et annuel, et affichage comme abonnements — `✅ done`
- R9-10 — Entrées et sorties prévues, prévu et réel : non calculés — `✅ done`
- R9-11 — Prêts et emprunts : effet sur « À faire », les comptes, les revenus et l'évolution des soldes — `✅ done`
- R9-12 — Objectif : en combien de mois, et simulation année par année — `✅ done`
- R9-13 — Position nette : dire comment elle est calculée — `✅ done`
- R9-14 — Accueil : placer « + » juste sous « Synthèse » — `✅ done`
- R9-15 — Provisions : montant mensuel incompréhensible ou faux — `✅ done`
- R9-16 — « DZD » déborde du champ montant — `✅ done`
- R9-17 — L'anneau se réduit en barre en faisant défiler — `✅ done`
- R9-18 — Fiche de paie — `✅ done`
- R9-19 — Le patrimoine réel n’inclut pas tous les actifs — `✅ done`
- R10-01 — Espacements uniformes entre champs, cases et boutons — `✅ done`
- R10-02 — « + » (ajouter un mouvement) juste sous « Synthèse » — `✅ done`
- R10-03 — Premier revenu : impossible de choisir son compte courant — `✅ done`
- R10-04 — Solde d'ouverture d'un compte absent de Mouvements — `✅ done`
- R10-05 — Le revenu déclaré (salaire) n'est compté nulle part — `✅ done`
- R10-06 — Nombres avec trop de décimales — `✅ done`
- R10-07 — Fonds d'urgence : logique incomprise, suppression impossible — `✅ done`
- R10-08 — Comptes : « Supprimer » à côté d'« Archiver » — `✅ done`
- R10-09 — Fiche d'un compte : expliquer le flux net du mois — `✅ done`
- R10-10 — Fiche d'un compte : graphiques et historique ne bougent pas après des mouvements — `✅ done`
- R10-11 — Sélecteur de catégorie : la recherche ne marche pas toujours — `✅ done`
- R10-12 — Vérifier : flux net = encaissements − décaissements — `✅ done`
- R10-13 — Création d’un compte : dire s’il compte dans le global ou s’il est calculé seul — `✅ done`
- R11-01 — Formulaires centrés, pas collés à gauche — `✅ done`
- R11-02 — L'explorateur paraît vide — `✅ done`
- R11-03 — Administration de l'assistant : peu claire, publication et étapes impossibles — `✅ done`
- R11-04 — Page « Services d'Algérie Poste » cassée sur le site — `✅ done`
- R11-05 — Assistant : chaque question et chaque réponse dans toutes les langues — `✅ done`
- R11-06 — Assistant : « Écran ouvert par cette intention » ne proposait que quelques écrans — `✅ done`
- R11-07 — Le salaire compté deux fois dans le solde total — `✅ done`
- R11-08 — Plusieurs budgets pour une même période — `✅ done`
- R11-09 — Barre latérale de l’administration — `✅ done`
- R11-10 — Plusieurs budgets peuvent couvrir la même période — `✅ done`
- R11-11 — Modifier un compte : le solde de départ et tous ses détails — `✅ done`
- R11-12 — « Revenu à confirmer » alors qu’il était déjà là dès le départ — `✅ done`
- R11-13 — Une seule déclaration claire du revenu : le revenu, son compte, sa date, ses versements — `✅ done`
- R11-15 — Réserve de sécurité et reste à vivre — `✅ done`
- R11-16 — En ligne, la plupart des actions semblent ne rien faire (pointer, ajouter un revenu…) — `✅ done`
- R12-01 — Réserve : « Cette valeur n'est pas valide » en corrigeant l'estimation — `✅ done`
- R12-02 — Réserve : « Reste à vivre : non calculé — déclarez vos dettes » — `✅ done`
- R12-03 — Le revenu « n'est jamais pris en compte » — `✅ done`
- R12-04 — Budget : pas de rapprochement entre l'enveloppe et ce qui a été dépensé — `✅ done`
- R13-01 — Compte à débiter d'un budget et d'une enveloppe — `✅ done`
- R13-02 — Récurrence « hebdomadaire » d'un budget — `✅ done`
- R13-03 — Le solde des comptes compte comme une ressource (« revenu en nature ») — `✅ done`
- R13-04 — Enveloppes : part du budget, part des dépenses, pourcentage engagé — `✅ done`
- R13-05 — Récurrence reconnue par la catégorie, lignes identiques fusionnées — `✅ done`
- R13-06 — Détecteur de double emploi avec un paiement régulier — `✅ done`
- R13-07 — Anneau de l'Accueil : des couleurs toujours distinctes — `✅ done`
- R14-01 — « Les jauges du budget par rapport aux dépenses ne s'affichent pas » (et « le problème du revenu persiste ») — `✅ done`
- R14-02 — Administration : la recherche recouvre « Administration » dans la barre du haut — `✅ done`
- R14-03 — Administration du comparateur : la page s'élargit d'un pixel en arabe sur téléphone — `✅ done`
- R15-01 — Mode clair « pas assez changé » (retour du client) — `✅ done`
- R15-02 — Navigation : « Trop de requêtes » après une vingtaine de pages — `✅ done`
- R15-03 — Application : chaque écran attendait 0,5 à 2,3 s — `✅ done`
- R16-01 — Le solde de départ est le « revenu initial » — `✅ done`
- R16-02 — Reste à vivre calculé sur le revenu initial, puis sur les revenus déclarés — `✅ done`
- R16-03 — La page d'un compte montre ses budgets et rapproche ses dépenses — `✅ done`
- R16-04 — Graphiques : couleurs marquées, anneau plus grand à droite — `✅ done`
- R16-05 — Une catégorie de dépense va directement dans son enveloppe — `✅ done`
- R16-06 — L'évolution des soldes « ne marche pas » — `✅ done`
- R17-01 — Budget : ressources = solde + revenus reçus + revenus attendus ; flux = ressources − dépenses — `✅ done`
- R17-02 — L'Accueil garde le compte et la période choisis — `✅ done`
- R17-03 — Supprimer un compte — `✅ done`
- R17-04 — Enveloppes : le même choix de catégorie que pour une dépense — `✅ done`
- R17-05 — Un seul compte choisi pour tous les écrans ; la Synthèse par compte — `✅ done`
- R17-06 — Intérêts : la période semestrielle — `✅ done`
- R17-07 — Les anneaux d'avant — `✅ done`
- R18-01 — Chargements : reprise automatique des échecs passagers — `✅ done`
- R18-02 — Supprimer un compte chargé — `✅ done`
- R18-03 — Mouvements : une vue par compte — `✅ done`
- R18-04 — Un seul élément du menu allumé — `✅ done`
- R18-05 — Fenêtre de confirmation de l'application — `✅ done`
- R18-06 — Couleurs qui se détachent du fond — `✅ done`
- R18-07 — Calendrier : les cartes séparées — `✅ done`
- R18-08 — Retour, graphiques, Synthèse — `✅ done`
- R18-09 — Aides des champs dans une bulle « ? » — `✅ done`
- R18-10 — Défiler jusqu'à ce qu'un bouton fait apparaître — `✅ done`
- R18-11 — Revenus prévus : le sélecteur de catégories — `✅ done`
- R18-12 — Archiver ou supprimer un objectif, simplement — `✅ done`
- R18-13 — « Voir les offres » — `✅ done`
- R18-14 — Le revenu attendu dans les chiffres de l'Accueil — `✅ done`
- R18-15 — Retouches après relecture — `✅ done`
- R18-16 — Mouvements, formulaire de budget, couleurs de la Synthèse — `✅ done`

### R19 — Retours du 2026-11-22 (`test.txt`)
- R19-01 — « Les graphes ne bougent pas, même quand on fait des mouvements » — `✅ done`

### R20 — Retours de recette du 2026-11-28 (`test.txt`, parcours 1 à 9)
- R20-01 — Navigation de l'espace entreprise peu reconnaissable — `✅ done`
- R20-02 — Formulaires étroits, boutons collés aux champs — `✅ done`
- R20-03 — Messages collés à l'élément au-dessus — `✅ done`
- R20-04 — Pages trop uniformes — `✅ done`
- R20-05 — Accueil : texte caché par les vagues — `✅ done`
- R20-06 — Aucun contrôle sur les champs ; pas de NIF ni de RC pour les tiers et l'organisation — `✅ done`
- R20-07 — Devise saisie librement — `✅ done`
- R20-08 — « Source du cours » modifiable à la main — `✅ done`
- R20-09 — Que veut dire « Envoyer » sur un devis ? — `✅ done`
- R20-10 — « Repère du lot » incompris — `✅ done`
- R20-11 — « Pas de champ pour le solde de départ » — `✅ done`
- R20-12 — Passeport : boutons et liens mélangés — `✅ done`
- R20-13 — Accueil public : regrouper les parcours (outils, budget, professionnels, diaspora, commerce international ; puis formation, newsletter, veille) — `✅ fait le 2026-12-08`
- R20-13b — Regroupement de l'accueil public à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`
- Hors liste, corrigé au passage

### R21 — Retours de recette du 2026-11-29 (`test.txt`, parcours 8 à 15)
- R21-01 — Passeport partagé : rien n'est espacé dans la carte — `✅ done`
- R21-02 — Champ date : « 2811 » tapé au clavier donne 02/81/1 — `✅ done`
- R21-03 — Administration → Partenaires : page incompréhensible, tableau plat — `✅ done`
- R21-04 — Tableaux d'une seule couleur — `✅ done`
- R21-05 — Devise : plus de « Source du cours » ni de « Date du cours » — `✅ done`
- R21-06 — Quiz : clé « quiz.answered » affichée — `✅ done`
- R21-07 — « Réessayer » ne fait rien ; boutons collés — `✅ done`
- R21-08 — Academy : « Mon parcours » et le prétest introuvables — `✅ done`
- R21-09 — Academy : « Nouvel énoncé », « Corrigé-type », « erreur critique » — `✅ done`
- R21-10 — Pages Academy trop uniformes ; leçon trop étroite — `✅ done`
- R21-11 — Progression : étapes suivantes peu claires ; à quoi sert « Imprimer » ? — `✅ done`
- R21-12 — Éditeur de formation non centré — `✅ done`
- Vérifications
- R21-13 — Fiche de paie : test complet (reprise de R9-18) — `✅ done`

### R22 — Retours du 2026-11-29 (`test.txt`) : espaces cloisonnés
- R22-01 — Trois espaces séparés : Particuliers, Professionnels, Diaspora & commerce international — `✅ done`
- R22-02 — Formations selon le public de l'espace — `✅ done`
- R22-03 — Parcours des professionnels d'après leur cahier des charges — `✅ fait le 2026-12-08`
- R22-03b — Étapes des parcours à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### R24 — Anomalie trouvée pendant la recette du 2026-11-30
- R24-01 — Budget : le dernier jour du mois, le solde d'un compte ouvert le jour même est ignoré — `✅ corrigé le 2026-11-30`

### R25 — Retours du client du 2026-12-01 (`test.txt`)
- R25-01 — Espaces trop mélangés : un menu, un accueil et un parcours par public — `✅ fait le 2026-12-02`
- R25-02 — Diaspora & commerce international : des actions propres à l'import-export — `✅ fait le 2026-12-02`
- R25-03 — Gestion commune dans le sélecteur d'espaces, ergonomie du sélecteur — `✅ fait le 2026-12-01`
- R25-04 — Facturation sans effet sur le stock ni sur les flux — `✅ fait le 2026-12-02`
- R25-05 — Lenteur du site en ligne — `⏳ à analyser`
- R25-06 — Demande d'utilisation des données (loi 18-07) — `✅ fait le 2026-12-02`
- R25-07 — Comparateur : choisir sa banque puis la comparer à une ou deux autres au plus — `✅ fait le 2026-12-01`
- R25-08 — Affichage mobile cassé par endroits — `✅ fait le 2026-12-02`
- R25-09 — Fenêtre des valeurs réglementaires : « NaN DZD » pour les règles écrites en texte — `✅ corrigé le 2026-12-01`
- R25-10 — « Mes espaces » : 403 à l'ouverture pour un compte dont l'âge n'est pas déclaré — `✅ corrigé le 2026-12-01`
- R25-11 — Tests e2e restés en échec depuis des changements d'écran antérieurs — `✅ corrigé le 2026-12-01`
- R25-12 — Les cinq espaces FINCLUDIA, et l'ordre de l'accueil — `✅ fait le 2026-12-01`
- R25-13 — « Nos grands univers » : les espaces réservés aux comptes mènent à la connexion — `✅ fait le 2026-12-01`
- R25-14 — Veille réglementaire (le client insiste) — `✅ première version le 2026-12-01`
- R25-15 — Facturation : un accès en un clic — `✅ fait le 2026-12-01`

### R26 — Retours du client du 2026-12-02 (`test.txt`)
- R26-01 — Veille réglementaire : un seul administrateur suffit — `✅ fait le 2026-12-02`
- R26-02 — Salaire : doublon dans le solde et dans les ressources du budget, et « Confirmer à réception » sans issue — `✅ corrigé le 2026-12-02`
- R26-03 — Chaque public a sa propre solution (accès, inscription, rubriques) — `✅ fait le 2026-12-02`
- R26-04 — Facture → stock et marge ; facture pro forma ; facture d'acompte — `✅ fait le 2026-12-02`
- R26-05 — « Mes données » : les demandes au titre de la loi 18-07 — `✅ fait le 2026-12-02`
- R26-06 — Passe mobile complète — `✅ fait le 2026-12-02`
- R26-07 — Lenteur en ligne : premières actions — `🟡 en partie`
- R26-08 — Veille réglementaire : compléments — `✅ fait le 2026-12-02`
- R26-09 — Une adresse par solution internationale — `✅ fait le 2026-12-02`
- R26-10 — Start-uppeur : l'atelier de validation du projet — `✅ fait le 2026-12-02`
- Tests
- R27-01 — Import-export pour la PME et la PMI — `✅ fait le 2026-12-02`
- R27-02 — Startup en création ≠ startup en activité — `✅ fait le 2026-12-02`
- R27-03 — Profil : le type de compte affiché par son nom — `✅ fait le 2026-12-02`
- R27-04 — Un accès par solution internationale — `✅ fait le 2026-12-02`
- R27-05 — Le choix de l'espace à l'inscription, dit et tenu — `✅ fait le 2026-12-02`
- R27-06 — Page Premium : remarque « aperçu » retirée — `✅ fait le 2026-12-02`
- R28-01 — Budget : un salaire de fin de mois compté deux fois — `✅ fait le 2026-12-03`
- R28-02 — Deuxième budget sur le même compte — `✅ fait le 2026-12-03`
- R28-03 — Un espace par type de compte, comme Gestion budgétaire / Gestion commune — `✅ fait le 2026-12-03`

### R29 — Retours de la batterie de tests du 2026-12-03
- R29-01 — Revenus : une seule source (calendrier = revenus déclarés) — `✅ fait le 2026-12-03`
- R29-02 — Calendrier : ajouter un revenu, trouver la liste — `✅ fait le 2026-12-03`
- R29-03 — Fenêtres PME / PMI, Diaspora / Micro-importation vraiment séparées — `✅ fait le 2026-12-03`
- R29-04 — Changer de type de compte ne crée plus d'espace — `✅ fait le 2026-12-03`
- R29-05 — Bulles « ? » : survol limité au titre, bulle au-dessus du champ — `✅ fait le 2026-12-03`
- R29-06 — Deux budgets du même nom — `✅ fait le 2026-12-03`
- R29-07 — « Mes espaces » : tous les parcours, chacun personnalisé — `✅ fait le 2026-12-03`

### R30 — Bulles d'aide, parenthèses des formulaires, tableaux de bord par public (2026-12-03)
- R30-01 — Les icônes « ? » n'affichaient plus leur texte — `✅ fait le 2026-12-03`
- R30-02 — Plus de parenthèses dans les formulaires — `✅ fait le 2026-12-03`
- R30-03 — Un tableau de bord spécifique par public, pas de tableau standard — `✅ fait le 2026-12-03`

### R31 — Retours du client du 2026-12-03 (captures `budget/`, `mouvement/`, synthèse, fonds d'urgence, santé financière, accueil)
- R31-01 — Budget de décembre : le revenu ne s'affiche pas, le reste à affecter est faux — `✅ fait le 2026-12-03`
- R31-02 — Mouvements : rien n'apparaît — `✅ fait le 2026-12-03`
- R31-03 — Synthèse : flux net de 100 850 à 0 sans justification — `✅ fait le 2026-12-03`
- R31-04 — Réserve de sécurité ≠ fonds d'urgence — `✅ fait le 2026-12-03`
- R31-05 — Indice de santé : ratios incompatibles — `✅ fait le 2026-12-03`
- R31-06 — Accueil : le solde augmente, rien sur les revenus ni le flux — `✅ fait le 2026-12-03`

### Audit de cohérence du 2026-12-03 (après R31)
- Deuxième série de l'audit (2026-12-03) : les parcours qui modifient
- Troisième série de l'audit (2026-12-03) : gestion commune, espace professionnel, langues
- Quatrième série de l'audit (2026-12-03) : formations, espaces, droits d'accès

### R32 — Retours du client du 2026-12-05 (`test.txt`, captures `capture 05-12/`)
- R32-01 — Réserve de sécurité : en mois de salaire, un objectif à part — `✅ fait le 2026-12-05`
- R32-02 — Calendrier : « revenu réel de la période non calculé » — `✅ fait le 2026-12-05`
- R32-03 — Contribution créée plusieurs fois, impossible à supprimer — `✅ fait le 2026-12-05`
- R32-04 — Budget : « je ne trouve pas comment le répartir en 50/30/20 » — `✅ fait le 2026-12-05`
- R32-05 — Livret d'épargne : intérêts trimestriels — `✅ fait le 2026-12-05`
- R32-06 — Annexe A mise en valeur — `✅ fait le 2026-12-05`
- R32-07 — Lenteur — `✅ amélioré le 2026-12-05`
- Trouvé en vérifiant
- R32-08 — Or : la baisse de décembre — `✅ ajouté le 2026-12-05`
- R32-09 — Facturation : enregistrer une facture existante (« les deux ») — `✅ corrigé le 2026-12-05`
- R32-10 — « Compte spécial professionnel » (lien avec un compte perso) — `✅ ajouté le 2026-12-05`
- R32-11 — Le flux net ne comptait pas les virements (capture du 2026-12-05, 11 h 56) — `✅ corrigé le 2026-12-05`
- R32-12 — Réserve de sécurité : deux méthodes, au choix de l'utilisateur — `✅ ajouté le 2026-12-05`
- En attente du client

### R33 — Retours du client du 2026-12-05 (`test.txt`) — EN COURS
- Fait (serveur, non encore relu en entier)
- Reste à faire
- R33 — Reprise du 2026-12-06

### R34 — Patrimoine : plusieurs comptes, pas un seul (client, 2026-12-06, captures `1.jpeg`, `2.jpeg`)
- R34-01 — « Concentration maximale 100 % » avec quatre comptes — `✅ fait le 2026-12-06`
- R34-02 — « Total des actifs » en un seul bleu — `✅ fait le 2026-12-06`
- R34-03 — Camembert : les comptes qui composent le total — `✅ fait le 2026-12-06`
- R33 — Défilement vérifié le 2026-12-06 (vrais clics souris)

### R35 — Retours du 2026-12-06 (`test.txt`)
- R35-01 — « La newsletter n'est pas encore disponible » (en ligne) — `⏳ réglage hébergeur`
- R35-02 — Barre du haut une fois connecté : un bouton « Plus » cachait les liens — `✅ fait le 2026-12-06`
- R35-03 — Pages Mentions légales, Politique de confidentialité, Conditions d'utilisation, Paramètres des cookies — `✅ fait le 2026-12-06`
- Trouvé en passant (suite complète du 2026-12-06 : 2501/2505, corrigés)

### R36 — Retours du 2026-12-06 (suite)
- R36-01 — « Le mot de passe oublié ne marche pas encore » — `✅ fait le 2026-12-06`
- R36-02 — Newsletter et mot de passe oublié en ligne : boîte mail à brancher — `⏳ réglage hébergeur`
- R36-03 — Tests de cohérence côté administration (« comme jeudi, mais pour l'admin ») — `✅ fait le 2026-12-06`

### R37 — Paiement Chargily et durée des tests (2026-12-06)
- R37-01 — Paiement en ligne avec Chargily Pay (CIB / EDAHABIA) — `✅ fait en mode test le 2026-12-06`
- R37-02 — « La suite de tests est beaucoup trop longue »

### Lot P — Production PMI (2026-12-06, `public_cible/`)
- P-01 — Onglet « Production » de l'espace PMI — `✅ fait le 2026-12-06`
- P-02 — Choix par défaut à faire valider par le client — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`
- P-03 — Mise en ligne — `⏳ à faire`
- P-04 — Pilotage du mois (2e partie) — `✅ fait le 2026-12-06`
- P-05 — Choix par défaut du pilotage à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Lot Q — Chaîne achats ERP (2026-12-06, `public_cible/`)
- Q-01 — Onglet « Achats » — `✅ fait le 2026-12-06`
- Q-02 — Choix par défaut à faire valider par le client — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`
- Q-03 — Mise en ligne — `⏳ à faire`
- Q-04 — Suite du lot — `✅ fait le 2026-12-06`
- Q-05 — Choix par défaut de la 2e partie à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### R38 — Contre-audit des parcours `public_cible/` et reste à faire (`test.txt`, 2026-12-07)
- R38-01 — Libellés « onglet » à l'écran — `✅ corrigé le 2026-12-07`
- R38-02 — Mise en ligne des lots P et Q — `✅ fait le 2026-12-07`
- R38-03 — « Qualité des données » : c'est interne, à masquer (Invest Lab et autres) — `✅ corrigé le 2026-12-07`
- R38-04 — Plus aucune mention des fichiers internes (« Annexe A » et autres) — `✅ corrigé le 2026-12-07`
- R38-05 — Boutons collés (« Voir le marché pédagogique » et « InvestLab », et ailleurs) — `✅ corrigé le 2026-12-07`

### Lot S — Startups : modèle et capital (2026-12-07, `public_cible/`)
- S-01 — Proposition de valeur, modèle économique et prix, registre des associés — `✅ fait le 2026-12-07`
- S-02 — Choix par défaut à faire valider par le client — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### ECR-0253 — Facturation récurrente et abonnements (2026-12-07, `public_cible/`)
- F-01 — Contrats récurrents et factures brouillon — `✅ fait le 2026-12-07`
- F-02 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### ECR-0073 — Tenir la caisse (Micro-entreprises, 2026-12-07)
- C-01 — Caisse du jour — `✅ fait le 2026-12-07`
- C-02 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Écrans partiels — Stock et approvisionnement (2026-12-07, `test.txt` section 2)
- SP-01 — ECR-0086 Plan de réapprovisionnement, ECR-0121 Approvisionnement industriel — `✅ fait le 2026-12-07`
- SP-02 — ECR-0257 Catalogue : variantes — `✅ fait le 2026-12-07`
- SP-03 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Écrans partiels — BFR et trésorerie (2026-12-07, `test.txt` section 2)
- BT-01 — ECR-0084 BFR simplifié, ECR-0122 BFR et cycle industriel — `✅ fait le 2026-12-07`
- BT-02 — ECR-0124 Prévision cash industrielle, ECR-0095 Prévision glissante 13 semaines — `✅ fait le 2026-12-07`
- BT-03 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Écrans partiels du contre-audit — Clients et sources de données (2026-12-07)
- CS-01 — ECR-0075 Clients et carnet de dettes — `✅ fait le 2026-12-07`
- CS-02 — ECR-0193 Sources de données et synchronisation — `✅ fait le 2026-12-07`
- CS-03 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Écrans partiels — Rapports de gestion (2026-12-07, `test.txt` section 2)
- RP-01 — ECR-0149 Choisir un rapport de gestion — `✅ fait le 2026-12-07`
- RP-02 — ECR-0150 Sélectionner indicateurs et présentation — `✅ fait le 2026-12-07`
- RP-03 — ECR-0151 Suivre les rapports produits et partagés — `✅ fait le 2026-12-07`
- RP-04 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Écrans partiels — Documents et imports (2026-12-07, `test.txt` section 2)
- DI-01 — ECR-0006 Coffre des documents (et ECR-0038) — `✅ fait le 2026-12-07`
- DI-02 — ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 Imports — `✅ fait le 2026-12-07`
- DI-03 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Écrans partiels — Startups : capital et investisseurs (2026-12-07, `test.txt` section 2)
- SI-01 — ECR-0068 / ECR-0218 Valorisation et dilution — `✅ fait le 2026-12-07`
- SI-02 — ECR-0220 Salle documentaire investisseur — `✅ fait le 2026-12-07`
- SI-03 — ECR-0070 Dossier investisseurs — `✅ fait le 2026-12-07`
- SI-04 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### R39 — Remarques du client (2026-12-07, fin de `test.txt`)
- R39-01 — « Il y a que celle de 50/30/20 et je n'arrive pas à l'utiliser » — `✅ corrigé le 2026-12-07`
- R39-02 — Académie FINCLUDIA : un espace à part, accessible directement — `✅ fait le 2026-12-07`
- R39-03 — Formations réparties par public — `✅ fait le 2026-12-07`

### ECR-0182 — Risques, incidents et arbitrages projet (2026-12-07, contre-audit)
- RK-01 — Registre des risques et incidents — `✅ fait le 2026-12-07`
- RK-02 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### ECR-0051 — Passage à une structure supérieure (2026-12-07, contre-audit)
- ST-01 — Situation, plafond, parcours comparés, feuille de transition — `✅ fait le 2026-12-07`
- ST-02 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique, indicative ; les plafonds suivent les seuils de P7-04, encore à confirmer)`

### ECR-0143 — Gérer les offres et places attribuées (2026-12-07, contre-audit)
- OP-01 — Offres, achat de places, attribution, factures — `✅ fait le 2026-12-07`
- OP-02 — Choix par défaut à faire valider — `✅ retenu le 2026-12-08 (valeur logique en place, modifiable)`

### Tests de bout en bout — remise au vert (2026-12-08)
- E2E-01 — Trois tests en échec corrigés — `✅ fait le 2026-12-08`

### Audit de l'administration — chaque réglage et sa conséquence (2026-12-08)
- AUD-01 — Nouveau test navigateur `tests/e2e/admin-audit-journey.test.js` — `✅ fait le 2026-12-08`
- AUD-02 — Certificat révoqué encore présenté comme valide — `✅ corrigé le 2026-12-08`
- AUD-03 — Forum : rien ne signalait au tableau de bord les messages en attente ni les signalements — `✅ corrigé le 2026-12-08`
- AUD-04 — Réglages : la confirmation « Paramètres enregistrés » n'apparaissait jamais — `✅ corrigé le 2026-12-08`
- AUD-05 — Contre-valeur : le cours ne disait pas de quelle devise il s'agit — `✅ corrigé le 2026-12-08`
- AUD-06 — Deux types de compte pouvaient porter le même nom — `✅ corrigé le 2026-12-08`
- AUD-07 — Tests relancés après ces corrections

### R40 — Remarques du client (2026-12-08)
- R40-01 — Site public vu par un administrateur : liens regroupés sous « Plus » — `✅ fait le 2026-12-08`
- R40-02 — Carte « Revenus » de l'accueil : textes raccourcis — `✅ fait le 2026-12-08`
- R40-03 — Académie : changer de langue menait à /ar/academie (erreur 404) — `✅ corrigé le 2026-12-08`
- R40-04 — Académie : parcours côte à côte — `✅ fait le 2026-12-08`
- R40-05 — Recherche d'écrans dans toutes les fenêtres, et plus tolérante — `✅ fait le 2026-12-08`
- R40-06 — Caisse : section « Écarts » masquée quand il n'y en a pas — `✅ fait le 2026-12-08`
- R40-07 — Tests

### R41 — Retours du 2026-12-09
- R41-01 — Académie : une carte par parcours, en ligne pleine largeur (description, étapes, bouton), les unes sous les autres, sans défilement horizontal — `✅ fait le 2026-12-09`
- R41-02 — Changer d'écran gardait la position de défilement de l'écran précédent : un nouvel écran s'ouvre en haut (`client/src/router/ScrollReset.jsx`) ; le retour arrière garde sa position — `✅ corrigé le 2026-12-09`
- R41-03 — Parcours de l'Académie mal attribués : ils suivent désormais la section 5 du référentiel pédagogique (parcours thématiques par public, niveau conseillé, intitulé de certification). Le contenu déjà importé (12 parcours thématiques) est utilisé, plus rien n'est « en préparation » — `✅ corrigé le 2026-12-09`
- R41-04 — Espace PME renforcé : 30 indicateurs de plus branchés (dette, échéances à 12 mois, couverture de la dette, résultat et ratios issus de la comptabilité, rotation des stocks, cycle de trésorerie, obligations, complétude du dossier…) ; nouveau registre des dettes (ECR-0103, dans « Risques, dette et couverture ») ; menu PME en Direction financière / Performance / Trésorerie / Pilotage / Financement ; « Projets financiers » ouvert aux PME, PMI et micro-entreprises — `✅ fait le 2026-12-09`
- R41-05 — Parcours de démarrage des espaces pro : version détaillée du classeur (7 à 13 étapes selon le public), chaque étape ouvre son écran ; les étapes cochées avant ce changement repartent de zéro — `✅ fait le 2026-12-09`
- R41-06 — Publics du référentiel sans parcours dans l'Académie (demandeur d'emploi, colocataire, couple, famille, artisan, porteur de projet) — `❌ refusé le 2026-12-09, non retenu`

### R42 — Retours du 2026-12-09 (circuit par public, gestion de projet)
- R42-01 — Chaque public ne voit que les sections prévues pour lui dans le référentiel ; le serveur refuse les autres (ex. l'auto-entrepreneur n'a plus associés, financement participatif, factures à financer, dettes ni écritures comptables) — `✅ fait le 2026-12-10`
- R42-02 — Espace « Projets » à part (/projets), pour tous les publics : portefeuille, création avec budget de référence, tableau de bord (valeur acquise, indices de coût et de délai), jalons, coûts engagé / facturé / payé, risques. Types de projet et champs propres à chaque public — `✅ fait le 2026-12-10`
- R42-03 — Menu de l'espace pro rangé selon la navigation de chaque public (10 menus) — `✅ fait le 2026-12-10`
- R42-04 — Auto-entrepreneur : bloc « Mes démarches » dans « Inscription, statut et carte » — 6 étapes cochées à la main avec leur date (FINCLUDIA ne fait pas l'inscription), activité déclarée (la liste officielle n'est pas chargée : jamais « confirmée »), dates de la carte avec rappel 60 jours avant la fin ; les pièces restent dans Documents. Réservé à l'auto-entrepreneur (403 pour les autres). Migration `20261226120000_ae_formalities` — `✅ fait le 2026-12-10`
- R42-05 — `mise-a-jour-base.sql` : un second import échouait sur des contraintes anciennes (espaces partenaires, proformas, retours et transferts de stock) ; chaque contrainte est posée dans sa dernière version. Migration `20261225120000_project_space` ajoutée, fichier rejoué deux fois sans erreur ; zip refait — `✅ corrigé le 2026-12-10`
- R42-06 — Suite complète du 2026-12-10 : 10 échecs. 7 venaient de la charge (base de test à court de connexions avec 12 tests en parallèle) et passent seuls. 3 venaient de R42 : le registre des associés est réservé aux start-ups (ECR-0069), l'import d'écritures est réservé aux publics qui tiennent la comptabilité, et le cabinet mandaté (ECR-0251) peut de nouveau tenir les écritures de la profession libérale, de l'auto-entrepreneur et de la micro-entreprise, dont le G13 vient de ces écritures (le titulaire n'a toujours pas la comptabilité dans son menu) — `✅ corrigé le 2026-12-10`

### R43 — Retours du 2026-12-10 (« une erreur est survenue », lenteurs et bugs en ligne)
- R43-01 — Journal des incidents techniques (administration → Plateforme → « Incidents techniques ») : erreurs du serveur, réponses de 2 s ou plus, erreurs et coupures vues dans les navigateurs, avec l'écran, la durée et une référence. Gardé 30 jours, sans donnée personnelle (identifiants masqués), au plus 120 écritures par minute. Migration `20261227120000_tech_incidents` — `✅ fait le 2026-12-10`
- R43-02 — Une lecture qui échoue sur un redémarrage de l'hébergeur ou une coupure brève (502, 503, 504, pas de réponse) est relancée une fois après 0,8 s avant d'afficher une erreur ; les enregistrements ne sont jamais relancés seuls — `✅ fait le 2026-12-10`
- R43-04 — Suite complète du 2026-12-10 : partie serveur 2 610/2 613. Les 3 écarts venaient du journal des incidents (route publique /api/incidents non déclarée dans l'audit, référence d'erreur non prévue par le test de durcissement, test unitaire bloqué par une écriture en base) ; tests mis à jour et journal limité aux vraies requêtes de l'application — `✅ fait le 2026-12-10`
- R43-05 — Version lisible sur /api/health (`version` 0.5.0, `releasedAt`), réglée dans server/src/config/version.js — `✅ fait le 2026-12-10`
- R43-06 — Pied de page : « Site réalisé par AYWEB » avec lien vers https://ay-web.com/ (fr/en/ar) — `✅ fait le 2026-12-10`
- R43-07 — Passage navigateur en lecture seule sur 78 pages publiques de fincludia.com : affichage médian 0,8 s, serveur 0,07 s, aucune erreur ; pics ponctuels de 1 à 7 s côté hébergeur sur 6 pages ; article de blog « azdda » publié avec images supprimées (à dépublier). Le journal enregistre désormais aussi les pages lentes — `✅ fait le 2026-12-10`
- R43-08 — Disque plein (19 Go de profils Chrome laissés par les tests) : nettoyé, et chaque test navigateur efface maintenant son profil — `✅ fait le 2026-12-10`
- R43-09 — Suite complète 0.5.0 : serveur 2 613 verts ; navigateur verts après relance seule (3 tests rendus robustes : ils agissaient avant l'arrivée de la liste des comptes ou des scénarios). Le balayage complet (6 tours) laisse parfois une page vide au hasard en fin de série, jamais la même, toutes correctes ouvertes seules : limite de la machine de test, pas de l'application — `✅ fait le 2026-12-10`
- R43-10 — Test de charge refait le 2026-12-12 (08h35–08h42, lecture seule, nouveaux visiteurs) : 0 erreur jusqu'à 5 visiteurs simultanés ; le décrochage à 3 du premier test venait de sa connexion lente. Mais 18 faults « processus d'entrée » (limite 50) : les fichiers du site passaient par Node (~35 requêtes simultanées par nouveau visiteur) — `✅ diagnostiqué le 2026-12-12`
- R43-11 — Version 0.5.1 : au démarrage, l'application recopie assets/, ocr/ et les icônes dans public_html (seulement si son .htaccess pointe vers larbi-app ; jamais index.html ni sw.js), servis ensuite par le serveur web sans compter dans la limite. Vérifié en ligne avec test-statique.txt — `✅ fait le 2026-12-12, à mettre en ligne`
- R43-12 — Constats du 2026-12-12 : l'hébergeur arrête l'application après ~10 s sans requête (redémarrage = 2,5–3 s pour le visiteur suivant) ; `PassengerMinInstances` refusé dans le .htaccess (erreur 500, ligne retirée) → à demander à l'hébergeur. Test à 10 visiteurs depuis une seule IP : décroche après 50 s alors que CPU 12 %, mémoire 263 Mo/2 Go, EP 0 → limite par adresse IP côté hébergeur, pas le compte. Les 5 faults du 11/12 à 11h22 ne viennent pas de visiteurs (3 requêtes dans le journal nginx entre 11h20 et 11h25) — `✅ diagnostiqué le 2026-12-12`
- R43-13 — Version 0.5.2 : Excel (exceljs) et l'envoi d'e-mails (nodemailer) chargés seulement quand on s'en sert ; chargement de l'application ~1,9–2,4 s → ~1,2–1,6 s en local — `✅ fait le 2026-12-12, à mettre en ligne`
- R43-14 — Bilan de lançabilité du 2026-12-12 : en-têtes de sécurité, TLS (1.0/1.1 refusés), SPF/DKIM/DMARC, sitemap, 404, fichiers sensibles non exposés = OK. Redirection http→https activée dans cPanel par le client ; sauvegardes : manuelles (mutualisé) — `✅ fait le 2026-12-12`
- R43-15 — Version 0.6.0 : bibliothèques mises à jour (site : 0 faille, dont pdf.js 6 ; serveur : 25 alertes → 9, restantes sur l'outil Prisma et des parties d'exceljs non utilisées) ; suppression de compte corrigée (espace partagé, paiements et forum passent à un « Ancien membre » anonyme au lieu d'être effacés ou de bloquer) ; textes admin/entreprise chargés à la demande (fichier principal 936 → 688 Ko) — `✅ fait le 2026-12-12, à mettre en ligne (Run NPM install requis)`
- R43-03 — Accélérer les écrans qui ressortent du journal en ligne — `⏳ après la mise en ligne`

### R44 — Retours du 2026-12-12 (référentiel Algérie 2026, simulateurs IFU / CNAS / CASNOS)
- R44-01 — Simulateur IFU (/outils/ifu) : régime général (5 % production/vente, 12 % autres, minimum 30 000 DA, plafond 8 M DA) et auto-entrepreneur (0,5 %, minimum 10 000 DA, plafond 5 M DA) ; échéancier 100 % ou 50/25/25 avec dates, déclarations G12 / G12 bis (première année : G12 bis seule), majorations de paiement et de dépôt tardifs calculées à part ; au-delà du plafond « non calculé » avec renvoi au régime réel — `✅ fait le 2026-12-12`
- R44-02 — Simulateur CNAS (/outils/cnas) : 9 % salarié, 25 % employeur, 0,5 % œuvres sociales, IRG, net et coût employeur, totaux mensuels et annuels pour N salariés, ventilation par branche (S03 à S07), rythme de déclaration selon l'effectif ; mêmes taux et même barème que la paie — `✅ fait le 2026-12-12`
- R44-03 — Simulateur CASNOS (/outils/casnos) : 15 % (7,5 + 7,5) d'une assiette bornée entre le SNMG annuel et 20 fois ce montant (43 200 à 864 000 DA), échéance 1er juillet (1er octobre agricole) ; auto-entrepreneur : forfait 24 000 DA montré à côté des 15 %, le moins cher signalé — `✅ fait le 2026-12-12`
- R44-04 — Règles à confirmer dans l'administration (DEC-001) : FISC-003 (barème et paiement IFU) et FISC-004 (majorations) ajoutées ; PARM-005 (CASNOS) et PARM-006 (CNAS) préremplies avec le référentiel. Tant qu'elles ne sont pas confirmées, chaque résultat affiche « valeurs provisoires » — `⏳ confirmation par l'administrateur`
- R44-05 — Recherche d'activités (/outils/activites) : 1 564 activités ouvertes à l'auto-entrepreneur (ANAE, libellés fr/ar) et 2 132 codes CNRC avec statut (libre / réglementée / bloquée) et autorité de tutelle ; listes chargées à la demande, sans requête au serveur. Libellés arabes du CNRC non repris (texte arabe du document source illisible), libellés français ANAE parfois collés (« Assistant enorganisation ») tels que dans la source — `✅ fait le 2026-12-12`
- R44-06 — Délai de déclaration CNAS : réponse du client (2026-12-16) — 30 jours après chaque mois (et non 15) ; DAS annuelle dans les 30 jours suivant l'année (échéancier fiscal : 30 janvier au lieu du 31) ; déclaration d'embauche à la CNAS dans les 10 jours suivant le recrutement, rappelée sur la fiche de chaque salarié recruté depuis moins de 40 jours — `✅ fait le 2026-12-16`
- R44-07 — Référentiel Algérie 2026, lot 2 : formes juridiques J01–J22 (/outils/formes : associés, capital, responsabilité, direction, fiscalité, social, création), publics P01–P21 (/outils/publics : définition, formes possibles avec lien vers chaque forme, régime, protection sociale, création, engagements comptables, tableau de bord, et leur checklist), circuits internationaux I01–I13 (/outils/international). Textes repris du classeur, traduits en anglais et en arabe, chargés à la demande sans requête au serveur. Checklists (198 actions — le classeur en compte 198, pas 197) suivies dans la fiche de l'organisation : publics retenus (par défaut d'après le public FINCLUDIA, cumulables jusqu'à 6), chaque action « À faire / Fait / N/A » avec motif obligatoire pour N/A, avancement = faites / applicables comme l'onglet Suivi ; lu par tous les membres, tenu par qui peut modifier la fiche, chaque changement au journal. Migration 20261229120000_referentiel_checklist — `✅ fait le 2026-12-12`
- R44-08 — Nom et prénom pour tous les comptes (inscription, profil) ; le nom complet reste tenu à jour à partir des deux. Comptes existants : écran « Complétez votre identité » (/identite) à la prochaine entrée dans un espace — `✅ fait le 2026-12-12`
- R44-09 — Identité professionnelle à l'inscription pour les espaces Professionnels, International et Cabinet, selon la situation : « société créée ? » ; si non, rien d'autre ; si oui, nom de la société, statut juridique (J01–J22), NIF, NIS, numéro d'assurance sociale (CNAS/CASNOS) et RC, sauf pour les statuts sans registre du commerce (AE, artisan, profession libérale, association, coopérative, bureau de liaison, EPIC…). Contrôlé par le serveur (champs manquants nommés) — `✅ fait le 2026-12-12`
- R44-10 — Espace « Cabinet comptable » (/cabinet), 4e espace ouvert à l'inscription par le type « Comptable / expert-comptable » : le cabinet est créé avec le compte, qui en est responsable ; menu latéral portefeuille, pièces, anomalies, revue, dossiers comptables, financement, journal, équipe, veille réglementaire, forum des professionnels. Le responsable ajoute un collaborateur par l'e-mail de son compte (l'espace s'ouvre pour lui) et le retire ; le cabinet garde toujours un responsable — `✅ fait le 2026-12-12`
- R44-11 — Correction : un rechargement de page sur /projets (et désormais /cabinet, /identite) répondait avec un statut 404 côté serveur ; ces adresses sont maintenant des pages privées (servies, non indexées) — `✅ fait le 2026-12-12`

### R45 — Retours du 2026-12-14 (complément 2 : référentiel juridique, SCF, GAFI, gestion de projet)
- R45-0 — Nouvelle numérotation du « Référentiel juridique, fiscal et comptable 2026 » : formes J01–J21 (tableau de décision, checklist de création en 6 étapes, obligations après création), tronc commun C-BASE (9 étapes, décret 23-169), publics P01–P17 (qualification, parcours de création, obligations, tableau de bord, contrôles), clés de lecture F/C/V/G et sources officielles S01–S24 ; textes traduits en anglais et en arabe. Les 198 actions des checklists sont reportées sur les 17 publics (181 après fusion des doublons) ; les états déjà cochés en 0.7.0 sont repris automatiquement. Identité professionnelle : formes J01–J21, comptes existants convertis par la migration 20261230120000_referentiel_renumbering. Pas de régime spécial « label startup » (non fourni par le client) — `✅ fait le 2026-12-14`
- R45-A — Moteur de recherche : les barres de recherche des espaces (pro, international, cabinet, projets, budget) trouvent aussi les comptes SCF (336 comptes, classes 1 à 7), les activités CNRC et auto-entrepreneur (ANAE, dont la micro-importation 080101), les formes, les publics et les pays. Nouvelle page « Plan SCF » (/outils/scf). Pays : registre de 112 pays (GAFI appel à l'action et liste grise, liste UE et changements annoncés, accord UE, GZALE, accords bilatéraux, ZLECAf avec la liste des Douanes), page « Pays et risques » (/outils/pays, synthèse, traités, contrôles, sources) et alerte dans le formulaire et la carte d'une opération d'import-export. Administration : « Pays et risques » (/admin/pays) pour mettre à jour chaque pays et les dates des listes, chaque modification historisée avec sa décision. Migration 20261231120000_trade_countries ajoutée à mise-a-jour-base.sql — `✅ fait le 2026-12-14`
- R45-E — Régimes fiscaux et cotisations alimentés par le référentiel (« je prends le statut startup, rien n'est renseigné ni le régime ni les cotisations ») : chaque public P01–P17 (page Publics et checklist de la fiche entreprise) affiche son régime fiscal (F01 IFU, IFU auto-entrepreneur, F02 BNC, F03 IRG-BIC, F04 IBS, micro-importation, association) et ses cotisations (CASNOS, forfait auto-entrepreneur, CNAS) avec les taux du référentiel 2026 ; la fiche fiscale de l'entreprise les montre pour son régime ; le comparateur « Passer à une structure supérieure » ne dit plus « bloqué » pour le réel et les cotisations. Règle startup du client : au régime du réel ; label Startup déclaré sur la fiche fiscale (date d'obtention, renouvellement) → acomptes et solde de l'IBS (ou IFU) marqués « exonéré » pendant 4 ans, 6 si renouvelé, déclarations maintenues ; SPAS réservée aux startups labellisées. Migration 20270101120000_startup_label ajoutée à mise-a-jour-base.sql. À confirmer par le client : durée 4 + 2 ans et cotisations sociales maintenues pendant le label — `✅ fait le 2026-12-15`
- R45-B — Renseignements à l'inscription pour chaque public (« Dossier entité » du référentiel) : après l'identité pro, un profil d'activité — résidence (wilaya ou pays), nature et code d'activité, date de début, chiffre d'affaires réel ou prévu, salariés, affiliation CASNOS/CNAS, régime fiscal — puis les questions propres au public : profession et n° d'ordre (profession libérale), carte ANAE (auto-entrepreneur, une fois créé), stade et label Projet innovant (startup en création), stade et label Startup avec sa date (startup), carte de micro-importateur, sens des échanges et pays (import-export), projet en Algérie (diaspora), profession et n° d'inscription à l'ordre (cabinet). Les comptes pro existants le complètent à leur prochaine connexion (page Identité). La première organisation du public du compte est pré-remplie : NIF, NIS, RC, wilaya, code d'activité, régime, label Startup (R45-E). Migration 20270102120000_activity_profile ajoutée à mise-a-jour-base.sql — `✅ fait le 2026-12-15`
- R45-D — SCF officiel, états financiers et schémas comptables (« le SCF et les états financiers à importer de l'État », « les schémas comptables dépendent de chaque opération ») : la nomenclature officielle (336 comptes) devient la référence de validité des comptes de la comptabilité (30, 31, 609, 785… acceptés). Comptabilité → nouvel onglet « États officiels » : bilan actif EF01 (brut, amortissements et provisions, net, N−1), bilan passif EF02 et compte de résultat par nature EF03 (totaux I à X), calculés sur l'année civile choisie avec les correspondances de comptes publiées au JO 19/2009, contrôles (équilibre actif/passif, résultat du TCR = résultat du bilan, comptes non repris listés) et export CSV ; présentés, jamais certifiés. Vérifié sur le cas complet du manuel du client (bilan 1 603 000 DA, résultat net 48 100 DA). Nouvelle page « SCF officiel » (/outils/scf-officiel) : cadre légal et seuils, modèles EF01 à EF07, correspondances, annexe AN01 à AN06, petites entités PE01 à PE04, règles d'évaluation, fonctionnement des comptes, glossaire de 99 termes, avec recherche (texte publié en français). Nouvelle page « Schémas comptables » (/outils/schemas-comptables) : les 185 écritures types E001 à E185 du manuel, par chapitre et par recherche, et le manuel complet ; les schémas sont aussi dans la recherche globale. Chaque compartiment (achats, stock, production, ventes, RH, paie, financement, dettes, passage à une structure supérieure, import-export, comptabilité) renvoie à ses chapitres de schémas ; la saisie d'une écriture peut partir d'un schéma (comptes repris, 445-D → 4456, 445-C → 4457, montants à saisir). Pas de migration — `✅ fait le 2026-12-15`
- R45-C — Gestion de projets (« intégrer le dossier et donner la main à l'utilisateur pour choisir ou prioriser les outils de travail qu'il veut utiliser ») : espace projets → nouvelle vue « Dossier du projet ». Le dossier part du modèle métier du public (référentiel GP01 à GP12 : auto-entrepreneur GP01, micro-importateur GP02, startuppeur GP03, startup GP04, micro-entreprise GP06, profession libérale GP07, PME GP08, PMI GP09, diaspora GP10, import-export GP11, modèle modifiable) et d'un mode (essentiel, structuré, avancé) ; l'utilisateur garde les outils qu'il veut et les classe par priorité (le premier s'ouvre en premier) : checklist, SWOT (facteurs avec impact × urgence, stratégies TOWS), objectifs SMART (indicateur, base, cible, échéance, mesure → atteint / non atteint / non mesurable), Business Model Canvas (9 blocs), chronogramme (fenêtres en semaines ou mois depuis T0, dates réelles, statut, prérequis), indicateurs, et les écrans jalons, coûts, risques et tableau de bord. Un outil retiré est masqué, son contenu conservé ; le modèle propose, le dossier garde sa copie. Nouvelle vue « Référentiel projet » : les 12 modèles (étapes, checklist, indicateurs, risques, SWOT, SMART, chronogramme) et la méthode complète du document, avec recherche (en français). Migration 20270103120000_project_dossier ajoutée à mise-a-jour-base.sql — `✅ fait le 2026-12-15`
- R45-F — Retours du 2026-12-15 : (1) « Schéma comptable » ouvert depuis l'espace auto-entrepreneur menait à la gestion budgétaire (ou à l'accueil pour un compte sans budget) : les pages de référence (IFU, CNAS, CASNOS, activités, formes, publics, international, pays, plan SCF, SCF officiel, schémas comptables) sont désormais communes à tous les espaces et gardent le menu de l'espace d'où on les ouvre. (2) Référentiel de gestion de projet intégré à chaque public, comme les schémas comptables : l'accueil de chaque organisation affiche le modèle de projet de son public (GP01–GP12 : présentation, mode, premières étapes, lien vers le modèle et création d'un dossier) ; la page Publics indique pour P01–P17 le modèle correspondant (modèle le plus proche signalé pour incubateur, scale-up, investisseur étranger, cabinet, association) ; le modèle s'ouvre déplié depuis son lien — `✅ fait le 2026-12-15`
- R45-F — Relecture des pièces jointes du client, écarts corrigés : (1) calendrier fiscal aligné sur le référentiel 2026 — nouveau régime « réel, personne physique (IRG) » F03 (G50 mensuelle, G11 au 30 avril, pas d'IBS), le réel société F04 garde l'IBS et la G4 ; BNC : G50 trimestrielle, acomptes IRG 20 mars et 20 juin, solde 20 mai, G13 30 avril, G1 30 juin N+1 ; IFU : G12 30 juin sauf la première année, paiement fractionné 25 % au 15 septembre et 25 % au 15 décembre (optionnel) ; tous régimes : G8 dans les 30 jours du début d'activité (nouvelle date sur la fiche fiscale, pré-remplie depuis le profil), employeur : G29 au 30 avril N+1 et taxe de formation et d'apprentissage par semestre (20 juillet, 20 janvier, « si assujetti ») ; (2) états officiels : tableau des flux de trésorerie méthode indirecte EF06 et variation des capitaux propres EF07, avec contrôles (variation de trésorerie expliquée, capitaux propres = bilan) et conventions affichées, vérifiés sur le cas du manuel (trésorerie 0 → 1 134 200, financement 1 450 000, capitaux propres 1 048 100) ; TCR par fonction, TFT direct et annexe signalés comme non automatisés ; (3) dossier de projet : changement de modèle en conservant le contenu (GP-T16), noté au journal ; (4) profil d'activité : assujettissement à la TVA et régime comptable C01/C02/C03 (facultatifs) ; (5) opérations d'import-export : pays d'origine distinct de la provenance, accord invoqué (UE, GZALE, ZLECAf, bilatéral, aucun) avec alerte s'il ne figure pas au registre des pays, code tarifaire SH. Reportés au lot suivant du plan du client : historique des versions du SWOT (GP-T11) et dépendances calculées du chronogramme (GP-T14). Migrations 20270104120000_activity_start, 20270104130000_tax_regime_irg et 20270104140000_operation_origin ajoutées à mise-a-jour-base.sql — `✅ fait le 2026-12-15`
- R45-G — Relevé test.txt du 2026-12-15, points A2 et A3 : (A2) sur les pages de référence communes (schémas comptables, plan SCF, SCF officiel, IFU, CNAS, CASNOS, activités, formes, publics, international, pays), le bouton Retour ramène à l'espace d'où l'on vient (« Retour : PME », Auto-entrepreneur, International, Cabinet, Projets) et non plus au catalogue de la gestion budgétaire ; les liens internes de ces pages (schémas d'un compartiment, publics de la checklist, pays d'une alerte, guide des régimes) restent dans l'application ; (A3) encadré « Schémas comptables de ce compartiment » sur tous les onglets : accueil et rapports (clôture, inventaire = chapitres 03 et 08), trésorerie, immobilisations et patrimoine (04), financement, investisseurs, risques, formalités, passage à une structure supérieure (06), import-export (07 et 02), documents, comptabilité (tous les chapitres) ; il s'affiche désormais sous tout le contenu de l'onglet. Paquet refait avec les corrections du 15/12 (A1) — `✅ fait le 2026-12-16`
- R45-H — Relevé test.txt, points A4, B1, B3, C1, C2 et C4 (en partie) : (C1/C2) états des petites entités en comptabilité de trésorerie (arrêté du 26 juillet 2008, annexe 2) pour la profession libérale, l'auto-entrepreneur, la micro-entreprise et la micro-importation — PE01/PE02 situation de fin d'exercice, PE03 compte de résultat simplifié, PE04 variation de trésorerie — calculés depuis les règlements des factures de vente et d'achat déjà saisies et un inventaire de clôture annuel (trésorerie, stocks, immobilisations, emprunts, apports, dépenses hors factures), ouvertures reprises de la clôture précédente, capital déduit, écart de trésorerie affiché et non forcé, seuils de la comptabilité simplifiée contrôlés (10 / 6 / 3 M DA, 9 salariés, deux exercices), export CSV ; sous Comptabilité et Rapports (micro-importation : Rapports) ; vérifiés sur un cas calculé à la main (résultat 242 000, bilan 422 000, capital 160 000) ; le bloc « Ce que cet espace ne produit pas » de la trésorerie dit désormais où sont le bilan et le compte de résultat. (A4) schémas par public selon la matrice des parcours du manuel (ch. 11.1) : 16 pour l'auto-entrepreneur, 23 pour la profession libérale, 38 pour la micro-entreprise, 20 pour la micro-importation, avec « Voir les 185 schémas » ; le bouton Retour nomme le public de l'espace d'origine. (B1) l'onglet Projets de chaque organisation est le dossier de projet lui-même (liste, dossier du projet choisi, premier projet créé sur place avec le modèle GP du public) ; jalons, coûts, tableau de bord et risques à un clic dans l'espace Projets. (B3) un seul canvas : l'onglet Validation n'avait pas de BMC en 9 blocs mais une proposition de valeur ; le BMC du dossier l'affiche et la reprend en un clic (segments, proposition de valeur), l'onglet Validation renvoie au dossier. (C4, en partie) états officiels EF01 à EF07 aussi sous Rapports pour les publics qui tiennent des livres ; l'espace Cabinet reste à faire. Migration 20270105120000_small_entity_closing ajoutée à mise-a-jour-base.sql — `✅ fait le 2026-12-16`
- R45-I — Relevé test.txt, points C4 (fin) et A5 : (C4) encadré « États financiers » sur l'accueil et le pilotage de chaque organisation, qui mène à ses états (PE01 à PE04 pour les petites entités, EF01 à EF07 pour les publics qui tiennent des livres) ; l'espace Cabinet voit les états PE de ses clients sous « Dossiers », sous mandat « finance », peut saisir l'inventaire de clôture (trace au journal du cabinet), et jamais pour un public qui n'a pas ce module (PME). (A5) bouton « Comptabiliser (schéma) » sur l'opération elle-même : facture de vente (E028, E029 pour la PMI), facture d'achat selon sa famille (E001 marchandises, E004 matières, E043 honoraires, E010 sinon), lot de paie validé (E089, IRG des primes en 442, retenues sur net en 425), ligne de marchandises (E153) ou de droits de douane (E154) d'une importation ; il ouvre la saisie d'écriture pré-remplie (schéma, journal, date, pièce, libellé, montants), vérifiée puis enregistrée en brouillon par l'utilisateur — rien n'est comptabilisé tout seul. Réservé aux rôles qui écrivent en comptabilité (startup, PME, PMI, import-export). Pas de migration — `✅ fait le 2026-12-16`
- R45-J — Relevé test.txt, point B2 (en partie) : nouvel outil « Étapes » du dossier de projet, en tête de chaque mode : les étapes du modèle GP (GP01 à GP12) suivies une seule fois (la checklist garde les contrôles du modèle), avec leur état (à faire, en cours, fait, sans objet avec motif obligatoire — « désactiver avec motif »), la preuve attendue et un lien vers l'onglet de l'organisation qui réalise l'étape (formalités/fiche, financement, ventes, import-export, production, analytique…), seulement si le public a cet onglet. Bloc « Obligations réglementaires » : les obligations ne sont pas recréées dans le projet, elles restent celles du calendrier fiscal de l'organisation (dossier + règle + période), et un jalon interne ne déplace jamais une échéance légale (GP-T05, GP-T13) ; lien vers ce calendrier. Un dossier commencé avant reste valide (pas d'étapes, bouton « Reprendre les étapes du modèle »). Reste de B2 : la liste des obligations affichée dans le projet lui-même, la composition de modèles (GP-T02). Pas de migration — `✅ fait le 2026-12-16`
- R45-K — Relevé test.txt, point B4 : composition du dossier de projet (partie 03) — le modèle principal combiné avec un ou deux autres (« une PMI exportatrice combine GP09 et GP12 », GP-T02 / GP-T15) et huit extensions (employeur, innovation, investissement, import/export, devises, qualité, sous-traitance, financement), chacune ajoutant son étape (avec l'onglet qui la réalise : paie, validation, financement, import-export, production, achats) et ses contrôles. Ce qu'un modèle ou une extension propose s'ajoute une seule fois (étapes, contrôles, SWOT, objectifs, activités dédoublonnés) ; le modèle principal ne change pas ; les obligations restent uniques au niveau de l'organisation, un seul bloc partagé ; les coûts restent ceux du projet, jamais doublés. Un modèle retiré laisse son contenu ; une extension retirée retire son étape tant qu'elle est « à faire ». Contrôles serveur : pas de combinaison avec soi-même, chaque modèle et extension une fois, deux modèles combinés au plus, origine de chaque étape. Pas de migration — `✅ fait le 2026-12-16`
- R45-L — Relevé test.txt, point B5 (en partie) : (1) coût final estimé du projet selon la méthode du référentiel (partie 07) — réalisé + engagé restant + reste à faire non engagé (nouveau champ du projet, saisi sous Coûts) — et écart au budget de référence en montant et en %, formules E116 / E117 ; « non calculé », jamais 0, tant que le reste à faire n'est pas saisi ; un coût engagé qui devient facturé et validé passe de l'engagé au réalisé sans être compté deux fois — vérifié sur le cas B du document (GP-T06 : 2,1 M DA, +5 %). (2) clé analytique du projet : un centre de coûts de l'organisation (déjà porté par les factures) ; les ventes et achats HT des factures affectées à ce centre et ce qui a été encaissé ou décaissé dessus s'affichent dans le projet (autre devise comptée à part) ; un centre d'une autre organisation est refusé. Migration 20270106120000_project_finance ajoutée à mise-a-jour-base.sql. Reste de B5 : prévisionnel 36 mois en trois scénarios et trésorerie glissante 13 semaines par projet (elles existent au niveau de l'organisation : plan de trésorerie 13 semaines, seuil de rentabilité, autonomie/runway, BFR dans le pilotage), rattachement des commandes et des écritures au projet — `✅ fait le 2026-12-16`
- R45-M — Relevé test.txt, point B6 (en partie) : (1) GP-T11 — chaque enregistrement qui modifie le SWOT garde la version remplacée (facteurs et stratégies) dans le journal du projet ; « Versions précédentes du SWOT » les affiche avec la date et l'auteur ; les objectifs SMART ne sont pas touchés. (2) GP-T14 — une activité du chronogramme peut attendre d'autres activités (10 au plus) ; une boucle, une attente de soi-même ou d'une activité inconnue est refusée (écran et serveur) ; une activité attendue qui finit plus tard décale ses suivantes, affiché en hachuré avec « S5–S6 au lieu de S3–S4 (référence) », la fenêtre saisie restant la référence ; les échéances légales ne sont pas dans le chronogramme. (3) Tests ajoutés : GP-T03 (GP03 sans dossier fiscal : pas de calendrier fiscal), GP-T04 (GP03 → GP04 → GP05 : preuves, étapes et budget conservés, chaque changement au journal), GP-T07 (cabinet sans mandat, ou avec un mandat « finance » : pas d'accès aux projets). Liens de l'onglet Projets de l'organisation espacés (ils étaient collés). (4) GP-T08 — un jalon de projet peut reposer sur une hypothèse de l'atelier de validation (startups) ; dès qu'elle est invalidée (avec son résultat, obligatoire), le jalon ne peut plus être déclaré ni accepté, seulement refusé ; l'écran affiche « Bloqué » avec l'hypothèse, la date et le résultat. Migration 20270107120000_milestone_hypothesis ajoutée à mise-a-jour-base.sql. (5) GP-T09 — vérifié par un test : un budget modifié n'est plus la référence tant qu'il n'est pas réapprouvé ; l'ancienne référence reste au journal. (6) GP-T10 — un projet clôturé affiche que les obligations de l'organisation restent dues ; elles ne changent pas (vérifié sur le calendrier fiscal) ; l'export reste disponible. B6 est complet — `✅ fait le 2026-12-16`
- R45-N — Relevé test.txt, point B7 : les fiches de travail de l'annexe A sont les outils du dossier (cadrage = fiche du projet, SWOT, SMART, planning = chronogramme, KPI = indicateurs), déjà des formulaires ; « Exporter le dossier (CSV) » (dans le dossier et le tableau de bord du projet) les sort en un fichier : cadrage, SWOT et stratégies, SMART (mesure absente dite « non mesuré », jamais 0), planning avec dépendances, étapes, checklist, KPI, jalons (avec leur hypothèse), coûts et journal d'audit. Une cellule qui commence comme une formule est neutralisée ; chaque export est tracé au journal ; un projet non partagé n'est pas exportable par un tiers — `✅ fait le 2026-12-16`
- R45-O — Relevé test.txt, point C3 : dans « États officiels », trois ajouts calculés depuis les écritures validées, N et N−1. (1) EF04 compte de résultat par fonction, sur une affectation écrite à l'écran (coût des ventes = 60 − 72 − 73 ; coûts commerciaux = 623 ; charges administratives = 61, 62 hors 623, 63, 64, 68 ; autres produits 74, 75, 78 ; autres charges 65), avec le détail par nature demandé par le modèle (personnel, amortissements) ; contrôle : même résultat net que EF03. (2) EF05 flux de trésorerie par la méthode directe : chaque mouvement de trésorerie classé selon les autres comptes de son écriture, la TVA suivant la contrepartie principale ; sur le cas du manuel on retrouve exactement son flux d'activité de 41 200 DA (l'écart de présentation signalé en R45-F n'existe plus dans cette méthode) ; un virement entre deux banques ne compte pas ; un compte non classé reste visible et nommé ; contrôle : variation expliquée = variation réelle. (3) Annexe AN01 à AN06 : immobilisations, amortissements, pertes de valeur, participations, provisions, échéances ; ce que les livres ne donnent pas (chiffres des filiales, échéances des emprunts au-delà d'un an) est marqué « à compléter », jamais 0. Restent à rédiger par le comptable : les informations écrites de l'annexe. Pas de migration — `✅ fait le 2026-12-16`
- R45-P2 — Méthode ABC (test.txt I.9) : dans « Coût de revient et marges », bloc « Méthode ABC — coût par activité » : activités, inducteur, volume (capacité non utilisée signalée et non imputée), coût unitaire, part de chaque produit, coût complet ABC comparé à la méthode des centres, contrôle ; exemple du manuel (9.3 : réglages 2 000 DA, commandes 300 DA, A 28 000, B 32 000) — `✅ fait le 2026-12-16`
- R45-Q — Saisies des indicateurs (test.txt I.8) : les 90 indicateurs que la plateforme ne calcule pas (temps passé, CAC, voyages, rapatriement, apurement, délais et coûts de règlement, cadence, goulots, énergie, maintenance, pièces manquantes…) reçoivent une valeur par mois (montant, %, nombre, jours, mois) avec note et pièce ; le tableau de bord affiche la dernière, marquée « valeur saisie, non calculée » ; un indicateur calculé ne se saisit pas. Migration 20270109120000_indicator_entries ajoutée à mise-a-jour-base.sql — `✅ fait le 2026-12-16`
- R45-R — Traductions (test.txt I.6) : les 185 schémas comptables avec le manuel (12 chapitres) et le référentiel de gestion de projet (GP01–GP12 et la méthode) en anglais et en arabe ; la page s'affiche dans la langue choisie, avec la mention « traduction du document original en français, la version française fait foi » ; codes, comptes et montants identiques ; la recherche trouve les schémas dans la langue de l'utilisateur. Le SCF officiel reste en français (version arabe officielle du Journal officiel à récupérer) — `✅ fait le 2026-12-16`
- R45-S — Label startup (test.txt I.1) : réponse du client (2026-12-16) — 4 ans + 2 ans en cas de renouvellement, cotisations sociales non comprises dans l'exonération : conforme à R45-E, rien à changer — `✅ confirmé le 2026-12-16`
- R45-P — Relevé test.txt, points D1 à D4 et fin de B5 : (D1) coûts complets par centres (manuel SCF, chapitre 09) — Analytique → « Coûts complets » : produits, centres auxiliaires répartis à 100 % sur les principaux, unités d'œuvre, coût d'achat, de production, de revient, stock au coût moyen, résultat par produit et rapprochement avec la comptabilité ; le cas PMI du manuel redonne A 82 000, B 65 000, total 147 000, stock final 152 000. (D2) 49 indicateurs des tableaux de bord par public branchés sur des données réelles (AE : CA / plafond, provision, cotisations ; PMI : utilisation, rebut, OF ouverts et en retard, coût matière unitaire, écart au standard ; récurrent : MRR, attrition ; opérations : coût et marge unitaires, avaries ; import-export : exposition de change). (D3) libellés du plan de comptes en arabe. (D4) forme juridique J01–J21 dans la checklist de la fiche entreprise, ses 6 étapes suivies, alerte si le régime fiscal déclaré ne correspond pas à la forme. (B5) prévisionnel 36 mois en trois scénarios et trésorerie 13 semaines dans le dossier de projet ; commandes et écritures rattachées au projet (charges et produits comptables du projet). Non fait : méthode ABC, indicateurs sans données (temps facturable, CAC, voyages, rapatriement…) — `✅ fait le 2026-12-19`
- R46 — Complément 3 du 2026-12-18 (paie et RH, espaces des cabinets, circuit de validation des comptes) :
- R46-1 — Paie et RH : (1) contrôle du lot de paie par une autre personne que le préparateur, avec comparaison au lot précédent (effectif, brut, net, cotisations salariales et patronales, IRG) et note de contrôle, puis approbation — jamais par le préparateur ; (2) dossier employeur : n° CNAS, agence, date d'affiliation, attestation, convention collective, établissement, statut social du dirigeant (CNAS / CASNOS / à qualifier, jamais assimilé d'office à un salarié), périodicité DAC (trimestrielle sous 10 salariés, mensuelle au-delà, 15 jours après la période), droit d'employer à vérifier pour l'AE et le micro-importateur ; (3) dossier salarié : identité, motif et terme du CDD, période d'essai, classification, horaires, affiliation et accusé, site, service, centre de coût, banque et RIB (réservé à la paie), intégration (visite médicale, sécurité, équipements, règlement), départ (motif, préavis, solde, certificat, sortie CNAS), avec alertes (CDD incomplet, affiliation, intégration, RIB en double, départ incomplet) ; (4) tableau de bord RH filtré par période et site : effectif, rotation, absentéisme, congés restants, masse salariale et coût employeur des lots validés, coût par centre, dettes sociales et IRG retenu des livres validés, prochaines échéances G50 / DAC / DAS — `✅ fait le 2026-12-19`
- R46-2 — Espaces des cabinets : (1) rôles expert-comptable (visa 2) et commissaire aux comptes (lecture seule, aucune écriture ni visa) ; (2) qualité professionnelle déclarée avec sa référence, vérifiée par l'administration (Partenaires → Qualités professionnelles) : aucun titre sur simple déclaration ; (3) mandat avec deux périmètres séparés « paie » et « dépôt des déclarations » ; (4) missions par mandat (tenue, révision, comptes, fiscalité, paie, conseil, audit réservé à un commissaire aux comptes vérifié) avec tâches, chef de mission, honoraires au forfait ou au temps passé, temps saisis par les collaborateurs et validés par le chef de mission (jamais par l'auteur), clôture avec bilan des travaux ; (5) accueil du cabinet : dossiers actifs, échéances à 7 et 30 jours, retards, pièces manquantes, dossiers de clôture en attente de visa, charge de l'équipe du mois — `✅ fait le 2026-12-19`
- R46-3 — Circuit de validation des comptes annuels (Comptabilité → « Clôture annuelle et visas », et Cabinet → « Clôture et visas ») : un dossier par exercice, saisie → revue → visa 1 → visa 2 → dépôt autorisé → déposé → archivé (rejet → reprise) ; pré-contrôle bloquant (aucune écriture, déséquilibre, compte hors nomenclature, brouillons, balance, régime non confirmé) et alertes (doublons probables, compte 471, banque non rapprochée, mois non clôturés) ; 7 cycles de révision avec responsable et conclusion ; chaque visa signe l'empreinte des écritures validées de l'exercice, toute modification annule les visas et renvoie en revue ; visa 1 par un réviseur du cabinet distinct du préparateur, visa 2 par un expert-comptable vérifié distinct du visa 1 ; sans cabinet, approbation du titulaire après la revue, sans faux visa ; déclaration selon le régime (G4 réel société, G11 réel personne physique, G13 BNC, G12 bis IFU — jamais de G4 sur l'IFU) ; dépôt enregistré seulement avec référence et accusé ; paiements partiels suivis à part (déposé ≠ payé) ; historique de chaque étape (acteur, côté, date, commentaire, preuve). Migrations `20270109120000_payroll_firm_closing` et `20270109130000_firm_roles`. Non fait : signature électronique, télédéclaration, API/webhooks ERP, MFA, honoraires dans la comptabilité du cabinet, pointage et heures de nuit, PDF signé des bulletins — `✅ fait le 2026-12-19`
- R46-4 — Vérification du 2026-12-19 : suite serveur complète 2700/2701 (le seul échec, le contrat client/serveur sur l'adresse du tableau de bord RH, corrigé et repassé seul) ; parcours e2e complément 3, dossier de projet, identité/cabinet, petites entités, bulletins de paie : 27/27. Corrigés après lecture des captures : indicateurs RH affichés deux fois (le tableau de bord, filtrable par période, remplace les anciennes tuiles sur 12 mois), code brut du régime dans la clôture (« reel » → libellé complet), montant du forfait d'une mission marqué « facultatif » alors qu'il est exigé, libellés collés à leur champ. Paquet 0.7.0 refait (1 184 fichiers) et démarré en local : pages et nouvelles routes répondent. ✅ fait le 2026-12-19
- R47-1 — Fin des points PARTIEL et NON FAIT de test.txt (complément 3) : indicateurs par public alimentés (E135–E162, 30 clés restent « non suivi » faute de définition exploitable) ; temps passé par client sur l'accueil du cabinet ; tâches par organisation (référentiel, obligations à 30 jours) ; trésorerie 13 semaines du projet depuis ses factures réelles ; heures de nuit et jours fériés en paie (majoration fixée par l'employeur, anomalie si absente) ; historique du contrat et avenants ; sceau d'intégrité des bulletins validés et sa vérification ; double authentification (comptes, exigence du cabinet, réinitialisation par l'administration) ; honoraires facturés en brouillon dans les livres du cabinet ; méthode ABC (manuel 9.3 : 2 000 / 300 DA, A 28 000, B 32 000) ; API et webhooks du cabinet (/api/v1/cabinet, jetons à portée limitée avec les droits de leur auteur, écritures entrantes en brouillon, doublon refusé, révocation immédiate, webhooks signés HMAC avec journal et renvoi, adresses privées refusées). Migrations `org_tasks`, `payroll_hours`, `mfa`, `firm_books`, `firm_api`. Non faisable sans API officielle ni prestataire agréé : signature électronique qualifiée, télédéclaration — `✅ fait le 2026-12-19`
- R47-2 — Vérification 0.8.0 du 2026-12-19 : suite serveur complète 2704/2710 (5 échecs, tous corrigés puis repassés : variable non documentée, tournure interdite, champ `mfa` dans deux listes attendues, libellé E149 « Résultat de gestion » devenu « Solde de trésorerie des factures (12 mois) » ; 1 test ignoré) ; nouveaux tests 8/8 ; parcours e2e 35/36 puis 36/36 — l'échec était un vrai défaut : la fiche salarié plantait à l'ouverture (devise lue dans une variable inexistante), corrigé ; cases de l'écran API mal alignées, corrigées après lecture des captures. `mise-a-jour-base.sql` rejoué en entier sans erreur. Paquet 0.8.0 (1 194 fichiers) démarré en local : version 0.8.0, pages 200, adresse inconnue 404, nouvelles routes 401 sans session ou jeton. ✅ fait le 2026-12-19
- R47-3 — Auto-entrepreneur (« la comptabilisation se fait mal », 2026-12-19) : (1) la G12 lisait le chiffre d’affaires dans des comptes que l’AE ne tient pas (0 affiché) — elle part maintenant du registre (factures, avoirs déduits), de même la G12 de la micro-entreprise IFU et la G13 BNC (recettes encaissées − dépenses payées) ; (2) TVA refusée sur les ventes sous l’IFU (saisie, modification, acompte, import Excel), champ masqué ; (3) registre des recettes et dépenses (niveau C01) dans Comptabilité, CSV, CA face au plafond, IFU indicatif (AE 0,5 % min. 10 000 DA ; IFU général 5 %/12 % selon la nature, min. 30 000 DA), CASNOS forfait 24 000 DA ; états PE01–PE04 non imposés à l’AE (affichables sur demande ou si C02). Cas faits à la main : 950 000 DA → IFU 10 000 (minimum) ; 3 000 000 DA → 15 000 ; dépassement des 5 M DA signalé.
- R47-4 — Signature électronique simple (loi 15-04) : factures, devis, avoirs, achats et bulletins validés ; tracée à l’écran ou nom saisi, confirmée par mot de passe (et code de double authentification s’il est activé) ; empreinte SHA-256 du contenu, date, IP, appareil ; une signature par personne et par version ; signature invalide dès que le contenu change ; preuve imprimée sous la pièce ; page publique /signature/<identifiant>. Non qualifiée (certificat d’un prestataire agréé requis). Secrets de double authentification et de webhooks chiffrés en base (AES-256-GCM, SECRETS_KEY ou clé dérivée de JWT_SECRET ; anciens secrets lus tels quels). Liens /rapport-partage/… et /dossier-investisseur/… : 200 au lieu de 404. Migrations sealed_secrets et signatures.
- R47-5 — Tests légers du 2026-12-19 : nouveaux tests AE 6/6, signatures et secrets 4/4 ; complément 3, imports, petites entités, rapports, authentification, sécurité des routes, cohérence et unitaires : tout passe après correction (ordre d’import d’un test, type des identifiants de la migration signatures) ; parcours écran registre AE et petites entités 6/6 ; paquet démarré en local. Suite serveur complète non relancée.
- R47-6 — Fusion du 2026-12-19 avec « corr 26.5 » (travail du 2026-12-16 fait ailleurs) : gardés de corr 26.5 la méthode ABC (R45-P2, plus complète : capacité non utilisée, comparaison avec les centres ; remplace celle de R47-1, les données déjà saisies restent compatibles), les saisies d'indicateurs (R45-Q, migration indicator_entries ajoutée à mise-a-jour-base.sql), les traductions EN/AR des schémas et du référentiel projet (R45-R), le rappel de déclaration d'embauche CNAS à 10 jours et la DAS au 30 janvier, le délai CNAS de 30 jours (choix confirmé le 2026-12-19, au lieu des 15 jours mis d'après le complément 3) ; gardés de nos travaux tout le reste (R46, R47). Tests après fusion : fonctionnels des deux côtés, sécurité des routes, cohérence et unitaires 900/901 puis 5/5 sur le seul fichier corrigé (le test de saisie d'indicateurs de corr 26.5 visait cadence, énergie et pièces manquantes, calculées depuis R47-1 : il vise maintenant les heures de retouche et l'écart matière) ; parcours écran coût de revient/ABC, référentiel traduit, 0.8.0, registre AE : 13/13. Suite complète non relancée.
| R47-7 | 2026-12-20 | Recette en ligne avec des comptes « test recette » (15 comptes, organisations « TEST RECETTE — … ») : 45 contrôles sur les cas chiffrés du client (AE, SARL du manuel, PMI coûts complets et ABC, paie, G13) tous justes ; 41 contrôles aux limites (trop-perçu, avoir trop grand, double clic, 8 factures simultanées, cloisonnement entre comptes, garde-fous comptables, barème IRG de 20 000 à 200 000 DA, espace particulier). Trois défauts trouvés et corrigés : (1) un libellé commençant par « = » devenait une formule dans les exports CSV (registre, factures, clients, paie, rapports, coffre, liasse, production, passeport) → apostrophe devant ; (2) une date avec heure (« 01/01 00 h 30 » à Alger) tombait l'année d'avant → les dates de factures, paiements et taux sont ramenées au jour d'Alger, et la date du jour des formulaires est la date locale ; (3) 8 factures émises au même instant : une refusée → nouvel essai avec une courte pause. Point soumis au client : la G13 compte les recettes TVA comprise. Tests : nouveaux 3/3, ciblés 1174/1174, parcours factures et registre 9/9. |
| R47-8 | 2026-12-20 | Réponses de l'utilisateur sur la TVA et le plafond. (1) IFU : la TVA n'est pas incluse — le chiffre d'affaires du registre et de la G12 est hors taxe (identique sous l'IFU, où une vente ne porte pas de TVA). (2) Réel : TVA collectée et déductible déjà tenues en comptabilité (4457 / 4456, G50). (3) BNC : chaque encaissement et chaque paiement du registre est séparé entre hors taxe et TVA, au prorata de sa pièce ; la G13 déclare les recettes et dépenses hors taxe, la TVA collectée, déductible et à reverser est montrée à part (registre, G13, CSV). (4) Plafond d'une pièce : 100 milliards DA TTC, au-delà « Montant trop élevé » (motif amountTooLarge, création et modification, lignes comprises). Tests : nouveaux 6/6, ciblés 1009/1009, parcours factures, registre et petites entités 13/13 ; scripts de recette rejoués en local 45/45 et 41/41. |
| R47-9 | 2026-12-20 | IFU (décisions de l'utilisateur et du client). (1) Base nette : recettes encaissées − dépenses payées, jamais sous 0, minimum ensuite (registre, G12, provision AE du tableau de bord E119, simulateur public avec un champ « dépenses payées »). (2) Activité mixte sous l'IFU général : chaque vente dit « biens » (5 %) ou « services » (12 %), vide = l'activité du profil ; le net est réparti au prorata des encaissements de chaque partie (cas du guide : 2 M de biens + 1 M de services = 100 000 + 120 000). Migration 20270112120000_sale_ifu_nature. (3) Factures non payées ou payées en partie au 31/12 signalées (registre et G12) avec le reste dû : hors de la base de l'année. (4) Avoirs et remboursements déduits : l'avoir du chiffre d'affaires, et un avoir sur une facture déjà encaissée devient un remboursement (ligne négative des recettes, à la date de l'avoir) ; de même pour un avoir fournisseur sur un achat payé. Personnel : l'AE et le micro-importateur n'en ont pas besoin (rien à faire). Tests : nouveaux 9/9, ciblés 1174/1174 puis 116/116, parcours 13/13 ; scripts de recette en local 50/50 et 41/41. |
| R47-10 | 2026-12-20 | Base de l'IFU corrigée (le client : « le chiffre d'affaires est calculé sur l'ensemble des factures encaissées … les seules charges à déduire sont celles des remboursements clients et les avoirs, pas d'autres »). Base = factures encaissées HT − remboursements et avoirs ; les dépenses ne sont plus déduites (registre, G12, provision E119, simulateur public : le champ « Dépenses » devient « Remboursements et avoirs »). Le registre sépare le « Chiffre d'affaires imposable (base de l'IFU) » du tableau recettes / dépenses. Tests : ciblés 122/122, tableaux de bord + écrans 11/11, scripts de recette en local 50/50 et 41/41. | Fait |
| R47-11 | 2026-12-20 | Plafond (le client : « pas facturé, encaissé, avec soustraction des avoirs et des remboursements des contrats annulés ») : le plafond de 5 M DA (AE) et de 8 M DA (IFU) est comparé au CA imposable (encaissé HT − remboursements − avoirs) — registre, G12, tableau de bord E118, écran Évolution, simulateur public. Marge testée à l'écran dans les deux cas (onglet « Charges et marges », carte « Marge indicative » de l'accueil) : les deux répondent ; la carte elle-même n'est pas cliquable, seule l'icône « Pourquoi ? » s'ouvre. Défaut trouvé et corrigé : « Charges par famille » restait « non calculé » avec des achats (une liste du pilotage du même nom masquait le chiffre). Tests ciblés 127/127. | Fait |
| R47-12 | 2026-12-20 | Remarques du client sur l'auto-entrepreneur (test.txt 1.2 à 6.2) : factures par état et % dû (ventes et achats), paiement partiel à la création, « encaisser le reste », remboursement sur avoir (une ligne, sortie de trésorerie, déduit du CA imposable), apports/retraits/solde de départ du titulaire (migration owner_moves) et trésorerie réelle, compte professionnel, tableaux de bord AE regroupés (13 → 8), charges TTC sous l'IFU, marge détaillée, schémas AE sur l'accueil, retour arrière à la même position, checklist/identité/cabinet retirés pour l'AE, passeport et rapport de gestion AE, GP01 seul. | Tests ciblés 888 + 421 (corrigés : 3 + sécurité relancée seule 4/4), nouveau test des flux 3/3 calculé à la main, parcours écran AE, facturation, tableaux de bord, projets : tous passés. Suite complète non relancée. |
| R47-13 | 2026-12-20 | Chasse aux écarts entre les chiffres du site et les documents du client : coût employeur = brut + 25 % (75 000 pour 60 000, fonds 0,5 % suivi à part, Paie RH §05 et référentiel) dans la paie, le simulateur et l'écriture de paie (manuel E089–E092) ; IFU au minimum non fractionné (référentiel F09) ; IFU micro-importation par opération 0,5 % × (valeur en douane + droits) × 1,30 avec alerte au-delà de 1 800 000 DA par déplacement (LF 2026 art. 143) ; G13 BNC : amortissements du registre déduits et IRG brut au barème annuel (cas du référentiel 1 100 000 → 226 800). Vérifiés concordants : taux IFU, minimums, plafonds, barème IRG, CNAS, CASNOS, SNMG, calendriers, seuils petites entités, 49 cas de 30_TESTS_CALCUL. | Tests ciblés 277 (2 attentes de l'ancienne règle mises à jour) puis 128/128, nouveaux tests des cas du client 6/6, parcours écran fiscal, paie et commerce 22 + 9 passés. Suite complète non relancée. |
| R47-14 | 2026-12-20 | Remarques du client sur l'AE (captures 1 à 3) : fiche fiscale de l'AE avec son régime (0,5 %, 10 000 DA, 5 M DA, CASNOS forfait) et sans label Startup (réservé aux startups) ; plafond 5 M DA par défaut (confirmé par le client) et 8 M DA pour l'IFU général, alertes à 70/80/90/100 % et au dépassement (accueil, registre, page « structure supérieure », notification par palier) ; chiffre des factures prioritaire sur un montant déclaré vide, montant formaté ; bloc « Votre activité » sur l'accueil AE (CA facturé, CA encaissé, reste à encaisser, marge) ; trésorerie en deux parties (activité / capital personnel), solde de départ seulement s'il existe ; tous les schémas comptables retirés de l'espace AE (liens, accueil, bouton « Comptabiliser »). | Tests ciblés 112 (3 attentes mises à jour) puis 8 + 8, parcours écran AE 3/3 et transition 2/2, captures vérifiées. Suite complète non relancée. |
| R47-15 | 2026-12-20 | Chasse aux écarts (suite) : IBS indicatif dans la liasse au taux de l'activité déclarée (19 % production, 23 % BTPH et tourisme, 26 % autres ; aucun taux choisi à la place de l'entreprise), acompte de 30 % (référentiel F04, RGL-0094), choix « activité pour l'IBS » sur la fiche fiscale (migration ibs_activity) ; TVA mois par mois au réel (collectée − déductible − crédit reporté, cas du référentiel 38 000 − 19 000 = 19 000) ; CSV de la liasse sans code ni taux mêlés aux montants. Vérifiés concordants : pénalités de retard, branches CNAS, taxes de formation, règles RGL-0090/0091/0112. | Tests ciblés 210/210, nouveau parcours écran fiche fiscale PME et AE (8/8 du fichier), captures vérifiées. Suite complète non relancée. |
| R48-1 | 2026-12-20 | Remarques formulaires : formulaire d'identité (inscription et page « Complétez votre identité ») découpé en étapes (compte, entreprise, activité, chiffres et statut, questions du public) ; troisième réponse « Je n'ai pas d'entreprise : je veux seulement gérer mon budget » (rien d'autre demandé, sauf cabinet) ; champs manquants signalés en rouge sur le champ et son libellé dans tous les formulaires (refus côté écran ou côté serveur) ; « facultatif » à droite du libellé ; codes internes (C01–C03, F01…, GP01…, E001…, EF01…, PE01…, AN01…, J…, P…) et mentions du « référentiel » retirés des écrans en fr/en/ar ; « Aide & support » et le bouton du haut ouvrent puis referment l'aide ; changer de langue dans /projets, /cabinet ou /identite ne mène plus à une page introuvable (/en/projets) ; /academie modernisée sans changer sa mise en page (une carte par parcours : liseré de couleur par groupe, étapes en frise numérotée, certification et niveau en pastilles, bouton fléché) | Serveur ciblé 882/882 ; parcours écran 29/29, identité 9/9, projets 8/8 (captures vérifiées). Suite complète non relancée. |
| R49-1 | 2026-12-20 | Document du client « FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs_Regles_et_Recette » (sections 3 à 5, tests T03 à T09) : (1) le chiffre d'affaires encaissé ne baisse qu'au remboursement effectif payé sur l'avoir, à sa date — un avoir seul sur une facture encaissée laisse un montant « à rembourser » (avant : la baisse se faisait à la date de l'avoir) ; (2) mouvements hors activité par nature : emprunt reçu, capital remboursé, intérêts, IFU payé, CASNOS payée, transfert banque ↔ caisse (net global nul), solde de départ par compte (banque/CCP, caisse) — migration 20270115120000_owner_move_kinds, déjà dans mise-a-jour-base.sql (contrainte du bloc owner_moves mise dans sa dernière version) ; (3) bloc « gestion » du registre : CA facturé net, CA encaissé net, dépenses nettes, marge de trésorerie et taux (« non calculable » si CA nul), créances et dettes (dont échues), à rembourser, trésorerie ouverture / entrées / sorties / fin / variation par compte, excédent après IFU, CASNOS et intérêts ; (4) accueil AE : ces tuiles, détail de la marge dépliable avec lien vers le registre ; rapport de gestion AE : tableau « Gestion et trésorerie » ; (5) facture imprimée sous l'IFU : ni ligne HT ni TVA à 0 %, mention « TVA non applicable – régime IFU ». Tests : nouveau finAeCorrectifs (le cas complet de la section 5 : 92 000 / 42 000 / 50 000 à 54,35 % / 158 000 / 49 500 / 154 000 dont banque 134 000 et caisse 20 000 / excédent 14 000 / IFU 10 000) ; finAutoEntrepreneur et finRecetteEnLigne mis à jour (remboursement effectif) ; tests serveur touchés 65/65, cohérence 38/38, e2e ae-register-journey 3/3 (marge, détail, trésorerie, lien registre). |
| R49-2 | 2026-12-20 | Suite du document AE : (1) passeport AE : mêmes chiffres que l'accueil et le registre (CA facturé, marge et taux, flux nets, trésorerie, créances et dettes dont en retard, excédent) ; (2) créances et dettes à la fin de la période sur tout l'historique (factures des années précédentes comprises) ; (3) accueil AE : période au choix (année, mois, année précédente, du … au …) gardée dans l'adresse (retour arrière), l'IFU et le plafond restant ceux de l'année — GET /registre?from&to ; (4) inscription AE : situation obligatoire (projet, en cours, actif, cessation), dates de la carte ANAE et affiliation CASNOS facultatives ; (5) règlement groupé de plusieurs factures (POST /reglements-groupes, chaque part contrôlée avant toute écriture) et référence bancaire refusée une seconde fois (409 duplicatePayment) ; remboursement proposé sur la facture « à rembourser » (avoirId) ; (6) clôture de l'exercice AE par le titulaire seul (confirmation, année terminée), plus aucune saisie datée dans l'année close (factures, avoirs, règlements, mouvements : 409 periodClosed), réouverture avec motif — POST /registre/:year/cloturer|rouvrir, sur les mois de fin_ledger_periods. Aucune nouvelle migration. Tests : finAeCorrectifs 4/4, identity 24/24, tests serveur touchés 31/31 et 24/24, e2e ae-register-journey 5/5 (période et retour arrière, règlement groupé, clôture et réouverture). Non fait : T12 (bascule effective vers un nouveau statut avec archive AE et reprise des soldes) ; T10 à vérifier en recette sur le modèle GP01 (prévision de projet existante). |
| R49-3 | 2026-12-20 | T12 du document AE, décision de l'utilisateur « la même organisation à qui on va faire évoluer son statut » : dans l'onglet Passage à une structure supérieure, le titulaire choisit le nouveau statut (personne physique IFU/réel → micro-entreprise ; EURL, SARL, SPAS, SPA, SNC → entreprise), une date d'effet du mois en cours, un motif, et confirme. La même organisation change de public, de forme et de régime ; ses mois AE antérieurs sont clos ; factures, créances et dettes ouvertes continuent sans copie ; les années passées se lisent toujours en AE (registre, rapport, passeport) ; l'historique des statuts s'affiche sur la fiche ; l'espace s'ouvre sur le nouveau public. Migration 20270116120000_status_changes. Au passage : libellé « Démarches » manquant sur l'aperçu de l'espace AE. Tests : finAeCorrectifs 5/5 (T12), finTransition, cohérence 46/46, e2e fin-transition-journey 3/3. | Fait — l'espace d'arrivée suit la taille (loi 17-02 : TPE < 10 personnes et < 40 M DA → Micro-entreprise PUB-05 ; au-delà → PME PUB-06), annoncé avant la confirmation |
| R49-4 | 2026-12-20 | T10 du document AE (projet équipement) : le prévisionnel du dossier de projet affiche un plan de financement, à part des scénarios — besoin = investissement + trésorerie minimale, ressources = trésorerie de départ + apports et emprunts, financement manquant (ou excédent). Cas du client : 150 000 + 50 000 = 200 000, apport 120 000, manque 80 000. Prévision seule : ni CA ni trésorerie réelle touchés. SMART et chronogramme déjà en place. Tests : unitaire projectForecast (T10), e2e project-dossier-journey 9/9. | Fait |
| R49-5 | 2026-12-20 | Paquet de mise en ligne refait (larbi-en-ligne/larbi-app.zip, 1218 fichiers, sans .env ni node_modules) avec R49-1 à R49-4 ; mise-a-jour-base.sql à jour jusqu'à 20270116120000_status_changes. | Prêt à mettre en ligne |
| R50-1 | 2026-12-20 | Cabinets — recevoir les dossiers des clients (complement 3, 02 Espace cabinet) : réponse à une demande avec le FICHIER, dépôt spontané de pièces, doublon arrêté par l'empreinte (motif pour garder), lecture du coffre du client par le cabinet sous mandat « documents » (non confidentiel, journalisé), invitation d'un client par le cabinet (le client choisit la portée), fil de messages par mandat, lettre de mission jointe, portefeuille avec pièces déposées et dernier message. Migration 20270117120000_firm_dossiers (dans mise-a-jour-base.sql, importée deux fois sans erreur). | Tests : finFirmDossier 7/7, finAccountingFirm 12/12, e2e firm-dossier-journey 3/3, complement3-journey 3/3, cohérence 43/43 |
| R50-2 | 2026-12-20 | Diaspora D2 (SIM-130, SIM-180, CMP-062) : plan de financement d'un projet — sources datées avec leur état (prévue, confirmée, reçue), en devise au cours daté ; besoin = budget + fonds de roulement initial ; manque sur le sécurisé et si tout le prévu arrive ; répartition fonds propres / dettes / aides ; mensualité indicative des dettes ; calendrier des entrées et mois de couverture. Les fonds confirmés du projet sont calculés depuis le plan. Migration 20270118120000_project_fundings (dans mise-a-jour-base.sql, importée deux fois). | Tests : finProjectFunding 2/2, finDiaspora, e2e project-funding-journey 1/1, project-dossier-journey, cohérence — 56/56 |
| R50-3 | 2026-12-20 | Diaspora D1 (ECR-0379 « Investir en Algérie ») : nouvel onglet de l'espace Diaspora — entrées du client (type de projet, avancement, wilaya, apport et devise, pays de résidence, forme juridique, avantages AAPI), parcours calculé (qualification, mandataire, secteur, AAPI, banque, foncier, autorisations, création, social, exploitation), pièces à obtenir cochables avec taux de complétude, règles internationales I01–I04, interlocuteurs avec sites officiels, « Constituer la checklist » (publics P14/P15 du référentiel), « Préparer le dossier » (impression). Mention « sans garantie d'éligibilité ». Pas de migration (stocké avec les checklists du référentiel). Nouvelle tâche G1 (cachet de l'entreprise) notée dans test.txt. | Tests : finInvestAlgeria 5/5, finReferentielChecklist, e2e invest-algeria-journey 1/1, cohérence — tout passe |
