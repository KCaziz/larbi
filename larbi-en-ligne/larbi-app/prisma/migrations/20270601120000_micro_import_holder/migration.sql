-- MI-02 to MI-12 (le client, 2026-12-26, micro-importation): the holder's file, the authorisations, the trip of a micro-import operation, the BEA account and the yearly CASNOS.
-- AlterTable
ALTER TABLE `fin_business_operations` ADD COLUMN `clearedAt` DATETIME(3) NULL,
    ADD COLUMN `controlRate` DOUBLE NULL,
    ADD COLUMN `controlRateDate` DATETIME(3) NULL,
    ADD COLUMN `controlRateSource` VARCHAR(120) NULL,
    ADD COLUMN `customsGapReason` VARCHAR(300) NULL,
    ADD COLUMN `customsReceiptRef` VARCHAR(60) NULL,
    ADD COLUMN `customsRef` VARCHAR(60) NULL,
    ADD COLUMN `customsValueOfficial` DOUBLE NULL,
    ADD COLUMN `declarationAt` DATETIME(3) NULL,
    ADD COLUMN `declarationRef` VARCHAR(60) NULL,
    ADD COLUMN `dutiesOfficial` DOUBLE NULL,
    ADD COLUMN `ifuOfficial` DOUBLE NULL,
    ADD COLUMN `tripChecks` JSON NULL,
    ADD COLUMN `tripConfirmedAt` DATETIME(3) NULL,
    ADD COLUMN `tripDepartAt` DATETIME(3) NULL,
    ADD COLUMN `tripGoods` JSON NULL,
    ADD COLUMN `tripMonth` CHAR(7) NULL,
    ADD COLUMN `tripRank` INTEGER NULL,
    ADD COLUMN `tripReturnAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `fin_businesses` ADD COLUMN `microImportProfile` JSON NULL;

-- CreateTable
CREATE TABLE `fin_micro_import_authorizations` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `status` VARCHAR(10) NOT NULL,
    `depositedAt` DATETIME(3) NOT NULL,
    `receiptRef` VARCHAR(60) NULL,
    `decidedAt` DATETIME(3) NULL,
    `titleRef` VARCHAR(60) NULL,
    `validFrom` DATETIME(3) NULL,
    `validUntil` DATETIME(3) NULL,
    `proofDocId` VARCHAR(191) NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_micro_import_authorizations_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_micro_import_account_moves` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `account` VARCHAR(6) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `rate` DOUBLE NULL,
    `rateKind` VARCHAR(8) NULL,
    `rateDate` DATETIME(3) NULL,
    `rateSource` VARCHAR(120) NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `operationId` VARCHAR(191) NULL,
    `externalRef` VARCHAR(80) NOT NULL,
    `proofDocId` VARCHAR(191) NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_micro_import_account_moves_operationId_idx`(`operationId`),
    UNIQUE INDEX `fin_micro_import_account_moves_businessId_externalRef_key`(`businessId`, `externalRef`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_micro_import_casnos` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `option` VARCHAR(8) NOT NULL,
    `base` DOUBLE NULL,
    `noticeRef` VARCHAR(60) NULL,
    `noticeDue` DOUBLE NULL,
    `payments` JSON NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_micro_import_casnos_businessId_year_key`(`businessId`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `fin_business_operations_businessId_tripMonth_tripRank_key` ON `fin_business_operations`(`businessId`, `tripMonth`, `tripRank`);

-- AddForeignKey
ALTER TABLE `fin_micro_import_authorizations` ADD CONSTRAINT `fin_micro_import_authorizations_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_micro_import_account_moves` ADD CONSTRAINT `fin_micro_import_account_moves_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_micro_import_account_moves` ADD CONSTRAINT `fin_micro_import_account_moves_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_micro_import_casnos` ADD CONSTRAINT `fin_micro_import_casnos_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

