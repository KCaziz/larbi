-- CreateTable
CREATE TABLE `fin_business_report_templates` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `source` VARCHAR(10) NOT NULL,
    `definition` JSON NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_report_templates_businessId_name_key`(`businessId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_reports` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `templateId` VARCHAR(191) NULL,
    `version` INTEGER NOT NULL,
    `params` JSON NOT NULL,
    `result` JSON NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_reports_businessId_kind_idx`(`businessId`, `kind`),
    INDEX `fin_business_reports_templateId_idx`(`templateId`),
    UNIQUE INDEX `fin_business_reports_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_report_shares` (
    `id` VARCHAR(191) NOT NULL,
    `reportId` VARCHAR(191) NOT NULL,
    `recipient` VARCHAR(160) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_report_shares_tokenHash_key`(`tokenHash`),
    INDEX `fin_business_report_shares_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_report_share_accesses` (
    `id` VARCHAR(191) NOT NULL,
    `shareId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(4) NOT NULL,
    `accessedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_report_share_accesses_shareId_idx`(`shareId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_report_templates` ADD CONSTRAINT `fin_business_report_templates_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_reports` ADD CONSTRAINT `fin_business_reports_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_reports` ADD CONSTRAINT `fin_business_reports_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `fin_business_report_templates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_report_shares` ADD CONSTRAINT `fin_business_report_shares_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `fin_business_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_report_share_accesses` ADD CONSTRAINT `fin_business_report_share_accesses_shareId_fkey` FOREIGN KEY (`shareId`) REFERENCES `fin_business_report_shares`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- CHECK: closed lists and bounds.
ALTER TABLE `fin_business_report_templates` ADD CONSTRAINT `fin_business_report_templates_check` CHECK (`source` IN ('documents', 'paiements') AND `version` >= 1);
ALTER TABLE `fin_business_reports` ADD CONSTRAINT `fin_business_reports_check` CHECK (`kind` IN ('activite', 'ventes', 'achats', 'creances', 'dettes', 'encaissements', 'modele') AND `number` >= 1 AND `version` >= 1);
ALTER TABLE `fin_business_report_share_accesses` ADD CONSTRAINT `fin_business_report_share_accesses_kind_check` CHECK (`kind` IN ('vue', 'csv'));
