-- AE correctifs T12 (2026-12-20, decision of the user: « la même organisation à qui on fait évoluer son statut »): the
-- status changes of an organisation — from which public, status and regime to which, from which date, why, by whom.
-- The history before the date stays as it was (its months are closed); the open invoices and balances carry on.
CREATE TABLE IF NOT EXISTS `fin_business_status_changes` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `fromPublic` VARCHAR(10) NULL,
    `toPublic` VARCHAR(10) NOT NULL,
    `fromStatus` VARCHAR(30) NULL,
    `toStatus` VARCHAR(30) NOT NULL,
    `fromRegime` VARCHAR(8) NULL,
    `toRegime` VARCHAR(8) NULL,
    `fromLegalForm` VARCHAR(40) NULL,
    `toLegalForm` VARCHAR(40) NULL,
    `effectiveAt` DATETIME(3) NOT NULL,
    `reason` VARCHAR(300) NOT NULL,
    `byUserId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_status_changes_businessId_effectiveAt_idx`(`businessId`, `effectiveAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_status_changes` DROP FOREIGN KEY IF EXISTS `fin_business_status_changes_businessId_fkey`;
ALTER TABLE `fin_business_status_changes` ADD CONSTRAINT `fin_business_status_changes_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
