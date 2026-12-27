-- plan.txt lot L2 (2026-12-24): the money of the international-trade file — the transfer orders (never a debit), the
-- bank flows confirmed by an advice (debit, credit, fee, return; one bank reference, never twice), their allocations, the
-- bank messages imported (MT and ISO 20022, kept with their hash), the documentary credits and collections with their
-- versions, presentations, reserves and bills, the covers (cash margin, deposit, pledge), and the guarantees with their
-- acts and their calls.
CREATE TABLE `fin_trade_orders` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `accountId` VARCHAR(191) NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `purpose` VARCHAR(200) NOT NULL,
  `fees` VARCHAR(3) NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
  `docId` VARCHAR(191) NULL,
  `signatoryId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `signedById` VARCHAR(191) NULL,
  `signedAt` DATETIME(3) NULL,
  `sentAt` DATETIME(3) NULL,
  `cancelReason` VARCHAR(300) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_orders_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_orders` ADD CONSTRAINT `fin_trade_orders_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_orders` ADD CONSTRAINT `chk_trade_order_status` CHECK (`status` IN ('draft', 'signed', 'sent', 'cancelled'));
ALTER TABLE `fin_trade_orders` ADD CONSTRAINT `chk_trade_order_fees` CHECK (`fees` IN ('OUR', 'SHA', 'BEN'));
ALTER TABLE `fin_trade_orders` ADD CONSTRAINT `chk_trade_order_amount` CHECK (`amount` > 0);
ALTER TABLE `fin_trade_orders` ADD CONSTRAINT `chk_trade_order_four_eyes` CHECK (`signedById` IS NULL OR `signedById` <> `createdById`);

CREATE TABLE `fin_trade_bank_messages` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NULL,
  `format` VARCHAR(10) NOT NULL,
  `sha256` CHAR(64) NOT NULL,
  `content` MEDIUMTEXT NOT NULL,
  `parsed` JSON NOT NULL,
  `linkedType` VARCHAR(12) NULL,
  `linkedId` VARCHAR(191) NULL,
  `importedById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_bank_messages_businessId_sha256_key`(`businessId`, `sha256`),
  INDEX `fin_trade_bank_messages_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_bank_messages` ADD CONSTRAINT `fin_trade_bank_messages_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `fin_trade_flows` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `direction` VARCHAR(6) NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `valueDate` DATE NOT NULL,
  `bankRef` VARCHAR(60) NOT NULL,
  `uetr` VARCHAR(36) NULL,
  `orderId` VARCHAR(191) NULL,
  `originalFlowId` VARCHAR(191) NULL,
  `messageId` VARCHAR(191) NULL,
  `rate` DOUBLE NULL,
  `rateDate` DATE NULL,
  `rateSource` VARCHAR(200) NULL,
  `docId` VARCHAR(191) NOT NULL,
  `note` VARCHAR(300) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_flows_businessId_bankRef_key`(`businessId`, `bankRef`),
  INDEX `fin_trade_flows_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_flows` ADD CONSTRAINT `fin_trade_flows_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_flows` ADD CONSTRAINT `fin_trade_flows_originalFlowId_fkey` FOREIGN KEY (`originalFlowId`) REFERENCES `fin_trade_flows`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `fin_trade_flows` ADD CONSTRAINT `chk_trade_flow_direction` CHECK (`direction` IN ('debit', 'credit', 'fee', 'return'));
