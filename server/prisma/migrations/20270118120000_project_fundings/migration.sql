-- 2026-12-20 (test.txt D2, SIM-130 / SIM-180 / CMP-062): the financing plan of a project — its sources (own funds,
-- partner, loan, Islamic financing, leasing, public scheme), their state and expected date — and the initial working
-- capital the project needs on top of its budget. Written to be imported twice.

ALTER TABLE `fin_business_projects` ADD COLUMN IF NOT EXISTS `initialWorkingCapital` DOUBLE NULL;

CREATE TABLE IF NOT EXISTS `fin_business_project_fundings` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(14) NOT NULL,
    `label` VARCHAR(160) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `rate` DOUBLE NULL,
    `rateDate` DATETIME(3) NULL,
    `rateSource` VARCHAR(120) NULL,
    `status` VARCHAR(9) NOT NULL DEFAULT 'planned',
    `expectedAt` DATETIME(3) NULL,
    `annualCostRate` DOUBLE NULL,
    `durationMonths` INTEGER NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_project_fundings_projectId_idx`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_business_project_fundings` DROP CONSTRAINT IF EXISTS `chk_project_funding_status`;
ALTER TABLE `fin_business_project_fundings` ADD CONSTRAINT `chk_project_funding_status` CHECK (`status` IN ('planned', 'confirmed', 'received'));
ALTER TABLE `fin_business_project_fundings` DROP FOREIGN KEY IF EXISTS `fin_business_project_fundings_projectId_fkey`;
ALTER TABLE `fin_business_project_fundings` ADD CONSTRAINT `fin_business_project_fundings_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
