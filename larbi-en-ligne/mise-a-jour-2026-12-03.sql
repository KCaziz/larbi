-- FINCLUDIA — mise à jour de la base du 2026-12-03 (1 changement).
-- À importer UNE fois dans phpMyAdmin, onglet « Importer », sur la base de l'application.
-- Chaque instruction peut être rejouée sans erreur : un import refait ne casse rien.
-- Prérequis : la mise à jour du 2026-12-02 (mise-a-jour-2026-12-02.sql) est déjà en place.

-- =====================================================================================
-- 20261217120000_income_funds_next_month (R28-01 — un salaire de fin de mois finance le mois suivant)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R28 (2026-12-03, le client): « les ressources en fin de période donnent un
-- doublon » — a salary paid on the 27th is in the balance at the start of the
-- next month AND counted again as expected at the end of that month. A monthly
-- income paid from the 20th on funds the next month: the budget counts it in
-- the month it is meant for. The person can change it on each recurrence.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_recurrences` ADD COLUMN IF NOT EXISTS `fundsNextMonth` BOOLEAN NOT NULL DEFAULT false;
UPDATE `fin_recurrences` SET `fundsNextMonth` = true
WHERE `kind` = 'income' AND `frequency` = 'mensuel' AND DAYOFMONTH(`nextDate`) >= 20 AND `fundsNextMonth` = false
  AND `updatedAt` < '2026-12-17';
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '73e9d56db693d3754f169f6814becdc51dc89c8bf9f4120ebcc4fd307ec1c08b', NOW(3), '20261217120000_income_funds_next_month', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261217120000_income_funds_next_month');
