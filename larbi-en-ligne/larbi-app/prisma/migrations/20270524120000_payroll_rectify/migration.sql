-- SRV-0039: the employee's request to rectify a bulletin.
CREATE TABLE `fin_payroll_rectify_requests` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `slipId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `motive` VARCHAR(500) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'open',
    `answer` VARCHAR(500) NULL,
    `correctionVer` INTEGER NULL,
    `answeredById` VARCHAR(191) NULL,
    `answeredAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_payroll_rectify_requests_businessId_status_idx`(`businessId`, `status`),
    INDEX `fin_payroll_rectify_requests_slipId_idx`(`slipId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_payroll_rectify_requests` ADD CONSTRAINT `fin_payroll_rectify_requests_slipId_fkey` FOREIGN KEY (`slipId`) REFERENCES `fin_payroll_slips`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
