-- IND-0389: the restatements of the operating surplus (EBE), proposed with their reason and approved by another person.
CREATE TABLE `fin_ebe_adjustments` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `label` VARCHAR(160) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `justification` VARCHAR(400) NOT NULL,
    `proofRef` VARCHAR(160) NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'proposed',
    `createdById` VARCHAR(191) NOT NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_ebe_adjustments_businessId_year_idx`(`businessId`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_ebe_adjustments` ADD CONSTRAINT `fin_ebe_adjustments_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
