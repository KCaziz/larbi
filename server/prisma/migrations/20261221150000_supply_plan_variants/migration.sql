-- AlterTable
ALTER TABLE `fin_business_items` ADD COLUMN `category` VARCHAR(60) NULL,
    ADD COLUMN `dailyDemand` DOUBLE NULL,
    ADD COLUMN `listPrice` INTEGER NULL,
    ADD COLUMN `parentId` VARCHAR(191) NULL,
    ADD COLUMN `safetyStock` DOUBLE NULL,
    ADD COLUMN `standardCost` INTEGER NULL,
    ADD COLUMN `variant` VARCHAR(120) NULL;

-- CreateTable
CREATE TABLE `fin_business_supply_offers` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `unitPrice` INTEGER NOT NULL,
    `transport` INTEGER NOT NULL DEFAULT 0,
    `otherCosts` INTEGER NOT NULL DEFAULT 0,
    `leadDays` INTEGER NOT NULL,
    `minQty` DOUBLE NULL,
    `validUntil` DATE NULL,
    `note` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_supply_offers_businessId_idx`(`businessId`),
    UNIQUE INDEX `fin_business_supply_offers_itemId_contactId_key`(`itemId`, `contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_items` ADD CONSTRAINT `fin_business_items_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `fin_business_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_supply_offers` ADD CONSTRAINT `fin_business_supply_offers_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_supply_offers` ADD CONSTRAINT `fin_business_supply_offers_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `fin_business_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_supply_offers` ADD CONSTRAINT `fin_business_supply_offers_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- ECR-0086 / ECR-0121 / ECR-0257 (2026-12-07): bounds (CHECK, as the other lots).
ALTER TABLE `fin_business_supply_offers` ADD CONSTRAINT `chk_supply_offer` CHECK (`unitPrice` >= 0 AND `transport` >= 0 AND `otherCosts` >= 0 AND `leadDays` BETWEEN 0 AND 730 AND (`minQty` IS NULL OR `minQty` >= 0));
ALTER TABLE `fin_business_items` ADD CONSTRAINT `chk_item_supply` CHECK ((`safetyStock` IS NULL OR `safetyStock` >= 0) AND (`dailyDemand` IS NULL OR `dailyDemand` >= 0) AND (`standardCost` IS NULL OR `standardCost` >= 0) AND (`listPrice` IS NULL OR `listPrice` >= 0));
