# Message pour la session 1 : tests de la session 2 à intégrer à ta prochaine session de test

La session 2 a écrit des tests mais ne les a pas lancés : une suite complète tournait sur les bases de test partagées. À intégrer à ta prochaine session de test, avant la mise en ligne. Ne pas lancer la suite complète en même temps qu'une autre session.

## Tests écrits, jamais lancés (série R60)

- tests/functional/finSignatures.test.js : signature électronique d'une archive du centre des exports (R60-25, ECR-0349).
- tests/functional/finLedgerSnapshot.test.js : notification de clôture mensuelle, une seule par version (R60-27, ECR-0348).
- tests/functional/finCockpits.test.js : tendances à six lignes avec créances, dettes et échu (R60-28, ECR-0324).
- tests/functional/finStartupLab.test.js : notification d'un jalon manqué, une fois par décision (R60-28, ECR-0071).
- tests/functional/finBusinessTools.test.js : contrat de recherche (module, période, statut, pages), lots et tâches de projet trouvés (R60-29 à R60-31).

## Lignes de test.txt concernées

- ECR-0324 et ECR-0071 sont cochées [x] avec la mention « test pas encore lancé ».
- ECR-0349, ECR-0358 et ECR-0348 restent [~] tant que ces tests n'ont pas tourné.
- 38 lignes REC de projet sont cochées [x] avec la mention « test pas encore lancé ».

## À faire après le lancement

- Si un test échoue, le dire à la session 2 avec le message d'erreur : la correction est dans son périmètre (services finReports, finSignature, finLedger, finCockpits, finStartupLab, finBusinessTools).
- Si tout passe, retirer la mention « test pas encore lancé » des lignes ci-dessus et cocher [x] ECR-0349 et ECR-0348.

## Index de base de données

Le test de cohérence « les migrations reproduisent le schéma » a échoué plus tôt sur fin_project_allocations_source_idx. Il a ensuite passé, mais à revérifier avant la mise en ligne.
