-- MES-0473 (2026-12-23): the journal of the accounting anomalies of an organisation — each anomaly found by the checks is
-- written once (its kind and its entry), closed when the checks no longer find it, reopened if it comes back. The
-- correction rate (CAL-0262) is read from it. Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_ledger_anomaly_log` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `entryId` VARCHAR(191) NULL,
    `number` VARCHAR(40) NULL,
    `firstSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolvedAt` DATETIME(3) NULL,

    UNIQUE INDEX `fin_ledger_anomaly_log_businessId_key_key`(`businessId`, `key`),
    INDEX `fin_ledger_anomaly_log_businessId_resolvedAt_idx`(`businessId`, `resolvedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
