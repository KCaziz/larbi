-- TST-00130: a verified, frozen snapshot of an accounting firm's client portfolio.
CREATE TABLE `fin_firm_portfolio_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `takenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `figures` JSON NOT NULL,
    `fingerprint` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    INDEX `fin_firm_portfolio_snapshots_spaceId_idx`(`spaceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_firm_portfolio_snapshots` ADD CONSTRAINT `fin_firm_portfolio_snapshots_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
