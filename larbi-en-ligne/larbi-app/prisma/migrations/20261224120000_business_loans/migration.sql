-- ECR-0103 (2026-12-09, R41-04): the financial debts of an organisation and their coverage.
CREATE TABLE `fin_business_loans` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `lender` VARCHAR(160) NOT NULL,
    `label` VARCHAR(160) NOT NULL,
    `principal` DOUBLE NOT NULL,
    `outstanding` DOUBLE NOT NULL,
    `installment` DOUBLE NOT NULL,
    `frequency` VARCHAR(10) NOT NULL,
    `ratePct` DOUBLE NULL,
    `startAt` DATETIME(3) NOT NULL,
    `endAt` DATETIME(3) NOT NULL,
    `guarantee` VARCHAR(300) NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'active',
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_loans_businessId_status_idx`(`businessId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_loans` ADD CONSTRAINT `fin_business_loans_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- What a contract allows: amounts never negative, what remains owed never above what was borrowed, an end after the start.
ALTER TABLE `fin_business_loans` ADD CONSTRAINT `chk_business_loan` CHECK (`kind` IN ('loan', 'leasing', 'overdraft', 'other') AND `frequency` IN ('monthly', 'quarterly', 'yearly') AND `status` IN ('active', 'repaid') AND `principal` > 0 AND `outstanding` >= 0 AND `outstanding` <= `principal` AND `installment` >= 0 AND (`ratePct` IS NULL OR (`ratePct` >= 0 AND `ratePct` <= 100)) AND `endAt` > `startAt`);
