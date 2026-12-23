-- MES-0026, 0125, 0177 (R60-52): alerts the person sets on a dashboard indicator.
CREATE TABLE IF NOT EXISTS `fin_business_indicator_alerts` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `indicatorKey` VARCHAR(80) NOT NULL,
    `direction` VARCHAR(6) NOT NULL,
    `threshold` DOUBLE NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `breached` BOOLEAN NOT NULL DEFAULT false,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_indicator_alerts_businessId_active_idx`(`businessId`, `active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_business_indicator_alert_events` (
    `id` VARCHAR(191) NOT NULL,
    `alertId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `value` DOUBLE NOT NULL,
    `threshold` DOUBLE NOT NULL,
    `alertVersion` INTEGER NOT NULL,
    `triggeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `readAt` DATETIME(3) NULL,
    `readById` VARCHAR(191) NULL,

    INDEX `fin_business_indicator_alert_events_alertId_triggeredAt_idx`(`alertId`, `triggeredAt`),
    INDEX `fin_business_indicator_alert_events_businessId_readAt_idx`(`businessId`, `readAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_indicator_alert_events` ADD CONSTRAINT `fin_business_indicator_alert_events_alertId_fkey` FOREIGN KEY IF NOT EXISTS (`alertId`) REFERENCES `fin_business_indicator_alerts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
