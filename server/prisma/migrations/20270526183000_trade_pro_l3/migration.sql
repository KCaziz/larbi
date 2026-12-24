-- plan.txt lot L3 (2026-12-24): the clearance and the incidents of the international-trade file — the internal audit of the
-- closing (APE-F001, the fifth condition), and the incidents INC-F001 to INC-F011 with the overpayment: opened by the
-- event that reveals them (or by hand), regularised with their decision and its proof, then closed; never erased.
ALTER TABLE `fin_business_operations` ADD COLUMN `clearanceAuditById` VARCHAR(191) NULL,
  ADD COLUMN `clearanceAuditAt` DATETIME(3) NULL,
  ADD COLUMN `clearanceAuditNote` VARCHAR(300) NULL;

CREATE TABLE `fin_trade_incidents` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(24) NOT NULL,
  `code` VARCHAR(8) NULL,
  `severity` VARCHAR(6) NOT NULL DEFAULT 'medium',
  `status` VARCHAR(12) NOT NULL DEFAULT 'open',
  `sourceKey` VARCHAR(120) NOT NULL,
  `description` VARCHAR(300) NULL,
  `ownerId` VARCHAR(191) NULL,
  `dueAt` DATE NULL,
  `decision` VARCHAR(300) NULL,
  `decisionRef` VARCHAR(60) NULL,
  `decisionDocId` VARCHAR(191) NULL,
  `regularisedById` VARCHAR(191) NULL,
  `regularisedAt` DATETIME(3) NULL,
  `closedById` VARCHAR(191) NULL,
  `closedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_incidents_operationId_kind_sourceKey_key`(`operationId`, `kind`, `sourceKey`),
  INDEX `fin_trade_incidents_operationId_status_idx`(`operationId`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_incidents` ADD CONSTRAINT `fin_trade_incidents_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_incidents` ADD CONSTRAINT `chk_trade_incident_status` CHECK (`status` IN ('open', 'regularised', 'closed'));
ALTER TABLE `fin_trade_incidents` ADD CONSTRAINT `chk_trade_incident_severity` CHECK (`severity` IN ('low', 'medium', 'high'));
ALTER TABLE `fin_trade_incidents` ADD CONSTRAINT `chk_trade_incident_four_eyes` CHECK (`closedById` IS NULL OR `regularisedById` IS NULL OR `closedById` <> `regularisedById`);