ALTER TABLE `fin_trade_flows` ADD CONSTRAINT `chk_trade_flow_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_allocations` (
  `id` VARCHAR(191) NOT NULL,
  `flowId` VARCHAR(191) NOT NULL,
  `documentId` VARCHAR(191) NULL,
  `chargeKind` VARCHAR(12) NULL,
  `amount` DOUBLE NOT NULL,
  `idempotencyKey` VARCHAR(80) NOT NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_allocations_idempotencyKey_key`(`idempotencyKey`),
  INDEX `fin_trade_allocations_flowId_idx`(`flowId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_allocations` ADD CONSTRAINT `fin_trade_allocations_flowId_fkey` FOREIGN KEY (`flowId`) REFERENCES `fin_trade_flows`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_allocations` ADD CONSTRAINT `chk_trade_allocation_target` CHECK ((`documentId` IS NULL) <> (`chargeKind` IS NULL));
ALTER TABLE `fin_trade_allocations` ADD CONSTRAINT `chk_trade_allocation_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_instruments` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `type` VARCHAR(10) NOT NULL,
  `mode` VARCHAR(12) NOT NULL,
  `bank` VARCHAR(120) NOT NULL,
  `externalRef` VARCHAR(60) NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `tolerancePct` DOUBLE NOT NULL DEFAULT 0,
  `partialAllowed` BOOLEAN NOT NULL DEFAULT false,
  `confirmed` BOOLEAN NOT NULL DEFAULT false,
  `confirmationRef` VARCHAR(60) NULL,
  `latestShipment` DATE NULL,
  `expiresAt` DATE NULL,
  `presentationDays` INTEGER NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
  `version` INTEGER NOT NULL DEFAULT 1,
  `proofDocId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_trade_instruments_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_instruments` ADD CONSTRAINT `fin_trade_instruments_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_instruments` ADD CONSTRAINT `chk_trade_instrument_type` CHECK (`type` IN ('lc', 'collection'));
ALTER TABLE `fin_trade_instruments` ADD CONSTRAINT `chk_trade_instrument_status` CHECK (`status` IN ('draft', 'requested', 'issued', 'used', 'settled', 'expired', 'cancelled'));
ALTER TABLE `fin_trade_instruments` ADD CONSTRAINT `chk_trade_instrument_amount` CHECK (`amount` > 0 AND `tolerancePct` >= 0);

CREATE TABLE `fin_trade_instrument_versions` (
  `id` VARCHAR(191) NOT NULL,
  `instrumentId` VARCHAR(191) NOT NULL,
  `version` INTEGER NOT NULL,
  `changes` JSON NOT NULL,
  `externalRef` VARCHAR(60) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'proposed',
  `decidedAt` DATETIME(3) NULL,
  `docId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_trade_instrument_versions_instrumentId_version_key`(`instrumentId`, `version`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_instrument_versions` ADD CONSTRAINT `fin_trade_instrument_versions_instrumentId_fkey` FOREIGN KEY (`instrumentId`) REFERENCES `fin_trade_instruments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_instrument_versions` ADD CONSTRAINT `chk_trade_instrument_version_status` CHECK (`status` IN ('proposed', 'accepted', 'refused'));

CREATE TABLE `fin_trade_presentations` (
  `id` VARCHAR(191) NOT NULL,
  `instrumentId` VARCHAR(191) NOT NULL,
  `instrumentVersion` INTEGER NOT NULL,
  `shippedAt` DATE NULL,
  `presentedAt` DATE NOT NULL,
  `deadlineAt` DATE NULL,
  `late` BOOLEAN NOT NULL DEFAULT false,
  `amount` DOUBLE NOT NULL,
  `documents` JSON NOT NULL,
  `decision` VARCHAR(10) NOT NULL DEFAULT 'pending',
  `decisionRef` VARCHAR(60) NULL,
  `decisionAt` DATETIME(3) NULL,
  `decisionDocId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_presentations_instrumentId_idx`(`instrumentId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_presentations` ADD CONSTRAINT `fin_trade_presentations_instrumentId_fkey` FOREIGN KEY (`instrumentId`) REFERENCES `fin_trade_instruments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_presentations` ADD CONSTRAINT `chk_trade_presentation_decision` CHECK (`decision` IN ('pending', 'compliant', 'discrepant', 'refused'));
ALTER TABLE `fin_trade_presentations` ADD CONSTRAINT `chk_trade_presentation_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_reserves` (
  `id` VARCHAR(191) NOT NULL,
  `presentationId` VARCHAR(191) NOT NULL,
  `label` VARCHAR(300) NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'open',
  `decisionRef` VARCHAR(60) NULL,
  `decisionDocId` VARCHAR(191) NULL,
  `decidedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_reserves_presentationId_idx`(`presentationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_reserves` ADD CONSTRAINT `fin_trade_reserves_presentationId_fkey` FOREIGN KEY (`presentationId`) REFERENCES `fin_trade_presentations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_reserves` ADD CONSTRAINT `chk_trade_reserve_status` CHECK (`status` IN ('open', 'lifted', 'accepted', 'refused'));

CREATE TABLE `fin_trade_bills` (
  `id` VARCHAR(191) NOT NULL,
  `instrumentId` VARCHAR(191) NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `acceptedAt` DATE NOT NULL,
  `dueAt` DATE NOT NULL,
  `acceptanceRef` VARCHAR(60) NOT NULL,
  `avalRef` VARCHAR(60) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'accepted',
  `statusRef` VARCHAR(60) NULL,
  `statusDocId` VARCHAR(191) NULL,
  `docId` VARCHAR(191) NOT NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_bills_instrumentId_idx`(`instrumentId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_bills` ADD CONSTRAINT `fin_trade_bills_instrumentId_fkey` FOREIGN KEY (`instrumentId`) REFERENCES `fin_trade_instruments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_bills` ADD CONSTRAINT `chk_trade_bill_status` CHECK (`status` IN ('accepted', 'paid', 'unpaid', 'protested'));
ALTER TABLE `fin_trade_bills` ADD CONSTRAINT `chk_trade_bill_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_guarantees` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `direction` VARCHAR(8) NOT NULL,
  `type` VARCHAR(12) NOT NULL,
  `beneficiary` VARCHAR(160) NOT NULL,
  `bank` VARCHAR(120) NOT NULL,
  `externalRef` VARCHAR(60) NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `contractPct` DOUBLE NULL,
  `issuedAt` DATE NULL,
  `expiresAt` DATE NULL,
  `claimDeadline` DATE NULL,
  `rules` VARCHAR(8) NOT NULL DEFAULT 'local',
  `counterOfId` VARCHAR(191) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_trade_guarantees_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `fin_trade_guarantees_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `fin_trade_guarantees_counterOfId_fkey` FOREIGN KEY (`counterOfId`) REFERENCES `fin_trade_guarantees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `chk_trade_guarantee_direction` CHECK (`direction` IN ('issued', 'received'));
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `chk_trade_guarantee_type` CHECK (`type` IN ('bid', 'advance', 'performance', 'retention', 'payment', 'customs_tax', 'standby', 'counter'));
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `chk_trade_guarantee_rules` CHECK (`rules` IN ('URDG758', 'ISP98', 'local'));
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `chk_trade_guarantee_status` CHECK (`status` IN ('draft', 'requested', 'issued', 'called', 'released', 'expired', 'cancelled'));
ALTER TABLE `fin_trade_guarantees` ADD CONSTRAINT `chk_trade_guarantee_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_guarantee_acts` (
  `id` VARCHAR(191) NOT NULL,
  `guaranteeId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(8) NOT NULL,
  `amountDelta` DOUBLE NULL,
  `newExpiry` DATE NULL,
  `externalRef` VARCHAR(60) NOT NULL,
  `docId` VARCHAR(191) NOT NULL,
  `at` DATE NOT NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_guarantee_acts_guaranteeId_idx`(`guaranteeId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_guarantee_acts` ADD CONSTRAINT `fin_trade_guarantee_acts_guaranteeId_fkey` FOREIGN KEY (`guaranteeId`) REFERENCES `fin_trade_guarantees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_guarantee_acts` ADD CONSTRAINT `chk_trade_guarantee_act_kind` CHECK (`kind` IN ('issue', 'amend', 'reduce', 'extend', 'release'));

CREATE TABLE `fin_trade_guarantee_calls` (
  `id` VARCHAR(191) NOT NULL,
  `guaranteeId` VARCHAR(191) NOT NULL,
  `receivedAt` DATE NOT NULL,
  `amount` DOUBLE NOT NULL,
  `extendOrPay` BOOLEAN NOT NULL DEFAULT false,
  `docId` VARCHAR(191) NOT NULL,
  `decision` VARCHAR(10) NOT NULL DEFAULT 'pending',
  `decisionRef` VARCHAR(60) NULL,
  `decisionDocId` VARCHAR(191) NULL,
  `decidedAt` DATETIME(3) NULL,
  `flowId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_guarantee_calls_guaranteeId_idx`(`guaranteeId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_guarantee_calls` ADD CONSTRAINT `fin_trade_guarantee_calls_guaranteeId_fkey` FOREIGN KEY (`guaranteeId`) REFERENCES `fin_trade_guarantees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_guarantee_calls` ADD CONSTRAINT `chk_trade_guarantee_call_decision` CHECK (`decision` IN ('pending', 'paid', 'extended', 'rejected'));
ALTER TABLE `fin_trade_guarantee_calls` ADD CONSTRAINT `chk_trade_guarantee_call_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_securities` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `instrumentId` VARCHAR(191) NULL,
  `guaranteeId` VARCHAR(191) NULL,
  `kind` VARCHAR(12) NOT NULL,
  `rate` DOUBLE NULL,
  `baseDa` DOUBLE NULL,
  `amountDa` DOUBLE NOT NULL,
  `externalRef` VARCHAR(60) NOT NULL,
  `docId` VARCHAR(191) NOT NULL,
  `blockedAt` DATE NOT NULL,
  `releasedAt` DATETIME(3) NULL,
  `releaseRef` VARCHAR(60) NULL,
  `releaseDocId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_securities_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_securities` ADD CONSTRAINT `fin_trade_securities_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_securities` ADD CONSTRAINT `chk_trade_security_kind` CHECK (`kind` IN ('cash_margin', 'deposit', 'pledge'));
ALTER TABLE `fin_trade_securities` ADD CONSTRAINT `chk_trade_security_amount` CHECK (`amountDa` > 0);
