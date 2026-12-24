-- plan.txt lot L1 (2026-12-24): the common base of the international-trade file — the bank details of a counterparty and
-- their independent check (SOC-F003), the signatories and their powers (SOC-F001), the versioned contract (SOC-F005), the
-- compliance screenings (SOC-F007), the domiciliation number received (SOC-F009), the domiciliation tax (TDB-F001 to F006)
-- and the dated checks of the financial standing (RIS-F001 to F006).
ALTER TABLE `fin_business_operations` ADD COLUMN `signatoryId` VARCHAR(191) NULL,
  ADD COLUMN `domiciliationRef` VARCHAR(60) NULL,
  ADD COLUMN `domiciliatedAt` DATETIME(3) NULL;

CREATE TABLE `fin_contact_bank_accounts` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `contactId` VARCHAR(191) NOT NULL,
  `accountNumber` VARCHAR(40) NOT NULL,
  `swift` VARCHAR(11) NULL,
  `bankName` VARCHAR(120) NOT NULL,
  `country` CHAR(2) NULL,
  `currency` CHAR(3) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'pending',
  `method` VARCHAR(10) NULL,
  `proofDocId` VARCHAR(191) NULL,
  `verifiedById` VARCHAR(191) NULL,
  `verifiedAt` DATETIME(3) NULL,
  `replacedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_contact_bank_accounts_contactId_status_idx`(`contactId`, `status`),
  INDEX `fin_contact_bank_accounts_businessId_idx`(`businessId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_contact_bank_accounts` ADD CONSTRAINT `fin_contact_bank_accounts_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_contact_bank_accounts` ADD CONSTRAINT `chk_contact_bank_status` CHECK (`status` IN ('pending', 'verified', 'replaced'));
ALTER TABLE `fin_contact_bank_accounts` ADD CONSTRAINT `chk_contact_bank_four_eyes` CHECK (`verifiedById` IS NULL OR `verifiedById` <> `createdById`);

CREATE TABLE `fin_trade_signatories` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `position` VARCHAR(120) NULL,
  `powerDocId` VARCHAR(191) NULL,
  `validTo` DATE NULL,
  `revokedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_signatories_businessId_idx`(`businessId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_signatories` ADD CONSTRAINT `fin_trade_signatories_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `fin_trade_contracts` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `version` INTEGER NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
  `reference` VARCHAR(80) NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `incoterm` VARCHAR(3) NULL,
  `incotermVersion` VARCHAR(4) NULL,
  `namedPlace` VARCHAR(120) NULL,
  `paymentTerms` VARCHAR(200) NULL,
  `tolerancePct` DOUBLE NULL,
  `lines` JSON NULL,
  `docId` VARCHAR(191) NULL,
  `note` VARCHAR(300) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `validatedById` VARCHAR(191) NULL,
  `validatedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_trade_contracts_operationId_version_key`(`operationId`, `version`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_contracts` ADD CONSTRAINT `fin_trade_contracts_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_contracts` ADD CONSTRAINT `chk_trade_contract_status` CHECK (`status` IN ('draft', 'validated', 'superseded'));
ALTER TABLE `fin_trade_contracts` ADD CONSTRAINT `chk_trade_contract_amount` CHECK (`amount` > 0);

CREATE TABLE `fin_trade_screenings` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `party` VARCHAR(12) NOT NULL,
  `subject` VARCHAR(160) NOT NULL,
  `listVersion` VARCHAR(60) NOT NULL,
  `result` VARCHAR(8) NOT NULL,
  `basis` VARCHAR(300) NULL,
  `decision` VARCHAR(8) NULL,
  `reason` VARCHAR(500) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `deciderId` VARCHAR(191) NULL,
  `decidedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_screenings_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_screenings` ADD CONSTRAINT `fin_trade_screenings_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_screenings` ADD CONSTRAINT `chk_trade_screening_party` CHECK (`party` IN ('counterparty', 'bank', 'country', 'goods'));
ALTER TABLE `fin_trade_screenings` ADD CONSTRAINT `chk_trade_screening_result` CHECK (`result` IN ('clear', 'hit', 'review'));
ALTER TABLE `fin_trade_screenings` ADD CONSTRAINT `chk_trade_screening_decision` CHECK (`decision` IS NULL OR (`decision` IN ('cleared', 'blocked') AND `reason` IS NOT NULL));

CREATE TABLE `fin_trade_taxes` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `category` VARCHAR(12) NOT NULL,
  `contractVersion` INTEGER NOT NULL,
  `baseCurrency` CHAR(3) NOT NULL,
  `baseAmount` DOUBLE NOT NULL,
  `fiscalRate` DOUBLE NOT NULL,
  `fiscalRateDate` DATE NOT NULL,
  `fiscalRateSource` VARCHAR(200) NOT NULL,
  `baseDa` DOUBLE NOT NULL,
  `ruleKey` VARCHAR(20) NULL,
  `ratePct` DOUBLE NOT NULL,
  `floorDa` DOUBLE NULL,
  `simulation` BOOLEAN NOT NULL DEFAULT true,
  `computedDa` DOUBLE NOT NULL,
  `exemptionReason` VARCHAR(300) NULL,
  `exemptionDocId` VARCHAR(191) NULL,
  `c25Ref` VARCHAR(60) NULL,
  `declaredAt` DATETIME(3) NULL,
  `paidDa` DOUBLE NULL,
  `receiptRef` VARCHAR(60) NULL,
  `receiptDocId` VARCHAR(191) NULL,
  `paidAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_trade_taxes_operationId_key`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_taxes` ADD CONSTRAINT `fin_trade_taxes_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_taxes` ADD CONSTRAINT `chk_trade_tax_category` CHECK (`category` IN ('resale', 'ckd', 'services', 'royalty', 'exempt'));

CREATE TABLE `fin_trade_capacity_checks` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `checkedAt` DATE NOT NULL,
  `netAssets` DOUBLE NOT NULL,
  `capital` DOUBLE NOT NULL,
  `ownFunds` DOUBLE NOT NULL,
  `outstanding` JSON NOT NULL,
  `requestDa` DOUBLE NOT NULL,
  `newCompany` BOOLEAN NOT NULL DEFAULT false,
  `result` VARCHAR(8) NOT NULL,
  `findings` JSON NOT NULL,
  `bankDecisionRef` VARCHAR(80) NULL,
  `proofDocId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_trade_capacity_checks_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_trade_capacity_checks` ADD CONSTRAINT `fin_trade_capacity_checks_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_trade_capacity_checks` ADD CONSTRAINT `chk_trade_capacity_result` CHECK (`result` IN ('within', 'review'));
