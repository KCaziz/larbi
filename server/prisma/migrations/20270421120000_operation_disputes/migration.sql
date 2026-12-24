-- TST-00250 (2026-12-24): the dispute dossier of an international operation — subject, claim, evidence pieces, follow-up, outcome.
CREATE TABLE `fin_operation_disputes` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(12) NOT NULL,
  `subject` VARCHAR(200) NOT NULL,
  `openedAt` DATE NOT NULL,
  `amountClaimed` DOUBLE NULL,
  `currency` CHAR(3) NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'open',
  `outcome` VARCHAR(500) NULL,
  `settledAmount` DOUBLE NULL,
  `resolvedAt` DATE NULL,
  `pieceIds` JSON NULL,
  `timeline` JSON NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_operation_disputes_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_operation_disputes` ADD CONSTRAINT `fin_operation_disputes_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_operation_disputes` ADD CONSTRAINT `chk_operation_dispute_status` CHECK (`status` IN ('open', 'negotiation', 'resolved', 'closed'));
ALTER TABLE `fin_operation_disputes` ADD CONSTRAINT `chk_operation_dispute_kind` CHECK (`kind` IN ('quality', 'delay', 'payment', 'customs', 'other'));
