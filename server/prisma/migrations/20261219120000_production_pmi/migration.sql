-- Lot P (2026-12-06, public_cible): the PMI's production — sites, bills of materials, manufacturing orders,
-- consumptions (stock moves of an order) and quality checks.
-- AlterTable
ALTER TABLE `fin_business_stock_moves` ADD COLUMN `workOrderId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `fin_business_production_sites` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `parentId` VARCHAR(191) NULL,
    `kind` VARCHAR(10) NOT NULL,
    `name` VARCHAR(250) NOT NULL,
    `capacityPerHour` INTEGER NULL,
    `calendar` VARCHAR(20) NULL,
    `manager` VARCHAR(160) NULL,
    `costCenter` VARCHAR(60) NULL,
    `archivedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_production_sites_parentId_idx`(`parentId`),
    UNIQUE INDEX `fin_business_production_sites_businessId_parentId_name_key`(`businessId`, `parentId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_boms` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `version` VARCHAR(60) NOT NULL,
    `lossRate` DOUBLE NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `validatedAt` DATETIME(3) NULL,
    `validatedById` VARCHAR(191) NULL,
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_boms_productId_idx`(`productId`),
    UNIQUE INDEX `fin_business_boms_businessId_productId_version_key`(`businessId`, `productId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_bom_lines` (
    `id` VARCHAR(191) NOT NULL,
    `bomId` VARCHAR(191) NOT NULL,
    `componentId` VARCHAR(191) NOT NULL,
    `quantity` DOUBLE NOT NULL,
    `standardCost` DOUBLE NULL,

    INDEX `fin_business_bom_lines_componentId_idx`(`componentId`),
    UNIQUE INDEX `fin_business_bom_lines_bomId_componentId_key`(`bomId`, `componentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_work_orders` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `bomId` VARCHAR(191) NULL,
    `workshopId` VARCHAR(191) NOT NULL,
    `targetQuantity` DOUBLE NOT NULL,
    `startAt` DATETIME(3) NOT NULL,
    `dueAt` DATETIME(3) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'planned',
    `plannedMachineHours` DOUBLE NULL,
    `actualMachineHours` DOUBLE NULL,
    `goodQuantity` DOUBLE NULL,
    `scrapQuantity` DOUBLE NULL,
    `proof` VARCHAR(300) NULL,
    `launchedAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_work_orders_businessId_status_idx`(`businessId`, `status`),
    INDEX `fin_business_work_orders_productId_idx`(`productId`),
    INDEX `fin_business_work_orders_workshopId_idx`(`workshopId`),
    INDEX `fin_business_work_orders_bomId_idx`(`bomId`),
    UNIQUE INDEX `fin_business_work_orders_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_quality_checks` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `workOrderId` VARCHAR(191) NOT NULL,
    `checkedAt` DATETIME(3) NOT NULL,
    `processed` DOUBLE NOT NULL,
    `scrap` DOUBLE NOT NULL,
    `rework` DOUBLE NOT NULL DEFAULT 0,
    `cause` VARCHAR(20) NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_quality_checks_businessId_idx`(`businessId`),
    INDEX `fin_business_quality_checks_workOrderId_idx`(`workOrderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `fin_business_stock_moves_workOrderId_idx` ON `fin_business_stock_moves`(`workOrderId`);

-- AddForeignKey
ALTER TABLE `fin_business_stock_moves` ADD CONSTRAINT `fin_business_stock_moves_workOrderId_fkey` FOREIGN KEY (`workOrderId`) REFERENCES `fin_business_work_orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_production_sites` ADD CONSTRAINT `fin_business_production_sites_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_production_sites` ADD CONSTRAINT `fin_business_production_sites_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `fin_business_production_sites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_boms` ADD CONSTRAINT `fin_business_boms_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_boms` ADD CONSTRAINT `fin_business_boms_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `fin_business_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_bom_lines` ADD CONSTRAINT `fin_business_bom_lines_bomId_fkey` FOREIGN KEY (`bomId`) REFERENCES `fin_business_boms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_bom_lines` ADD CONSTRAINT `fin_business_bom_lines_componentId_fkey` FOREIGN KEY (`componentId`) REFERENCES `fin_business_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_work_orders` ADD CONSTRAINT `fin_business_work_orders_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_work_orders` ADD CONSTRAINT `fin_business_work_orders_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `fin_business_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_work_orders` ADD CONSTRAINT `fin_business_work_orders_bomId_fkey` FOREIGN KEY (`bomId`) REFERENCES `fin_business_boms`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_work_orders` ADD CONSTRAINT `fin_business_work_orders_workshopId_fkey` FOREIGN KEY (`workshopId`) REFERENCES `fin_business_production_sites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_quality_checks` ADD CONSTRAINT `fin_business_quality_checks_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_quality_checks` ADD CONSTRAINT `fin_business_quality_checks_workOrderId_fkey` FOREIGN KEY (`workOrderId`) REFERENCES `fin_business_work_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- ECR-0113 « Retour stock »: what an order gives back to the lot it was drawn from.
ALTER TABLE `fin_business_stock_moves` DROP CONSTRAINT `chk_stock_kind`;
ALTER TABLE `fin_business_stock_moves` ADD CONSTRAINT `chk_stock_kind` CHECK (`kind` IN ('in', 'out', 'loss', 'return'));
ALTER TABLE `fin_business_production_sites` ADD CONSTRAINT `chk_production_site_kind` CHECK (`kind` IN ('site', 'workshop', 'line'));
ALTER TABLE `fin_business_production_sites` ADD CONSTRAINT `chk_production_site_capacity` CHECK (`capacityPerHour` IS NULL OR `capacityPerHour` >= 0);
ALTER TABLE `fin_business_boms` ADD CONSTRAINT `chk_bom_status` CHECK (`status` IN ('draft', 'active', 'archived'));
ALTER TABLE `fin_business_boms` ADD CONSTRAINT `chk_bom_loss` CHECK (`lossRate` IS NULL OR (`lossRate` >= 0 AND `lossRate` <= 100));
ALTER TABLE `fin_business_bom_lines` ADD CONSTRAINT `chk_bom_line_quantity` CHECK (`quantity` > 0);
ALTER TABLE `fin_business_work_orders` ADD CONSTRAINT `chk_work_order_status` CHECK (`status` IN ('planned', 'running', 'done', 'cancelled'));
ALTER TABLE `fin_business_work_orders` ADD CONSTRAINT `chk_work_order_quantity` CHECK (`targetQuantity` > 0);
ALTER TABLE `fin_business_quality_checks` ADD CONSTRAINT `chk_quality_scrap` CHECK (`processed` > 0 AND `scrap` >= 0 AND `rework` >= 0 AND `scrap` + `rework` <= `processed`);
