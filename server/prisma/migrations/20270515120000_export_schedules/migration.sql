CREATE TABLE `fin_export_schedules` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `format` VARCHAR(8) NOT NULL DEFAULT 'csv',
    `params` JSON NOT NULL,
    `frequency` VARCHAR(14) NOT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `nextRunAt` DATETIME(3) NOT NULL,
    `lastRunAt` DATETIME(3) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `stopReason` VARCHAR(20) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_export_schedules_businessId_active_nextRunAt_idx`(`businessId`, `active`, `nextRunAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_export_schedules` ADD CONSTRAINT `fin_export_schedules_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
