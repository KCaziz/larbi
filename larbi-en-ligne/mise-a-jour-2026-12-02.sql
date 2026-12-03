-- FINCLUDIA — mise à jour de la base du 2026-12-02 (7 changements).
-- À importer UNE fois dans phpMyAdmin, onglet « Importer », sur la base de l'application.
-- Chaque instruction peut être rejouée sans erreur : un import refait ne casse rien.
-- Prérequis : la mise à jour du 2026-12-01 (veille réglementaire, 20261214120000_fin_reg_watch) est déjà en place.

-- =====================================================================================
-- 20261215120000_fin_invoice_stock (R26-04 — facture et stock (article sur la ligne))
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R25-04 (2026-12-02): a line of an invoice can name the stock item it sells.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_business_document_lines` ADD COLUMN IF NOT EXISTS `itemId` VARCHAR(191) NULL;
CREATE INDEX IF NOT EXISTS `fin_business_document_lines_itemId_idx` ON `fin_business_document_lines`(`itemId`);
ALTER TABLE `fin_business_document_lines` DROP FOREIGN KEY IF EXISTS `fin_business_document_lines_itemId_fkey`;
ALTER TABLE `fin_business_document_lines` DROP FOREIGN KEY IF EXISTS `fin_business_document_lines_itemId_fkey`;
ALTER TABLE `fin_business_document_lines` ADD CONSTRAINT `fin_business_document_lines_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `fin_business_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '2abb540b07e406d67d3032debda885838b0b4ce36857929a441b678a9c0e27eb', NOW(3), '20261215120000_fin_invoice_stock', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261215120000_fin_invoice_stock');

-- =====================================================================================
-- 20261215130000_data_requests (R26-05 — demandes « Mes données » (loi 18-07))
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R25-06 (2026-12-02): les demandes sur ses données (loi 18-07).
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `data_requests` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `message` TEXT NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'received',
    `answer` TEXT NULL,
    `answeredAt` DATETIME(3) NULL,
    `answeredById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `data_requests_reference_key`(`reference`),
    INDEX `data_requests_userId_idx`(`userId`),
    INDEX `data_requests_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `data_requests` DROP CONSTRAINT IF EXISTS `data_requests_kind_check`;
ALTER TABLE `data_requests` ADD CONSTRAINT `data_requests_kind_check` CHECK (`kind` IN ('acces', 'rectification', 'opposition', 'effacement', 'retrait', 'autre'));
ALTER TABLE `data_requests` DROP CONSTRAINT IF EXISTS `data_requests_status_check`;
ALTER TABLE `data_requests` ADD CONSTRAINT `data_requests_status_check` CHECK (`status` IN ('received', 'in_progress', 'answered', 'rejected'));
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), 'f15000c7890a0a97b8b731d3520aef1de75e7ff903882b079eaa1490381a2697', NOW(3), '20261215130000_data_requests', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261215130000_data_requests');

-- =====================================================================================
-- 20261215140000_fin_proforma_deposit (R26-04 — facture pro forma et facture d’acompte)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R25-04 (2026-12-02): the pro forma invoice, and the invoices of a down payment.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `chk_document_type`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `chk_document_type` CHECK (`docType` IN ('quote', 'proforma', 'invoice', 'credit_note'));
ALTER TABLE `fin_business_documents` ADD COLUMN IF NOT EXISTS `deposit` BOOLEAN NOT NULL DEFAULT false;
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '9a26ad6621e747755436844b780c5b5e08454bfaf8b59bf69932ee059c0e7451', NOW(3), '20261215140000_fin_proforma_deposit', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261215140000_fin_proforma_deposit');

-- =====================================================================================
-- 20261215150000_fin_proforma_states (R26-04 — états de la facture pro forma)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R25-04 (2026-12-02): a pro forma has the states of a quote, and is a sale.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `chk_document_state`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `chk_document_state` CHECK (
    (`docType` IN ('quote', 'proforma') AND `state` IN ('draft', 'sent', 'accepted', 'refused', 'invoiced'))
    OR (`docType` = 'invoice' AND `state` IN ('draft', 'issued'))
    OR (`docType` = 'credit_note' AND `state` = 'issued'));
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `chk_document_quote_sale`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `chk_document_quote_sale` CHECK (`docType` NOT IN ('quote', 'proforma') OR `kind` = 'sale');
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '7806ba542010106af7b18c8550b4810c0d27040c3b249b19a64d422252a46efd', NOW(3), '20261215150000_fin_proforma_states', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261215150000_fin_proforma_states');

-- =====================================================================================
-- 20261215160000_fin_startup_validation (R26-10 — atelier de validation du start-uppeur)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R26 (2026-12-02): l'atelier de validation du start-uppeur — hypothèses et jalons.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_business_hypotheses` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `statement` VARCHAR(500) NOT NULL,
    `test` VARCHAR(500) NULL,
    `criterion` VARCHAR(300) NULL,
    `result` VARCHAR(1000) NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'a_tester',
    `testedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_hypotheses_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_business_hypotheses` DROP CONSTRAINT IF EXISTS `fin_business_hypotheses_status_check`;
