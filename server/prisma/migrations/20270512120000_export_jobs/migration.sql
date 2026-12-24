-- SRV-0020 / SRV-0155: an export taken in the background, kept encrypted, with its signed link that expires.
CREATE TABLE `fin_export_jobs` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `format` VARCHAR(8) NOT NULL DEFAULT 'csv',
    `params` JSON NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'pending',
    `failure` VARCHAR(60) NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `storageKey` VARCHAR(60) NULL,
    `fileName` VARCHAR(120) NULL,
    `bytes` INTEGER NULL,
    `rowCount` INTEGER NULL,
    `fingerprint` CHAR(64) NULL,
    `readyAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_export_jobs_businessId_createdAt_idx`(`businessId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_export_jobs` ADD CONSTRAINT `fin_export_jobs_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
