CREATE TABLE `fin_payroll_corrections` (
    `id` VARCHAR(191) NOT NULL,
    `slipId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `reason` VARCHAR(300) NOT NULL,
    `variables` JSON NOT NULL,
    `figures` JSON NOT NULL,
    `deltas` JSON NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_payroll_corrections_slipId_version_key`(`slipId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_payroll_corrections` ADD CONSTRAINT `fin_payroll_corrections_slipId_fkey` FOREIGN KEY (`slipId`) REFERENCES `fin_payroll_slips`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
