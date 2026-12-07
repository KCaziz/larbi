-- CreateTable
CREATE TABLE `fin_business_cash_days` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `day` DATE NOT NULL,
    `openingBalance` INTEGER NOT NULL,
    `countedBalance` INTEGER NULL,
    `gapNote` VARCHAR(300) NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'ouverte',
    `closedAt` DATETIME(3) NULL,
    `closedById` VARCHAR(191) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_cash_days_businessId_day_key`(`businessId`, `day`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_cash_entries` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `dayId` VARCHAR(191) NOT NULL,
    `direction` VARCHAR(6) NOT NULL,
    `amount` INTEGER NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `correctsId` VARCHAR(191) NULL,
    `reason` VARCHAR(300) NULL,
    `authorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_cash_entries_businessId_idx`(`businessId`),
    INDEX `fin_business_cash_entries_dayId_idx`(`dayId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_cash_days` ADD CONSTRAINT `fin_business_cash_days_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_cash_entries` ADD CONSTRAINT `fin_business_cash_entries_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_cash_entries` ADD CONSTRAINT `fin_business_cash_entries_dayId_fkey` FOREIGN KEY (`dayId`) REFERENCES `fin_business_cash_days`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- ECR-0073 (2026-12-07): the lists and bounds of the cash register (CHECK, as the other lots).
ALTER TABLE `fin_business_cash_days` ADD CONSTRAINT `chk_cash_day_status` CHECK (`status` IN ('ouverte', 'cloturee') AND `openingBalance` >= 0 AND (`countedBalance` IS NULL OR `countedBalance` >= 0));
ALTER TABLE `fin_business_cash_entries` ADD CONSTRAINT `chk_cash_entry` CHECK (`direction` IN ('entree', 'sortie') AND `amount` > 0);