ALTER TABLE `fin_business_hypotheses` ADD CONSTRAINT `fin_business_hypotheses_status_check` CHECK (`status` IN ('a_tester', 'en_test', 'validee', 'invalidee'));

CREATE TABLE IF NOT EXISTS `fin_business_milestones` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `dueDate` DATE NULL,
    `doneAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_milestones_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), 'a0c46d31b432bbf7b298d235b8f3a6bc6a14b86280821ca6780cd99a477534d3', NOW(3), '20261215160000_fin_startup_validation', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261215160000_fin_startup_validation');

-- =====================================================================================
-- 20261216120000_startup_creation (R27-02 — startup en création / startup en activité)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R27 (2026-12-02, le client): « une startup en création n'est pas la même
-- chose qu'une startup fonctionnelle ». Two account types: the startup being
-- created (PUB-03) follows the creation steps first, then reaches the
-- management dashboard; the operating startup (PUB-04) reaches it directly.
-- Replayable: every statement can run twice.
INSERT IGNORE INTO `account_types` (`id`, `slug`, `label`, `isActive`, `order`, `space`, `createdAt`, `updatedAt`) VALUES
  ('a0000000-0000-4000-8000-000000000107', 'startup-creation', 'Startup en création', true, 11, 'professionnel', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
UPDATE `account_types` SET `label` = 'Startup en activité', `order` = 12 WHERE `slug` = 'startup' AND `label` = 'Start-up / start-upeur';
UPDATE `account_types` SET `order` = 13 WHERE `slug` = 'micro-entreprise' AND `order` = 12;

-- The creation steps the startup has ticked, and when it declared itself created.
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `creationSteps` JSON NULL;
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `createdAsStartupAt` DATETIME(3) NULL;

-- The startup formations reach the startup being created too.
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY_APPEND(`targetAccountTypes`, '$', 'startup-creation')
WHERE JSON_CONTAINS(`targetAccountTypes`, '"startup"') AND NOT JSON_CONTAINS(`targetAccountTypes`, '"startup-creation"');
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), 'd98d03a05b2b9967de25957890e133b9b2805246b17b5d94b2ea623c693b6375', NOW(3), '20261216120000_startup_creation', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261216120000_startup_creation');

-- =====================================================================================
-- 20261216130000_user_solutions (R27-04 — un accès par solution internationale)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
-- R27 (2026-12-02, le client): « commerce international, diaspora et micro-
-- importation […] sont tout à fait différents » — inside the international
-- space, each solution is its own access (PUB-08 micro-importation, PUB-09
-- import-export, PUB-10 diaspora). NULL = not set: every solution.
-- Replayable: every statement can run twice.
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `solutions` JSON NULL;

-- Existing accounts of the international space keep what they really use:
-- the solution of their account type, and the solution of every
-- international organisation they belong to. An account that uses none of
-- them (a premium account that opened the space without an organisation)
-- keeps NULL, that is every solution, as before.
UPDATE `users` `u`
SET `u`.`solutions` = CONCAT('[', CONCAT_WS(',',
  IF(`u`.`accountType` = 'micro-importateur'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` = 'PUB-08'), '"PUB-08"', NULL),
  IF(`u`.`accountType` = 'import-export'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` = 'PUB-09'), '"PUB-09"', NULL),
  IF(`u`.`accountType` = 'diaspora'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` = 'PUB-10'), '"PUB-10"', NULL)
), ']')
WHERE `u`.`solutions` IS NULL
  AND JSON_CONTAINS(COALESCE(`u`.`spaces`, '[]'), '"international"')
  AND (`u`.`accountType` IN ('micro-importateur', 'import-export', 'diaspora')
       OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                  WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` IN ('PUB-08', 'PUB-09', 'PUB-10')));
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '520a595193b2aa7488165a01fde4addf5e472f56f23cdcf05fde23bb149dd228', NOW(3), '20261216130000_user_solutions', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261216130000_user_solutions');
