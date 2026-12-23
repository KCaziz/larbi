-- MES-0269 (2026-12-23): the movements of the monthly recurring revenue, written when they happen — a contract created
-- (new), its monthly amount raised (expansion) or lowered (contraction), suspended or ended (churn), resumed (reactivation).
-- The month's breakdown is read from them; nothing is rebuilt from a guess. Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_business_mrr_events` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `delta` INTEGER NOT NULL,
    `mrrAfter` INTEGER NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdById` VARCHAR(191) NULL,

    INDEX `fin_business_mrr_events_businessId_occurredAt_idx`(`businessId`, `occurredAt`),
    INDEX `fin_business_mrr_events_contractId_idx`(`contractId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_mrr_events` ADD CONSTRAINT `fin_business_mrr_events_contractId_fkey` FOREIGN KEY IF NOT EXISTS (`contractId`) REFERENCES `fin_business_recurring_contracts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
