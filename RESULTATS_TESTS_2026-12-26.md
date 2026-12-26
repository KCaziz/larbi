# Résultats des tests du 26/12/2026 — où on en est

Rien n'est commité, le zip n'est pas refait, rien n'est corrigé.

## 1. Suite principale : terminée

Commande : unitaires, fonctionnels, sécurité et cohérence, avec 12 processus (401 fichiers). Durée : 57 minutes (11 h 00 à 11 h 57).

| | Nombre |
|---|---|
| Tests | 3 682 |
| Passés | 3 680 |
| Échec | 1, sans lien avec le site |
| Ignoré | 1 (marqué comme tel dans son fichier) |
| Annulés | 0 |

Le seul échec est `tests/security/csp.test.js`. Son test passe, mais Node plante sous Windows en fermant le processus quand on lance avec `--test-force-exit` :
« Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), file src\win\async.c, line 76 ».
- Relancé seul trois fois avec cette option : il plante trois fois.
- Relancé sans elle : il passe (1 sur 1).
- La commande officielle `npm test` n'utilise pas cette option, donc rien à corriger.

Le contrôle des rôles et des fenêtres (`tests/security/rolesAndWindows.test.js`) est très long (environ 35 minutes, de 11 h 22 à 11 h 57) mais il passe.

## 2. Parcours complets (tests/e2e, 91 fichiers, un par un) : pas terminés

Lancés vers 12 h 00 avec `--test-concurrency=1`. Ces fichiers pilotent Chrome : ce sont aussi les tests dans le navigateur.

Sortie complète :
`C:\Users\sellal.aziz\AppData\Local\Temp\claude\f074ed1b8733b7fc\99896854-d82e-4d22-8f26-bed3861755e0\scratchpad\e2e_26.txt`

À 13 h 21 : 78 groupes terminés, 544 tests passés, 2 échecs. Un fichier était bloqué, et il restait 12 fichiers après lui.

L'exécution tournait encore quand cette note a été écrite (processus node 14420 pour le lanceur, et 34932 pour le fichier en cours). Elle occupe les bases de test. Dans la nouvelle session, avant de lancer des tests, il faut au choix :
- attendre la ligne `FIN` à la fin du fichier de sortie ;
- ou arrêter ces deux processus.

## 3. Les trois échecs à corriger

### Échec 1 — la courbe des intérêts composés
- **Fichier :** `tests/e2e/fin-charts2-journey.test.js`, test « the compound-interest curve ».
- **Ce que fait le test :** il ouvre `/outils/simulateurs/interet-compose`, clique sur « Charger un exemple », puis sur « Calculer ». Il attend ensuite au moins deux `.simulator-serie .chart-line` en 15 secondes, et elles n'apparaissent pas.
- **Ce qui passe :** les deux clics (leurs vérifications passent) et tous les autres graphiques du même fichier.
- **Déjà vérifié :** le simulateur, dans `server/src/constants/simulators.js` et `server/src/services/finance/simulators.js`, et l'écran, dans `client/src/components/outils/SimulatorRunner.jsx` (lignes 447 à 500, bloc `answer.serie[0].valeur !== undefined`). Aucun n'a changé récemment.
- **À faire :** rejouer la page dans le navigateur. Il faut regarder si la réponse du calcul contient bien `serie` avec `valeur.resultat` et `verse`, et si `LineChart` dessine ses courbes (`client/src/components/fincludia/charts/LineChart.jsx`, ligne 196 : une courbe n'est dessinée que si elle a plus d'un point).

### Échec 2 — test B6 du dossier de projet
- **Fichier :** `tests/e2e/project-dossier-journey.test.js`, test « B6: the previous SWOT is readable; an activity waiting for a late one is pushed back, its reference kept ». Il a échoué au bout de 13 secondes.
- **Ce que fait le test :**
  - il crée l'organisation « Atelier Nour » (PUB-02) et un projet ;
  - il enregistre deux fois le dossier, avec un SWOT changé entre les deux ;
  - il ouvre `/pro/projets` et attend `#dossier-tab-swot`, puis `#swot-versions` avec une version précédente ;
  - dans le chronogramme, il attend que A2 soit décalé (« S5–S6 » au lieu de « S3–S4 ») et que la boucle A1 → A2 soit interdite.
