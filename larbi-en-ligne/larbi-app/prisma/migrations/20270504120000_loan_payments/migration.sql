-- MES-0615 (2026-12-23): the instalments actually paid on a loan (date, amount, part of capital, note).
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_business_loan_payments` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `paidAt` DATETIME(3) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `principalPart` DOUBLE NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_loan_payments_loanId_paidAt_idx`(`loanId`, `paidAt`),
    INDEX `fin_business_loan_payments_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_loan_payments` ADD CONSTRAINT `fin_business_loan_payments_loanId_fkey` FOREIGN KEY IF NOT EXISTS (`loanId`) REFERENCES `fin_business_loans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
