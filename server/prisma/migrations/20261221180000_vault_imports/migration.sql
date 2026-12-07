-- AlterTable
ALTER TABLE `media` ADD COLUMN `vaultDocId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `fin_business_vault_docs` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `docType` VARCHAR(14) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `docDate` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `confidential` BOOLEAN NOT NULL DEFAULT false,
    `contactId` VARCHAR(191) NULL,
    `note` VARCHAR(300) NULL,
    `status` VARCHAR(8) NOT NULL DEFAULT 'actif',
    `revokedAt` DATETIME(3) NULL,
    `revokeReason` VARCHAR(300) NULL,
    `version` INTEGER NOT NULL DEFAULT 0,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_vault_docs_businessId_docType_idx`(`businessId`, `docType`),
    INDEX `fin_business_vault_docs_contactId_idx`(`contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_vault_versions` (
    `id` VARCHAR(191) NOT NULL,
    `docId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `uploadedById` VARCHAR(191) NOT NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_vault_versions_docId_version_key`(`docId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_imports` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(10) NOT NULL,
    `fileName` VARCHAR(200) NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `format` VARCHAR(4) NOT NULL,
    `rowsCount` INTEGER NOT NULL,
    `accepted` INTEGER NOT NULL,
    `rejected` INTEGER NOT NULL,
    `duplicates` INTEGER NOT NULL,
    `created` INTEGER NOT NULL,
    `status` VARCHAR(8) NOT NULL,
    `mapping` JSON NOT NULL,
    `rejects` JSON NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_imports_businessId_type_createdAt_idx`(`businessId`, `type`, `createdAt`),
    INDEX `fin_business_imports_businessId_sha256_idx`(`businessId`, `sha256`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `media_vaultDocId_key` ON `media`(`vaultDocId`);

-- AddForeignKey
ALTER TABLE `media` ADD CONSTRAINT `media_vaultDocId_fkey` FOREIGN KEY (`vaultDocId`) REFERENCES `fin_business_vault_docs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_vault_docs` ADD CONSTRAINT `fin_business_vault_docs_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_vault_docs` ADD CONSTRAINT `fin_business_vault_docs_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_vault_versions` ADD CONSTRAINT `fin_business_vault_versions_docId_fkey` FOREIGN KEY (`docId`) REFERENCES `fin_business_vault_docs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_imports` ADD CONSTRAINT `fin_business_imports_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- CHECK: closed lists and bounds.
ALTER TABLE `fin_business_vault_docs` ADD CONSTRAINT `fin_business_vault_docs_check` CHECK (`docType` IN ('juridique', 'fiscal', 'social', 'banque', 'assurance', 'contrat', 'facture', 'justificatif', 'rh', 'autre') AND `status` IN ('actif', 'revoque') AND `version` >= 0);
ALTER TABLE `fin_business_imports` ADD CONSTRAINT `fin_business_imports_check` CHECK (`type` IN ('tiers', 'articles', 'factures', 'ecritures') AND `format` IN ('csv', 'xlsx') AND `status` IN ('applique', 'partiel', 'echoue') AND `rowsCount` >= 0 AND `accepted` >= 0 AND `rejected` >= 0 AND `duplicates` >= 0 AND `created` >= 0);
