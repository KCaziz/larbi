-- QUESTIONS_AU_CLIENT points 7, 8 and 9 (validated 2026-12-22): the HSE register of a project, the label request and its
-- decision, and the mandate of an accounting firm limited to one project.
CREATE TABLE `fin_project_hse_items` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(14) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `category` VARCHAR(20) NULL,
    `measure` VARCHAR(1000) NULL,
    `heldAt` DATETIME(3) NULL,
    `result` VARCHAR(500) NULL,
    `severity` VARCHAR(6) NULL,
    `correctiveAction` VARCHAR(1000) NULL,
    `expiresAt` DATETIME(3) NULL,
    `status` VARCHAR(6) NOT NULL DEFAULT 'open',
    `closedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_project_hse_items_projectId_kind_idx`(`projectId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_hse_items` ADD CONSTRAINT `fin_project_hse_items_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `fin_business_label_requests` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `filedAt` DATETIME(3) NOT NULL,
    `organism` VARCHAR(160) NOT NULL,
    `pieces` JSON NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'deposee',
    `decidedAt` DATETIME(3) NULL,
    `decisionNumber` VARCHAR(60) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_label_requests_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_label_requests` ADD CONSTRAINT `fin_business_label_requests_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `fin_project_firm_mandates` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `purpose` VARCHAR(20) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `grantedById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_project_firm_mandates_projectId_idx`(`projectId`),
    INDEX `fin_project_firm_mandates_spaceId_idx`(`spaceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_firm_mandates` ADD CONSTRAINT `fin_project_firm_mandates_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_firm_mandates` ADD CONSTRAINT `fin_project_firm_mandates_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
