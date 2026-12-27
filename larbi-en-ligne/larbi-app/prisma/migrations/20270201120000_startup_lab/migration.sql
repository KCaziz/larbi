-- R56-11 (ECR-0054, 0056, 0065, 0071): segments, experiments, acquisition and decisions of the startup.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_startup_segments` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `size` INTEGER NULL,
    `sizeSource` VARCHAR(300) NULL,
    `needs` VARCHAR(500) NULL,
    `channel` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_startup_segments_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_startup_experiments` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `segmentId` VARCHAR(191) NULL,
    `hypothesisId` VARCHAR(191) NULL,
    `method` VARCHAR(12) NOT NULL,
    `participants` INTEGER NOT NULL,
    `criterion` VARCHAR(300) NOT NULL,
    `target` DOUBLE NULL,
    `measured` DOUBLE NULL,
    `observations` VARCHAR(1000) NULL,
    `proofDocumentId` VARCHAR(191) NULL,
    `cost` DOUBLE NULL,
    `heldAt` DATE NOT NULL,
    `decision` VARCHAR(10) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_startup_experiments_businessId_idx`(`businessId`),
    INDEX `fin_startup_experiments_segmentId_idx`(`segmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_startup_experiments` DROP CONSTRAINT IF EXISTS `chk_startup_experiment_method`;
ALTER TABLE `fin_startup_experiments` ADD CONSTRAINT `chk_startup_experiment_method` CHECK (`method` IN ('entretien', 'enquete', 'prototype', 'test_prix', 'autre'));
ALTER TABLE `fin_startup_experiments` DROP CONSTRAINT IF EXISTS `chk_startup_experiment_decision`;
ALTER TABLE `fin_startup_experiments` ADD CONSTRAINT `chk_startup_experiment_decision` CHECK (`decision` IS NULL OR `decision` IN ('poursuivre', 'modifier', 'arreter'));

CREATE TABLE IF NOT EXISTS `fin_startup_acquisitions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `period` VARCHAR(7) NOT NULL,
    `channel` VARCHAR(80) NOT NULL,
    `marketingBudget` DOUBLE NOT NULL,
    `newPayers` INTEGER NOT NULL,
    `clientsStart` INTEGER NOT NULL,
    `clientsLost` INTEGER NOT NULL,
    `clientMargin` DOUBLE NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_startup_acquisitions_businessId_period_channel_key`(`businessId`, `period`, `channel`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_startup_acquisitions` DROP CONSTRAINT IF EXISTS `chk_startup_acquisition_cohort`;
ALTER TABLE `fin_startup_acquisitions` ADD CONSTRAINT `chk_startup_acquisition_cohort` CHECK (`clientsLost` <= `clientsStart` AND `clientsLost` >= 0 AND `clientsStart` >= 0 AND `newPayers` >= 0);

CREATE TABLE IF NOT EXISTS `fin_startup_decisions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `experimentId` VARCHAR(191) NULL,
    `milestoneId` VARCHAR(191) NULL,
    `decision` VARCHAR(500) NOT NULL,
    `owner` VARCHAR(120) NOT NULL,
    `targetDate` DATE NULL,
    `status` VARCHAR(8) NOT NULL DEFAULT 'open',
    `closedAt` DATETIME(3) NULL,
    `closeNote` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_startup_decisions_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_startup_decisions` DROP CONSTRAINT IF EXISTS `chk_startup_decision_status`;
ALTER TABLE `fin_startup_decisions` ADD CONSTRAINT `chk_startup_decision_status` CHECK (`status` IN ('open', 'closed'));
