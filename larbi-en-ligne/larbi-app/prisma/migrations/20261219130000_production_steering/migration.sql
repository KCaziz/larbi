-- Lot P, 2nd part (2026-12-06, public_cible 07_PMI): stops and maintenance, monthly capacity, non-quality costs,
-- energy readings and investment projects.
-- CreateTable
CREATE TABLE `fin_business_downtimes` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `siteId` VARCHAR(191) NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `hours` DOUBLE NOT NULL,
    `planned` BOOLEAN NOT NULL DEFAULT false,
    `kind` VARCHAR(12) NOT NULL,
    `partsCost` DOUBLE NULL,
    `labourCost` DOUBLE NULL,
    `contractorCost` DOUBLE NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_downtimes_businessId_occurredAt_idx`(`businessId`, `occurredAt`),
    INDEX `fin_business_downtimes_siteId_idx`(`siteId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_capacity_plans` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `siteId` VARCHAR(191) NOT NULL,
    `month` VARCHAR(7) NOT NULL,
    `availableHours` DOUBLE NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_capacity_plans_businessId_month_idx`(`businessId`, `month`),
    UNIQUE INDEX `fin_business_capacity_plans_siteId_month_key`(`siteId`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_quality_costs` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `month` VARCHAR(7) NOT NULL,
    `scrapCost` DOUBLE NULL,
    `reworkHours` DOUBLE NULL,
    `hourlyCost` DOUBLE NULL,
    `claimsCost` DOUBLE NULL,
    `qualityBudget` DOUBLE NULL,
    `note` VARCHAR(300) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_quality_costs_businessId_month_key`(`businessId`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_energy_readings` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `siteId` VARCHAR(191) NULL,
    `month` VARCHAR(7) NOT NULL,
    `kwh` DOUBLE NOT NULL,
    `unitPrice` DOUBLE NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_energy_readings_businessId_month_idx`(`businessId`, `month`),
    INDEX `fin_business_energy_readings_siteId_idx`(`siteId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_capex_projects` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `siteId` VARCHAR(191) NULL,
    `name` VARCHAR(160) NOT NULL,
    `code` VARCHAR(40) NULL,
    `kind` VARCHAR(10) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'etude',
    `budget` DOUBLE NOT NULL,
    `committed` DOUBLE NOT NULL DEFAULT 0,
    `annualGain` DOUBLE NULL,
    `horizonYears` INTEGER NULL,
    `note` VARCHAR(500) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_capex_projects_businessId_idx`(`businessId`),
    INDEX `fin_business_capex_projects_siteId_idx`(`siteId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_downtimes` ADD CONSTRAINT `fin_business_downtimes_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_downtimes` ADD CONSTRAINT `fin_business_downtimes_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `fin_business_production_sites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_capacity_plans` ADD CONSTRAINT `fin_business_capacity_plans_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_capacity_plans` ADD CONSTRAINT `fin_business_capacity_plans_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `fin_business_production_sites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_quality_costs` ADD CONSTRAINT `fin_business_quality_costs_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_energy_readings` ADD CONSTRAINT `fin_business_energy_readings_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_energy_readings` ADD CONSTRAINT `fin_business_energy_readings_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `fin_business_production_sites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_capex_projects` ADD CONSTRAINT `fin_business_capex_projects_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_capex_projects` ADD CONSTRAINT `fin_business_capex_projects_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `fin_business_production_sites`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE `fin_business_downtimes` ADD CONSTRAINT `chk_downtime_kind` CHECK (`kind` IN ('panne', 'preventive', 'corrective', 'reglage', 'autre'));
ALTER TABLE `fin_business_downtimes` ADD CONSTRAINT `chk_downtime_hours` CHECK (`hours` > 0);
ALTER TABLE `fin_business_capacity_plans` ADD CONSTRAINT `chk_capacity_hours` CHECK (`availableHours` >= 0);
ALTER TABLE `fin_business_energy_readings` ADD CONSTRAINT `chk_energy_values` CHECK (`kwh` >= 0 AND `unitPrice` >= 0);
ALTER TABLE `fin_business_capex_projects` ADD CONSTRAINT `chk_capex_kind` CHECK (`kind` IN ('machine', 'energie', 'capacite', 'qualite', 'autre'));
ALTER TABLE `fin_business_capex_projects` ADD CONSTRAINT `chk_capex_status` CHECK (`status` IN ('etude', 'engage', 'realise', 'abandonne'));
ALTER TABLE `fin_business_capex_projects` ADD CONSTRAINT `chk_capex_amounts` CHECK (`budget` >= 0 AND `committed` >= 0);
