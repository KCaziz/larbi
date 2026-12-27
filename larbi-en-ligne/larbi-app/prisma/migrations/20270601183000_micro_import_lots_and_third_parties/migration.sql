-- R63 (2026-12-27): micro-import, session 2 — isolated quantities at reception, losses with cause and proof,
-- the reason of a credit note, the costs of a lot, the advances of a third party, the due-date reminders.
ALTER TABLE `fin_business_reception_lines` ADD COLUMN IF NOT EXISTS `held` DOUBLE NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS `releasedQty` DOUBLE NOT NULL DEFAULT 0;
ALTER TABLE `fin_business_stock_moves` ADD COLUMN IF NOT EXISTS `lossCause` VARCHAR(20) NULL, ADD COLUMN IF NOT EXISTS `proofRef` VARCHAR(120) NULL, ADD COLUMN IF NOT EXISTS `confirmedById` VARCHAR(191) NULL, ADD COLUMN IF NOT EXISTS `confirmedAt` DATETIME(3) NULL;
ALTER TABLE `fin_business_documents` ADD COLUMN IF NOT EXISTS `creditReason` VARCHAR(10) NULL;

CREATE TABLE IF NOT EXISTS `fin_business_lot_costs` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `lotId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `label` VARCHAR(160) NOT NULL,
    `amount` INTEGER NOT NULL,
    `proofRef` VARCHAR(120) NULL,
    `allocationId` VARCHAR(40) NULL,
    `allocationKey` VARCHAR(20) NULL,
    `weight` DOUBLE NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `fin_business_lot_costs_businessId_idx`(`businessId`),
    INDEX `fin_business_lot_costs_lotId_idx`(`lotId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_business_advances` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `value` DOUBLE NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL,
    `sourceRef` VARCHAR(200) NOT NULL,
    `method` VARCHAR(20) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `fin_business_advances_businessId_contactId_idx`(`businessId`, `contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_business_due_alerts` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `documentId` VARCHAR(191) NOT NULL,
    `milestone` VARCHAR(6) NOT NULL,
    `dueAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `fin_business_due_alerts_documentId_milestone_key`(`documentId`, `milestone`),
    INDEX `fin_business_due_alerts_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
