-- E11 (22/12): the four complementary modules of the pedagogical referential (SAL-01, TAX-01, ETH-01,
-- ESG-01) were stored without their level, so they counted as level 0 in the level-passage computation.
-- Levels as written in the referential's « Cadre pédagogique » table. Idempotent: only an empty level is set.
UPDATE `fin_academy_modules` SET `level` = 'N1-N2' WHERE `code` = 'SAL-01' AND (`level` = '' OR `level` IS NULL);
UPDATE `fin_academy_modules` SET `level` = 'N2-N4' WHERE `code` = 'TAX-01' AND (`level` = '' OR `level` IS NULL);
UPDATE `fin_academy_modules` SET `level` = 'N1-N3' WHERE `code` = 'ETH-01' AND (`level` = '' OR `level` IS NULL);
UPDATE `fin_academy_modules` SET `level` = 'N2-N4' WHERE `code` = 'ESG-01' AND (`level` = '' OR `level` IS NULL);
