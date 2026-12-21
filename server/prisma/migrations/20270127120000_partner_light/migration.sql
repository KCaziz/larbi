-- test.txt F3 (2026-12-22): light functions for the carriers and insurers — no space of their own.
-- F3d: the licence of an imported market rate.
ALTER TABLE `fin_exchange_rates` ADD COLUMN IF NOT EXISTS `licence` VARCHAR(160) NULL;

-- F3b: the insurance policy of an import-export operation.
CREATE TABLE IF NOT EXISTS `fin_operation_insurances` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `insurer` VARCHAR(160) NOT NULL,
  `policyNumber` VARCHAR(80) NOT NULL,
  `coverage` VARCHAR(300) NOT NULL,
  `insuredAmount` DOUBLE NULL,
  `currency` CHAR(3) NULL,
  `startsAt` DATE NULL,
  `expiresAt` DATE NOT NULL,
  `claimStatus` VARCHAR(10) NOT NULL DEFAULT 'none',
  `claimNote` VARCHAR(500) NULL,
  `claimAmount` DOUBLE NULL,
  `vaultDocId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_operation_insurances_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_operation_insurances_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_operation_insurance_claim` CHECK (`claimStatus` IN ('none', 'declared', 'settled', 'rejected'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- F3c: the catalogue of the insurers' covers (kept by the administration) and the requests for a quote.
CREATE TABLE IF NOT EXISTS `fin_insurance_covers` (
  `id` VARCHAR(191) NOT NULL,
  `insurer` VARCHAR(160) NOT NULL,
  `product` VARCHAR(160) NOT NULL,
  `guarantees` JSON NOT NULL,
  `exclusions` JSON NOT NULL,
  `premiumRate` DOUBLE NULL,
  `costNote` VARCHAR(300) NULL,
  `source` VARCHAR(200) NOT NULL,
  `sourceDate` DATE NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_insurance_quotes` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `coverId` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NULL,
  `insuredValue` DOUBLE NULL,
  `currency` CHAR(3) NULL,
  `note` VARCHAR(500) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'requested',
  `requestedById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `handledAt` DATETIME(3) NULL,
  INDEX `fin_insurance_quotes_businessId_idx`(`businessId`),
  INDEX `fin_insurance_quotes_coverId_idx`(`coverId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_insurance_quotes_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fin_insurance_quotes_coverId_fkey` FOREIGN KEY (`coverId`) REFERENCES `fin_insurance_covers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_insurance_quote_status` CHECK (`status` IN ('requested', 'handled'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- F3a: the guests of one operation — a forwarder or a carrier, through a link, no account.
CREATE TABLE IF NOT EXISTS `fin_operation_guests` (
  `id` VARCHAR(191) NOT NULL,
  `operationId` VARCHAR(191) NOT NULL,
  `role` VARCHAR(10) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `organisation` VARCHAR(160) NULL,
  `email` VARCHAR(190) NULL,
  `tokenHash` VARCHAR(64) NOT NULL,
  `consentAt` DATETIME(3) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `revokedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_operation_guests_tokenHash_key`(`tokenHash`),
  INDEX `fin_operation_guests_operationId_idx`(`operationId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_operation_guests_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `fin_business_operations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_operation_guest_role` CHECK (`role` IN ('forwarder', 'carrier'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_operation_guest_events` (
  `id` VARCHAR(191) NOT NULL,
  `guestId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(10) NOT NULL,
  `milestone` VARCHAR(10) NULL,
  `occurredAt` DATE NULL,
  `note` VARCHAR(300) NULL,
  `vaultDocId` VARCHAR(191) NULL,
  `sha256` CHAR(64) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_operation_guest_events_guestId_idx`(`guestId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_operation_guest_events_guestId_fkey` FOREIGN KEY (`guestId`) REFERENCES `fin_operation_guests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_operation_guest_event_kind` CHECK (`kind` IN ('view', 'milestone', 'proof'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
