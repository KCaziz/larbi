-- FINCLUDIA — mise à jour de la base du 2026-12-05 (3 changements).
-- À importer UNE fois dans phpMyAdmin, onglet « Importer », sur la base de l'application.
-- Chaque instruction peut être rejouée sans erreur : un import refait ne casse rien.
-- Prérequis : la mise à jour du 2026-12-03 (mise-a-jour-2026-12-03.sql) est déjà en place.

-- =====================================================================================
-- 20261218120000_business_document_file (R32 — la pièce jointe d'une facture enregistrée)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
ALTER TABLE `media` ADD COLUMN IF NOT EXISTS `businessDocumentId` VARCHAR(191) NULL;
CREATE UNIQUE INDEX IF NOT EXISTS `media_businessDocumentId_key` ON `media`(`businessDocumentId`);
ALTER TABLE `media` DROP FOREIGN KEY IF EXISTS `media_businessDocumentId_fkey`;
ALTER TABLE `media` ADD CONSTRAINT `media_businessDocumentId_fkey` FOREIGN KEY (`businessDocumentId`) REFERENCES `fin_business_documents`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '313e886b3c3c260ec31ab5c62ef7ff10d7aa7722ef6892f2188524b9b9d27917', NOW(3), '20261218120000_business_document_file', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261218120000_business_document_file');

-- =====================================================================================
-- 20261218130000_business_linked_account (R32 — le compte professionnel relié)
-- =====================================================================================
SET @OLD_FK = @@FOREIGN_KEY_CHECKS; SET FOREIGN_KEY_CHECKS = 0;
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `linkedAccountId` VARCHAR(191) NULL;
CREATE INDEX IF NOT EXISTS `fin_businesses_linkedAccountId_idx` ON `fin_businesses`(`linkedAccountId`);
ALTER TABLE `fin_businesses` DROP FOREIGN KEY IF EXISTS `fin_businesses_linkedAccountId_fkey`;
ALTER TABLE `fin_businesses` ADD CONSTRAINT `fin_businesses_linkedAccountId_fkey` FOREIGN KEY (`linkedAccountId`) REFERENCES `fin_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
SET FOREIGN_KEY_CHECKS = @OLD_FK;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '5fdf7fbafab9a49ad8d35c2679aef37686cd99a0cf4ca02a571dbdbb03b11106', NOW(3), '20261218130000_business_linked_account', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261218130000_business_linked_account');

-- =====================================================================================
-- 20261218140000_user_reserve_method (R32 — la méthode choisie pour la réserve de sécurité)
-- =====================================================================================
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `finReserveMethod` VARCHAR(10) NULL;
INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) SELECT UUID(), '265b9a1f040e7a377ba0e218b40cb3ce8745d3068cb8e57a82be9278586a9014', NOW(3), '20261218140000_user_reserve_method', NULL, NULL, NOW(3), 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `_prisma_migrations` WHERE `migration_name` = '20261218140000_user_reserve_method');
