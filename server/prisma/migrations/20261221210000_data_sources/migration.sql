-- CreateTable
CREATE TABLE `fin_business_data_sources` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(20) NOT NULL,
    `disabledAt` DATETIME(3) NULL,
    `disabledById` VARCHAR(191) NULL,
    `reason` VARCHAR(200) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_data_sources_businessId_key_key`(`businessId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_data_sources` ADD CONSTRAINT `fin_business_data_sources_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- CheckConstraints
ALTER TABLE `fin_business_data_sources` ADD CONSTRAINT `fin_business_data_sources_key_check` CHECK (`key` IN ('import_tiers', 'import_articles', 'import_factures', 'import_ecritures', 'releve_banque'));
