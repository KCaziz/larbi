-- plan.txt lot L0 (2026-12-24): the international-trade file of FINCLUDIA PRO (cahier « Paiements, Garanties et Commerce
-- International »): the qualification of the operation, its nine state axes and their journal, the people of the file and
-- their function, the checklist taken from the cahier, and the dated clocks.
ALTER TABLE `fin_business_operations` ADD COLUMN `nature` VARCHAR(8) NULL,
  ADD COLUMN `circuit` VARCHAR(3) NULL,
  ADD COLUMN `specialRegime` VARCHAR(12) NULL,
  ADD COLUMN `resale` BOOLEAN NULL,
  ADD COLUMN `bankName` VARCHAR(120) NULL,
  ADD COLUMN `bankBranch` VARCHAR(120) NULL,
  ADD COLUMN `qualifiedAt` DATETIME(3) NULL;
ALTER TABLE `fin_business_operations` ADD CONSTRAINT `chk_operation_nature` CHECK (`nature` IS NULL OR `nature` IN ('goods', 'services'));
ALTER TABLE `fin_business_operations` ADD CONSTRAINT `chk_operation_circuit` CHECK (`circuit` IS NULL OR `circuit` IN ('TLI', 'TLS', 'RBE', 'RSE', 'CDI', 'CDE', 'RDI', 'RDE'));
ALTER TABLE `fin_business_operations` ADD CONSTRAINT `chk_operation_special_regime` CHECK (`specialRegime` IS NULL OR `specialRegime` IN ('none', 'hydrocarbons', 'capital'));

CREATE TABLE `fin_trade_axis_states` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `axis` VARCHAR(14) NOT NULL,
  `state` VARCHAR(16) NOT NULL,
  `since` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `version` INTEGER NOT NULL DEFAULT 1,
  UNIQUE INDEX `fin_trade_axis_states_operationId_axis_key`(`operationId`, `axis`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_axis_states` ADD CONSTRAINT `fin_trade_axis_states_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `fin_trade_transitions` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `axis` VARCHAR(14) NOT NULL,
  `fromState` VARCHAR(16) NOT NULL,
  `toState` VARCHAR(16) NOT NULL,
  `actorId` VARCHAR(191) NOT NULL,
  `reason` VARCHAR(500) NULL,
  `externalRef` VARCHAR(80) NULL,
  `proofDocId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_transitions_operationId_createdAt_idx`(`operationId`, `createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_transitions` ADD CONSTRAINT `fin_trade_transitions_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `fin_trade_members` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `function` VARCHAR(12) NOT NULL,
  `addedById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_members_operationId_userId_function_key`(`operationId`, `userId`, `function`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_members` ADD CONSTRAINT `fin_trade_members_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_members` ADD CONSTRAINT `chk_trade_member_function` CHECK (`function` IN ('preparer', 'controller', 'tax', 'compliance', 'finance', 'auditor'));

CREATE TABLE `fin_trade_checklist_items` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `code` VARCHAR(10) NOT NULL,
  `part` VARCHAR(3) NOT NULL,
  `milestone` VARCHAR(12) NOT NULL,
  `conditional` BOOLEAN NOT NULL DEFAULT false,
  `status` VARCHAR(10) NOT NULL DEFAULT 'todo',
  `naReason` VARCHAR(300) NULL,
  `plannedAt` DATE NULL,
  `doneAt` DATETIME(3) NULL,
  `preparedById` VARCHAR(191) NULL,
  `verifiedById` VARCHAR(191) NULL,
  `verifiedAt` DATETIME(3) NULL,
  `proofDocId` VARCHAR(191) NULL,
  `proofRef` VARCHAR(80) NULL,
  `note` VARCHAR(300) NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_trade_checklist_items_operationId_code_key`(`operationId`, `code`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_checklist_items` ADD CONSTRAINT `fin_trade_checklist_items_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_checklist_items` ADD CONSTRAINT `chk_trade_checklist_status` CHECK (`status` IN ('todo', 'done', 'verified', 'na'));
ALTER TABLE `fin_trade_checklist_items` ADD CONSTRAINT `chk_trade_checklist_na` CHECK (`status` <> 'na' OR (`conditional` = true AND `naReason` IS NOT NULL));
ALTER TABLE `fin_trade_checklist_items` ADD CONSTRAINT `chk_trade_checklist_four_eyes` CHECK (`verifiedById` IS NULL OR `preparedById` IS NULL OR `verifiedById` <> `preparedById`);

CREATE TABLE `fin_trade_clocks` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(20) NOT NULL,
  `dueAt` DATE NOT NULL,
  `sourceRef` VARCHAR(120) NULL,
  `ruleKey` VARCHAR(20) NULL,
  `alertsSent` JSON NULL,
  `closedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_trade_clocks_operationId_idx`(`operationId`),
  INDEX `fin_trade_clocks_dueAt_idx`(`dueAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_clocks` ADD CONSTRAINT `fin_trade_clocks_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_clocks` ADD CONSTRAINT `chk_trade_clock_kind` CHECK (`kind` IN ('presentation', 'expiry', 'shipment', 'repatriation', 'bill_due', 'guarantee_expiry', 'claim', 'clearance', 'tax', 'contract'));