- **Piste, non vérifiée :** l'accueil des projets a été refait en cartes avec filtres le 23/12. La page n'ouvre peut-être plus directement le dossier, ou un identifiant a changé. Le message d'erreur exact sera dans le résumé « failing tests » à la fin du fichier de sortie.
- Tous les autres tests du même fichier passent.

### Échec 3 (probable) — l'espace cabinet bloqué
- **Fichier :** `tests/e2e/s2-space-isolation-journey.test.js`, test « firm space ». Il parcourt `/cabinet` page par page avec le gérant d'un cabinet.
- **Ce qui s'est passé :** les espaces budget, pro, international et projets sont passés. Le cabinet n'affiche plus rien depuis 13 h 05 : le processus du test ne travaille plus, mais Chrome tourne encore. Une page du cabinet semble tourner en boucle ou ne jamais finir de charger.
- **Limite du test :** 20 minutes. Il sera donc arrêté et compté en échec vers 13 h 25.
- **À faire :** trouver la page du cabinet en cause. Le fichier `tests/e2e/screenshots/space-isolation.json`, écrit à la fin du test, donne le nombre de pages vues. Ensuite, ouvrir les pages de `/cabinet` une à une et regarder si l'une d'elles se recharge sans fin.
- **Attention :** le dernier test du fichier, « no link leads from one space to another », peut aussi échouer s'il trouve un lien qui mène d'un espace à un autre.

## 4. Pour reprendre dans une autre session

1. Attendre `FIN` dans `e2e_26.txt`, ou arrêter les processus 14420 et 34932.
2. Lire le résumé « failing tests » à la fin de `e2e_26.txt` : il donne le message exact de chaque échec et la liste complète des échecs.
3. Relancer chaque fichier en échec seul, depuis `server/` :
   `node --env-file=.env --test --test-force-exit tests/e2e/<fichier>`
   Les captures d'écran vont dans `server/tests/e2e/screenshots/`.
4. Corriger le site si c'est un défaut, ou le test s'il est resté en arrière de l'écran. Relancer ensuite le fichier touché, ainsi que `tests/consistency/*.test.js`.
5. Ensuite, sur demande seulement :
   - ajouter `SECRETS_KEY` dans le `.env` du serveur en ligne ;
   - refaire le zip ;
   - importer `larbi-en-ligne/mise-a-jour-base.sql` ;
   - vérifier le site en ligne.

Rappels : ne jamais lire le `.env`, ne pas arrêter le serveur du port 4000, et ne pas lancer de tests en même temps que l'autre session.

## 5. Reprise du 26/12 au soir (machine principale, session 1)

- Les trois échecs du § 3, relancés seuls : `fin-charts2-journey` 12/12, `project-dossier-journey` 9/9, `s2-space-isolation-journey` 6/6 (deux fois ; « firm space » en 14 s). Rien à corriger dans le code : c'était la charge et la mémoire de la machine.
- Fichiers du § 2 jamais lancés : `trade-pro-journey` 2/2, `site-sweep` 7/7. Les 10 autres, lancés un par un : `s2-sweep-a` 4/4, `s2-sweep-b` 4/4, `s2-sweep-c` 3/3, `s2-sweep-d` 3/3, `trade-partners` 1/1, `small-entity` 4/4, `simulators` 11/11, `ux-r40` 8/8, `workshop` 6/6, `seo-languages` 6/7 puis 7/7 seul. Ce dernier choisissait la langue avant que la page redirigée affiche le menu : le test attend désormais le menu.
- Également relancés seuls : `admin-audit-journey` 20/20. `firm-dossier-journey` est instable : un échec sous charge (C16), un échec seul (étape 2), puis 4/4 sans aucun changement.
- `csp.test.js` : inchangé (plantage de Node sous Windows avec `--test-force-exit`, rien à corriger).
