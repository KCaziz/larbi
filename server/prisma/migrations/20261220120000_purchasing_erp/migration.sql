-- AlterTable
ALTER TABLE `fin_business_contacts` ADD COLUMN `leadTimeDays` INTEGER NULL,
    ADD COLUMN `paymentTerms` VARCHAR(14) NULL,
    ADD COLUMN `riskFlaggedAt` DATETIME(3) NULL,
    ADD COLUMN `riskNote` VARCHAR(300) NULL;

-- AlterTable
ALTER TABLE `fin_business_documents` ADD COLUMN `purchaseOrderId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `fin_business_purchase_orders` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(20) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `orderedAt` DATETIME(3) NOT NULL,
    `expectedAt` DATETIME(3) NULL,
    `paymentTerms` VARCHAR(14) NULL,
    `category` VARCHAR(30) NULL,
    `project` VARCHAR(120) NULL,
    `costCenter` VARCHAR(60) NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(300) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_purchase_orders_businessId_status_idx`(`businessId`, `status`),
    INDEX `fin_business_purchase_orders_contactId_idx`(`contactId`),
    UNIQUE INDEX `fin_business_purchase_orders_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_purchase_order_lines` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `label` VARCHAR(200) NOT NULL,
    `quantity` DOUBLE NOT NULL,
    `unitPrice` DOUBLE NOT NULL,
    `amount` DOUBLE NOT NULL,

    INDEX `fin_business_purchase_order_lines_orderId_idx`(`orderId`),
    INDEX `fin_business_purchase_order_lines_itemId_idx`(`itemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_receptions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(20) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL,
    `proof` VARCHAR(120) NOT NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_receptions_orderId_idx`(`orderId`),
    UNIQUE INDEX `fin_business_receptions_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_reception_lines` (
    `id` VARCHAR(191) NOT NULL,
    `receptionId` VARCHAR(191) NOT NULL,
    `orderLineId` VARCHAR(191) NOT NULL,
    `received` DOUBLE NOT NULL,
    `accepted` DOUBLE NOT NULL,
    `lotRef` VARCHAR(60) NULL,
    `defect` VARCHAR(300) NULL,
    `stockMoveId` VARCHAR(191) NULL,

    UNIQUE INDEX `fin_business_reception_lines_stockMoveId_key`(`stockMoveId`),
    INDEX `fin_business_reception_lines_receptionId_idx`(`receptionId`),
    INDEX `fin_business_reception_lines_orderLineId_idx`(`orderLineId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `fin_business_documents_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `fin_business_purchase_orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_purchase_orders` ADD CONSTRAINT `fin_business_purchase_orders_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_purchase_orders` ADD CONSTRAINT `fin_business_purchase_orders_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_purchase_order_lines` ADD CONSTRAINT `fin_business_purchase_order_lines_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `fin_business_purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_purchase_order_lines` ADD CONSTRAINT `fin_business_purchase_order_lines_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `fin_business_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_receptions` ADD CONSTRAINT `fin_business_receptions_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_receptions` ADD CONSTRAINT `fin_business_receptions_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `fin_business_purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_reception_lines` ADD CONSTRAINT `fin_business_reception_lines_receptionId_fkey` FOREIGN KEY (`receptionId`) REFERENCES `fin_business_receptions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_reception_lines` ADD CONSTRAINT `fin_business_reception_lines_orderLineId_fkey` FOREIGN KEY (`orderLineId`) REFERENCES `fin_business_purchase_order_lines`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_reception_lines` ADD CONSTRAINT `fin_business_reception_lines_stockMoveId_fkey` FOREIGN KEY (`stockMoveId`) REFERENCES `fin_business_stock_moves`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Lot Q: the closed lists and the quantities, held by the database too.
ALTER TABLE `fin_business_purchase_orders` ADD CONSTRAINT `chk_po_status` CHECK (`status` IN ('draft', 'approved', 'partial', 'received', 'cancelled'));
ALTER TABLE `fin_business_purchase_order_lines` ADD CONSTRAINT `chk_po_line` CHECK (`quantity` > 0 AND `unitPrice` >= 0 AND `amount` >= 0);
ALTER TABLE `fin_business_reception_lines` ADD CONSTRAINT `chk_reception_qty` CHECK (`received` >= 0 AND `accepted` >= 0 AND `accepted` <= `received`);
