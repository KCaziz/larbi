-- R24 (2026-11-30, test.txt): the tax side of the accounting — the regime
-- declared by the organisation (IFU, BNC for the liberal professions, real
-- regime), the declarations of its calendar marked as filed, and the annual
-- return built from the books. Replayable: every statement can run twice.

ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `taxRegime` VARCHAR(8) NULL;
ALTER TABLE `fin_businesses` DROP CONSTRAINT IF EXISTS `fin_businesses_tax_regime_check`;
ALTER TABLE `fin_businesses` ADD CONSTRAINT `fin_businesses_tax_regime_check` CHECK (`taxRegime` IS NULL OR `taxRegime` IN ('ifu', 'bnc', 'reel'));

CREATE TABLE IF NOT EXISTS `fin_tax_filings` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `obligation` VARCHAR(20) NOT NULL,
    `period` VARCHAR(10) NOT NULL,
    `filedAt` DATETIME(3) NOT NULL,
    `reference` VARCHAR(80) NULL,
    `note` VARCHAR(500) NULL,
    `byUserId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_tax_filings_businessId_obligation_period_key`(`businessId`, `obligation`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_tax_filings` DROP FOREIGN KEY IF EXISTS `fin_tax_filings_businessId_fkey`;
ALTER TABLE `fin_tax_filings` ADD CONSTRAINT `fin_tax_filings_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
