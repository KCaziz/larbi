-- AlterTable
ALTER TABLE `fin_business_documents` ADD COLUMN `costCenterId` VARCHAR(191) NULL,
    ADD COLUMN `salesOrderId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `fin_business_items` ADD COLUMN `minStock` DOUBLE NULL;

-- AlterTable
ALTER TABLE `fin_business_stock_moves` ADD COLUMN `deliveryId` VARCHAR(191) NULL,
    ADD COLUMN `depotId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `fin_business_depots` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `code` VARCHAR(20) NULL,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_depots_businessId_name_key`(`businessId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_inventories` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NULL,
    `number` VARCHAR(20) NOT NULL,
    `countedAt` DATETIME(3) NOT NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_inventories_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_inventory_lines` (
    `id` VARCHAR(191) NOT NULL,
    `inventoryId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `theoretical` DOUBLE NOT NULL,
    `counted` DOUBLE NOT NULL,
    `gapValue` DOUBLE NULL,

    INDEX `fin_business_inventory_lines_inventoryId_idx`(`inventoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_sales_orders` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(20) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `orderedAt` DATETIME(3) NOT NULL,
    `wantedAt` DATETIME(3) NULL,
    `carrier` VARCHAR(120) NULL,
    `project` VARCHAR(120) NULL,
    `note` VARCHAR(300) NULL,
    `confirmedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_sales_orders_businessId_status_idx`(`businessId`, `status`),
    UNIQUE INDEX `fin_business_sales_orders_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_sales_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `label` VARCHAR(200) NOT NULL,
    `quantity` DOUBLE NOT NULL,
    `unitPrice` DOUBLE NOT NULL,
    `discountRate` DOUBLE NOT NULL DEFAULT 0,
    `amount` DOUBLE NOT NULL,
    `delivered` DOUBLE NOT NULL DEFAULT 0,
    `invoiced` DOUBLE NOT NULL DEFAULT 0,

    INDEX `fin_business_sales_order_lines_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_sales_deliveries` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(20) NOT NULL,
    `deliveredAt` DATETIME(3) NOT NULL,
    `lines` JSON NOT NULL,
    `carrier` VARCHAR(120) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_sales_deliveries_orderId_idx`(`orderId`),
    UNIQUE INDEX `fin_business_sales_deliveries_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_cost_centers` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `code` VARCHAR(20) NULL,
    `kind` VARCHAR(10) NOT NULL,
    `monthlyBudget` DOUBLE NULL,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_cost_centers_businessId_name_key`(`businessId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_allocation_keys` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `costCenterId` VARCHAR(191) NOT NULL,
    `month` VARCHAR(7) NOT NULL,
    `share` DOUBLE NOT NULL,
    `basis` VARCHAR(120) NULL,
    `validatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_allocation_keys_businessId_month_idx`(`businessId`, `month`),
    UNIQUE INDEX `fin_business_allocation_keys_costCenterId_month_key`(`costCenterId`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `fin_business_documents_salesOrderId_fkey` FOREIGN KEY (`salesOrderId`) REFERENCES `fin_business_sales_orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `fin_business_documents_costCenterId_fkey` FOREIGN KEY (`costCenterId`) REFERENCES `fin_business_cost_centers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_stock_moves` ADD CONSTRAINT `fin_business_stock_moves_depotId_fkey` FOREIGN KEY (`depotId`) REFERENCES `fin_business_depots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_stock_moves` ADD CONSTRAINT `fin_business_stock_moves_deliveryId_fkey` FOREIGN KEY (`deliveryId`) REFERENCES `fin_business_sales_deliveries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_depots` ADD CONSTRAINT `fin_business_depots_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_inventories` ADD CONSTRAINT `fin_business_inventories_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_inventories` ADD CONSTRAINT `fin_business_inventories_depotId_fkey` FOREIGN KEY (`depotId`) REFERENCES `fin_business_depots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_inventory_lines` ADD CONSTRAINT `fin_business_inventory_lines_inventoryId_fkey` FOREIGN KEY (`inventoryId`) REFERENCES `fin_business_inventories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_inventory_lines` ADD CONSTRAINT `fin_business_inventory_lines_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `fin_business_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_sales_orders` ADD CONSTRAINT `fin_business_sales_orders_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_sales_orders` ADD CONSTRAINT `fin_business_sales_orders_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_sales_order_lines` ADD CONSTRAINT `fin_business_sales_order_lines_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `fin_business_sales_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_sales_order_lines` ADD CONSTRAINT `fin_business_sales_order_lines_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `fin_business_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_sales_deliveries` ADD CONSTRAINT `fin_business_sales_deliveries_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_sales_deliveries` ADD CONSTRAINT `fin_business_sales_deliveries_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `fin_business_sales_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_cost_centers` ADD CONSTRAINT `fin_business_cost_centers_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_allocation_keys` ADD CONSTRAINT `fin_business_allocation_keys_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_allocation_keys` ADD CONSTRAINT `fin_business_allocation_keys_costCenterId_fkey` FOREIGN KEY (`costCenterId`) REFERENCES `fin_business_cost_centers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Lot Q, 2nd part: a transfer between depots leaves its lot (kind `transfer`); the closed lists.
ALTER TABLE `fin_business_stock_moves` DROP CONSTRAINT `chk_stock_kind`;
ALTER TABLE `fin_business_stock_moves` ADD CONSTRAINT `chk_stock_kind` CHECK (`kind` IN ('in', 'out', 'loss', 'return', 'transfer'));
ALTER TABLE `fin_business_sales_orders` ADD CONSTRAINT `chk_so_status` CHECK (`status` IN ('draft', 'confirmed', 'partial', 'delivered', 'cancelled'));
ALTER TABLE `fin_business_sales_order_lines` ADD CONSTRAINT `chk_so_line` CHECK (`quantity` > 0 AND `unitPrice` >= 0 AND `discountRate` >= 0 AND `discountRate` <= 100 AND `delivered` >= 0 AND `invoiced` >= 0 AND `invoiced` <= `delivered` AND `delivered` <= `quantity`);
ALTER TABLE `fin_business_cost_centers` ADD CONSTRAINT `chk_cc_kind` CHECK (`kind` IN ('centre', 'projet', 'produit', 'client'));
ALTER TABLE `fin_business_allocation_keys` ADD CONSTRAINT `chk_key_share` CHECK (`share` >= 0 AND `share` <= 100);
ALTER TABLE `fin_business_items` ADD CONSTRAINT `chk_item_min` CHECK (`minStock` IS NULL OR `minStock` >= 0);
