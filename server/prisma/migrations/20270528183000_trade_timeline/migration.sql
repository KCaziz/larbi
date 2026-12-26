-- R61-22 (2026-12-26): status of the activities of the sheet « Chronogrammes » on a trade file.
CREATE TABLE `fin_trade_timeline_steps` (
    `id` VARCHAR(191) NOT NULL,
    `operationId` VARCHAR(191) NOT NULL,
    `activity` VARCHAR(6) NOT NULL,
    `status` VARCHAR(12) NOT NULL,
    `note` VARCHAR(300) NULL,
    `updatedById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_trade_timeline_steps_operationId_activity_key`(`operationId`, `activity`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_trade_timeline_steps` ADD CONSTRAINT `fin_trade_timeline_steps_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_timeline_steps` ADD CONSTRAINT `chk_trade_timeline_status` CHECK (`status` IN ('planned', 'in_progress', 'accepted', 'blocked'));
