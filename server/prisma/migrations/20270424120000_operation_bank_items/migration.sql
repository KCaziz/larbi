-- TST-00198, TST-00199 (2026-12-24): the bank file of an international operation — its domiciliation and its payment guarantees. Default rules, to confirm.
CREATE TABLE `fin_operation_bank_items` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(20) NOT NULL,
  `bank` VARCHAR(120) NOT NULL,
  `reference` VARCHAR(60) NULL,
  `amount` DOUBLE NULL,
  `currency` CHAR(3) NULL,
  `issuedAt` DATE NULL,
  `expiresAt` DATE NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'requested',
  `note` VARCHAR(300) NULL,
  `pieceIds` JSON NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_operation_bank_items_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_operation_bank_items` ADD CONSTRAINT `fin_operation_bank_items_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_operation_bank_items` ADD CONSTRAINT `chk_operation_bank_kind` CHECK (`kind` IN ('domiciliation', 'documentary_credit', 'documentary_collection', 'bank_guarantee', 'advance_payment'));
ALTER TABLE `fin_operation_bank_items` ADD CONSTRAINT `chk_operation_bank_status` CHECK (`status` IN ('requested', 'issued', 'used', 'released', 'cancelled'));
