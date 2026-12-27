-- TST-00149: a verified snapshot of the stock per depot.
CREATE TABLE `fin_business_stock_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `takenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `figures` JSON NOT NULL,
    `fingerprint` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    INDEX `fin_business_stock_snapshots_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_stock_snapshots` ADD CONSTRAINT `fin_business_stock_snapshots_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
