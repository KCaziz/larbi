# Guide de prise en main — administrateur FINCLUDIA

Ce guide s'adresse à la personne qui administre la plateforme. Il couvre la connexion à l'administration, la gestion des comptes, le comparateur bancaire, les référentiels, la sauvegarde et la mise en ligne. Les deux dernières parties demandent un accès à l'hébergement (cPanel) ; les autres se font depuis le navigateur.

Rédigé le 26/12/2026, pour la version 0.8.0.

---

## 1. Se connecter à l'administration

1. Ouvrir le site et se connecter avec un compte qui a le rôle administrateur.
2. Aller sur `/admin` (par exemple `https://votre-domaine/admin`). Le menu de gauche regroupe l'administration en cinq parties : vue d'ensemble, contenus, assistant, finance, plateforme.

**Donner ou retirer le rôle administrateur.** Ce rôle ne se donne jamais depuis le site : c'est voulu, pour qu'un compte ne puisse pas se l'attribuer. Il se donne sur le serveur, à un compte déjà inscrit :

- donner le rôle : `npm run make-admin -- adresse@domaine.com`, dans le dossier `server` ;
- le retirer : `npm run make-admin -- adresse@domaine.com --remove`.

Le changement vaut dès la requête suivante, sans reconnexion.

**Bonnes pratiques.**
- Un compte administrateur par personne, jamais partagé.
- Activer la double authentification sur les comptes administrateurs.
- Retirer le rôle dès qu'une personne quitte ses fonctions.

---

## 2. Gérer les comptes

Menu **Plateforme → Utilisateurs**.

Pour chaque compte, l'administrateur peut changer :
- le **rôle** (utilisateur ou administrateur) ;
- le **niveau d'accès** (standard ou premium) ;
- le **statut** du compte (actif ou suspendu) ;
- le **type de compte** (particulier, professionnel…).

Il peut aussi **réinitialiser la double authentification** d'une personne qui a perdu son téléphone : elle devra la reconfigurer à sa prochaine connexion.

La même page gère les **types de compte** proposés à l'inscription : en créer, les modifier, les retirer.

**Ce que l'administrateur ne voit pas.** Il n'a accès à aucune donnée financière des organisations ni des personnes : leurs écritures, documents, coffre et recherches lui répondent « introuvable ». C'est une garantie de confidentialité, vérifiée par les tests.

**Demandes sur les données** (menu Plateforme). Les demandes d'accès, de rectification ou de suppression faites par les personnes au titre de la loi 18-07 arrivent ici.

---

## 3. Le comparateur bancaire

Menu **Finance → Comparateur**.

- **Banques.** Ajouter, modifier ou retirer un établissement.
- **Conditions par thème.** Pour chaque thème (comptes, cartes, crédits…), saisir ou corriger les conditions de chaque banque.

Chaque condition affichée aux personnes porte sa date. Une condition qui n'a pas été revue depuis 30 jours est signalée « à revoir », et retirée de la comparaison après 60 jours. Il faut donc revoir les conditions régulièrement.

---

## 4. Les référentiels

| Menu | Ce qu'on y fait |
| --- | --- |
| Finance → Cours des devises | Saisir les cours officiels de la Banque d'Algérie, avec leur date. Ils servent de cours proposé dans les opérations en devises ; un cours déjà saisi par une organisation n'est jamais remplacé. |
| Finance → Pays et risques | Tenir la liste des pays : listes du GAFI et de l'Union européenne, accords commerciaux de l'Algérie. |
| Contenus → Barèmes versionnés | Publier une nouvelle valeur réglementaire (taux, seuil, plafond) avec sa date d'effet. Une version passe par une révision puis une approbation faites par deux personnes différentes. Tant qu'aucune version n'est publiée, les calculs concernés l'indiquent à l'écran. |
| Contenus → Veille réglementaire | Suivre les règles et leurs sources officielles. Chaque source a une fréquence de vérification ; une source non revérifiée à temps est signalée « à revérifier » aux personnes. |
| Finance → Partenaires | Les offres et demandes des partenaires. |
| Plateforme → Incidents techniques | Les erreurs et les lenteurs vues en ligne, gardées 30 jours. Utile pour signaler un problème avec sa référence. |

Les contenus (formations, articles, rubrique « Apprendre », missions, médiathèque, certificats, lettre d'information, forum, assistant) se gèrent dans la partie **Contenus** et **Assistant** du même menu.

---

## 5. Sauvegarder

### Le fichier `.env` du serveur

Le fichier `server/.env` sur l'hébergement contient les réglages secrets : accès à la base, clés de chiffrement, messagerie. Il n'est **jamais** dans le dépôt de code ni dans le paquet de mise en ligne.

- **En garder une copie** hors du serveur, dans un endroit protégé (coffre de mots de passe, support chiffré), à chaque modification.
- **Ne jamais changer `SECRETS_KEY` ni `JWT_SECRET`** une fois le site en service : les données chiffrées (par exemple certaines informations du personnel) deviendraient illisibles, et toutes les sessions seraient coupées.
- **Avant la prochaine mise en ligne**, ajouter `SECRETS_KEY` dans le `.env` en ligne s'il n'y est pas encore (une longue chaîne aléatoire, gardée ensuite telle quelle).
- La liste des réglages possibles, sans leurs valeurs, est dans `server/.env.example`.

### La base de données et les fichiers déposés

`node scripts/backup-database.js`, dans le dossier `server`, sauvegarde la base et les fichiers privés déposés par les personnes (pièces, justificatifs) dans le dossier de sauvegarde, avec la date, et garde les 14 dernières sauvegardes.

- La programmer chaque jour avec le planificateur de tâches de cPanel.
- Copier régulièrement les sauvegardes **hors du serveur** : le script ne les envoie nulle part.
- `node scripts/verify-backup.js` vérifie que la dernière sauvegarde se restaure : il la recharge dans une base jetable du même serveur, jamais dans la vraie, et compare le nombre de tables.

---

## 6. Mettre en ligne une nouvelle version

L'application tourne sur l'hébergement cPanel, par « Setup Node.js App ». Une mise en ligne se fait en quatre étapes.

1. **Sauvegarder** la base et le `.env` (partie 5).
2. **Remplacer les fichiers** de l'application par le contenu de `larbi-en-ligne/larbi-app.zip`. Le zip n'a pas de dossier racine et ne contient pas de `.env` : le `.env` en place est conservé.
3. **Mettre à jour la base** : importer `larbi-en-ligne/mise-a-jour-base.sql` dans phpMyAdmin. Le fichier peut être rejoué sans risque : ce qui existe déjà n'est pas recréé. S'il est trop lourd pour phpMyAdmin, l'importer en deux fois.
4. **Redémarrer** l'application dans « Setup Node.js App », puis ouvrir `/api/health` : la réponse doit indiquer que la base répond. Se connecter ensuite au site et à `/admin` pour vérifier.

En cas de problème, la page **Incidents techniques** de l'administration donne l'erreur et sa référence.

---

## 7. À qui s'adresser

Pour une anomalie, noter la page, l'heure et, si elle s'affiche, la référence de l'erreur (elle se retrouve dans **Incidents techniques**), puis la transmettre au prestataire.
