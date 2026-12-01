-- R25 (2026-12-01): la veille réglementaire — sources officielles, règles
-- versionnées, journal de revue, accusés de lecture, abonnements et bulletins.
-- Replayable: every statement can run twice.

CREATE TABLE IF NOT EXISTS `fin_reg_sources` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `authority` VARCHAR(120) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `frequencyDays` INTEGER NOT NULL DEFAULT 30,
    `lastCheckedAt` DATETIME(3) NULL,
    `checkedById` VARCHAR(191) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_reg_rules` (
    `id` VARCHAR(191) NOT NULL,
    `ruleKey` VARCHAR(20) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `previousId` VARCHAR(191) NULL,
    `reference` VARCHAR(200) NOT NULL,
    `article` VARCHAR(120) NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` TEXT NOT NULL,
    `theme` VARCHAR(20) NOT NULL,
    `sourceId` VARCHAR(191) NULL,
    `sourceUrl` VARCHAR(500) NULL,
    `publishedOn` DATE NULL,
    `effectiveFrom` DATE NULL,
    `effectiveTo` DATE NULL,
    `publics` JSON NOT NULL,
    `wilayas` JSON NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'draft',
    `authorId` VARCHAR(191) NOT NULL,
    `firstApproverId` VARCHAR(191) NULL,
    `firstApprovedAt` DATETIME(3) NULL,
    `secondApproverId` VARCHAR(191) NULL,
    `secondApprovedAt` DATETIME(3) NULL,
    `publishedAt` DATETIME(3) NULL,
    `publishedById` VARCHAR(191) NULL,
    `rejectedReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_reg_rules_ruleKey_version_key`(`ruleKey`, `version`),
    INDEX `fin_reg_rules_status_effectiveFrom_idx`(`status`, `effectiveFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_reg_rules` DROP CONSTRAINT IF EXISTS `fin_reg_rules_status_check`;
ALTER TABLE `fin_reg_rules` ADD CONSTRAINT `fin_reg_rules_status_check` CHECK (`status` IN ('draft', 'submitted', 'approved', 'published', 'rejected', 'replaced', 'withdrawn'));

ALTER TABLE `fin_reg_rules` DROP FOREIGN KEY IF EXISTS `fin_reg_rules_sourceId_fkey`;
ALTER TABLE `fin_reg_rules` ADD CONSTRAINT `fin_reg_rules_sourceId_fkey` FOREIGN KEY (`sourceId`) REFERENCES `fin_reg_sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `fin_reg_events` (
    `id` VARCHAR(191) NOT NULL,
    `ruleId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(20) NOT NULL,
    `comment` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_reg_events_ruleId_createdAt_idx`(`ruleId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_reg_events` DROP FOREIGN KEY IF EXISTS `fin_reg_events_ruleId_fkey`;
ALTER TABLE `fin_reg_events` ADD CONSTRAINT `fin_reg_events_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `fin_reg_rules`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `fin_reg_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `ruleId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `readAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_reg_receipts_ruleId_userId_key`(`ruleId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_reg_receipts` DROP FOREIGN KEY IF EXISTS `fin_reg_receipts_ruleId_fkey`;
ALTER TABLE `fin_reg_receipts` ADD CONSTRAINT `fin_reg_receipts_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `fin_reg_rules`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `fin_reg_subscriptions` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `themes` JSON NOT NULL,
    `email` BOOLEAN NOT NULL DEFAULT false,
    `consentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_reg_subscriptions_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_reg_bulletins` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `intro` TEXT NULL,
    `ruleIds` JSON NOT NULL,
    `sentById` VARCHAR(191) NOT NULL,
    `recipients` INTEGER NOT NULL DEFAULT 0,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
