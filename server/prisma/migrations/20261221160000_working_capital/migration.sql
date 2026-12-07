-- CreateTable
CREATE TABLE `fin_business_wc_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `takenAt` DATETIME(3) NOT NULL,
    `stock` DOUBLE NULL,
    `stockDeclared` BOOLEAN NOT NULL DEFAULT false,
    `rawMaterials` DOUBLE NULL,
    `workInProgress` DOUBLE NULL,
    `finishedGoods` DOUBLE NULL,
    `receivables` DOUBLE NULL,
    `payables` DOUBLE NULL,
    `otherAssets` DOUBLE NOT NULL DEFAULT 0,
    `otherLiabilities` DOUBLE NOT NULL DEFAULT 0,
    `total` DOUBLE NULL,
    `cash` DOUBLE NULL,
    `sales30` DOUBLE NOT NULL DEFAULT 0,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_wc_snapshots_businessId_takenAt_idx`(`businessId`, `takenAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_wc_snapshots` ADD CONSTRAINT `fin_business_wc_snapshots_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- CHECK: what is measured is never negative; the other items are added amounts.
ALTER TABLE `fin_business_wc_snapshots` ADD CONSTRAINT `fin_business_wc_snapshots_amounts_check` CHECK (`otherAssets` >= 0 AND `otherLiabilities` >= 0 AND `sales30` >= 0 AND (`stock` IS NULL OR `stock` >= 0) AND (`receivables` IS NULL OR `receivables` >= 0) AND (`payables` IS NULL OR `payables` >= 0));
