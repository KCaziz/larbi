-- IND-0623: a receipt confirmed against a line of the bank statement.
ALTER TABLE `fin_ledger_bank_lines` ADD COLUMN `matchedPaymentId` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `fin_ledger_bank_lines_matchedPaymentId_key` ON `fin_ledger_bank_lines`(`matchedPaymentId`);
ALTER TABLE `fin_ledger_bank_lines` ADD CONSTRAINT `fin_ledger_bank_lines_matchedPaymentId_fkey` FOREIGN KEY (`matchedPaymentId`) REFERENCES `fin_business_payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
