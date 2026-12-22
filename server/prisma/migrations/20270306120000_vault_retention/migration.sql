-- R60-10 (SRV-0012, 0039): retention per type of vault document, and the legal hold.
ALTER TABLE `fin_business_vault_docs` ADD COLUMN IF NOT EXISTS `legalHold` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `fin_business_vault_docs` ADD COLUMN IF NOT EXISTS `holdReason` VARCHAR(300) NULL;
ALTER TABLE `fin_business_vault_docs` ADD COLUMN IF NOT EXISTS `holdAt` DATETIME(3) NULL;

CREATE TABLE IF NOT EXISTS `fin_business_retention_rules` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `docType` VARCHAR(14) NOT NULL,
  `years` INTEGER NOT NULL,
  `updatedById` VARCHAR(191) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_business_retention_rules_businessId_docType_key`(`businessId`, `docType`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_retention_rules` ADD CONSTRAINT `fin_business_retention_rules_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
