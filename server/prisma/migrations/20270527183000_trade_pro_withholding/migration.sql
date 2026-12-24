-- plan.txt, mise en service (2026-12-24): the withholdings of an import of services (TLS-F003, F005, F007, F009; CAL-024,
-- CAL-025). The tax adviser records a withholding or a justified deduction on a validated tax note; it reduces what is
-- left to pay only once justified by the receipt of its payment, checked by another person. One tax per invoice: no
-- double tax (T-028). A withholding not yet justified keeps the file from closing (T-034).
CREATE TABLE `fin_trade_withholdings` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `documentId` VARCHAR(191) NULL,
  `scope` VARCHAR(191) NOT NULL,
  `tax` VARCHAR(8) NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `baseAmount` DOUBLE NOT NULL,
  `amount` DOUBLE NOT NULL,
  `ratePct` DOUBLE NULL,
  `noteRef` VARCHAR(60) NOT NULL,
  `noteDocId` VARCHAR(191) NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'computed',
  `paidDa` DOUBLE NULL,
  `paidAt` DATE NULL,
  `receiptRef` VARCHAR(60) NULL,
  `receiptDocId` VARCHAR(191) NULL,
  `justifiedById` VARCHAR(191) NULL,
  `justifiedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_withholdings_operationId_scope_tax_key`(`operationId`, `scope`, `tax`),
  INDEX `fin_trade_withholdings_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_withholdings` ADD CONSTRAINT `fin_trade_withholdings_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_withholdings` ADD CONSTRAINT `chk_trade_withholding_status` CHECK (`status` IN ('computed', 'justified'));
ALTER TABLE `fin_trade_withholdings` ADD CONSTRAINT `chk_trade_withholding_tax` CHECK (`tax` IN ('income', 'vat', 'other'));
ALTER TABLE `fin_trade_withholdings` ADD CONSTRAINT `chk_trade_withholding_amount` CHECK (`amount` > 0 AND `amount` <= `baseAmount` AND `amount` = ROUND(`amount`));
ALTER TABLE `fin_trade_withholdings` ADD CONSTRAINT `chk_trade_withholding_four_eyes` CHECK (`justifiedById` IS NULL OR `justifiedById` <> `createdById`);
