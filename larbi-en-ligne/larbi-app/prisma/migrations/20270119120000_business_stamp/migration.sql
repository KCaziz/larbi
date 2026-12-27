-- AlterTable
ALTER TABLE `media` ADD COLUMN `businessStampId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `fin_business_stamps` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `validFrom` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validTo` DATETIME(3) NULL,
    `sha256` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `removedById` VARCHAR(191) NULL,

    INDEX `fin_business_stamps_businessId_validFrom_idx`(`businessId`, `validFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `media_businessStampId_key` ON `media`(`businessStampId`);

-- AddForeignKey
ALTER TABLE `media` ADD CONSTRAINT `media_businessStampId_fkey` FOREIGN KEY (`businessStampId`) REFERENCES `fin_business_stamps`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_stamps` ADD CONSTRAINT `fin_business_stamps_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
