-- R60-5 (SRV-0019, 0034, 0056, 0095, 0111, 0128, 0149, 0192): the regulatory values as dated versions, through four steps
-- (project, legal review, approval, publication) by distinct people, with a traced rollback.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_reg_param_versions` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(20) NOT NULL,
    `version` INTEGER NOT NULL,
    `value` VARCHAR(500) NOT NULL,
    `effectiveFrom` DATE NOT NULL,
    `source` VARCHAR(300) NULL,
    `sourceRef` VARCHAR(200) NULL,
    `note` VARCHAR(500) NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'draft',
    `authorId` VARCHAR(191) NOT NULL,
    `reviewerId` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `approverId` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `publisherId` VARCHAR(191) NULL,
    `publishedAt` DATETIME(3) NULL,
    `rejectedReason` VARCHAR(500) NULL,
    `rolledBackById` VARCHAR(191) NULL,
    `rolledBackAt` DATETIME(3) NULL,
    `rollbackReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_reg_param_versions_key_status_idx`(`key`, `status`),
    UNIQUE INDEX `fin_reg_param_versions_key_version_key`(`key`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_reg_param_events` (
    `id` VARCHAR(191) NOT NULL,
    `versionId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(16) NOT NULL,
    `comment` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_reg_param_events_versionId_idx`(`versionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_reg_param_events` DROP FOREIGN KEY IF EXISTS `fin_reg_param_events_versionId_fkey`;
ALTER TABLE `fin_reg_param_events` ADD CONSTRAINT `fin_reg_param_events_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `fin_reg_param_versions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
