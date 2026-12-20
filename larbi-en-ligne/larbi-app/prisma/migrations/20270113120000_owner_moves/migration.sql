-- 2026-12-20 (the client: « faire la distinction entre le compte personnel — transférer de l'argent de ses propres
-- entrées — et la gestion professionnelle de son chiffre d'affaires » ; « le compte professionnel du propriétaire ou du
-- gérant de l'entreprise, pas un compte associé à la gestion budgétaire »): the owner's own money put in or taken out,
-- and the opening cash — never receipts, never turnover — and the organisation's professional account.
CREATE TABLE IF NOT EXISTS `fin_business_owner_moves` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `value` DOUBLE NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `movedAt` DATETIME(3) NOT NULL,
    `method` VARCHAR(20) NULL,
    `note` VARCHAR(300) NULL,
    `byUserId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deletedAt` DATETIME(3) NULL,

    INDEX `fin_business_owner_moves_businessId_movedAt_idx`(`businessId`, `movedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_owner_moves` DROP CONSTRAINT IF EXISTS `fin_business_owner_moves_kind_check`;
ALTER TABLE `fin_business_owner_moves` ADD CONSTRAINT `fin_business_owner_moves_kind_check` CHECK (`kind` IN ('solde_initial', 'apport', 'retrait'));
ALTER TABLE `fin_business_owner_moves` DROP CONSTRAINT IF EXISTS `fin_business_owner_moves_value_check`;
ALTER TABLE `fin_business_owner_moves` ADD CONSTRAINT `fin_business_owner_moves_value_check` CHECK (`value` > 0);
ALTER TABLE `fin_business_owner_moves` DROP FOREIGN KEY IF EXISTS `fin_business_owner_moves_businessId_fkey`;
ALTER TABLE `fin_business_owner_moves` ADD CONSTRAINT `fin_business_owner_moves_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `proAccountBank` VARCHAR(120) NULL;
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `proAccountRef` VARCHAR(40) NULL;
