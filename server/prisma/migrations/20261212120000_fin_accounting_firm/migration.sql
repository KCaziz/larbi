-- R23 (2026-11-30): accounting firms — « Partenaire comptable » of the
-- professionals' referential (ECR-0129 to 0133, PRT-001, PRT-030, DRT-008,
-- DRT-020, DRT-021). An organisation gives a firm a revocable mandate; the
-- firm sees nothing of it without one in force. Nothing is deleted; replayable.

-- A fourth kind of partner space: the accounting firm.
ALTER TABLE `fin_partner_spaces` DROP CONSTRAINT IF EXISTS `chk_partner_space_kind`;
ALTER TABLE `fin_partner_spaces` ADD CONSTRAINT `chk_partner_space_kind` CHECK (`kind` IN ('financer', 'institution', 'cip', 'accounting'));

-- AlterTable
ALTER TABLE `fin_partner_space_members` ADD COLUMN IF NOT EXISTS `role` VARCHAR(12) NOT NULL DEFAULT 'member';

-- CreateTable
CREATE TABLE IF NOT EXISTS `fin_firm_mandates` (
    `id` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `documents` BOOLEAN NOT NULL DEFAULT true,
    `finance` BOOLEAN NOT NULL DEFAULT false,
    `financing` BOOLEAN NOT NULL DEFAULT false,
    `purpose` VARCHAR(240) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,
    `grantedById` VARCHAR(191) NOT NULL,
    `assignedMemberId` VARCHAR(191) NULL,
    `dossierStatus` VARCHAR(12) NOT NULL DEFAULT 'to_start',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_firm_mandates_spaceId_idx`(`spaceId`),
    INDEX `fin_firm_mandates_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `fin_firm_pieces` (
    `id` VARCHAR(191) NOT NULL,
    `mandateId` VARCHAR(191) NOT NULL,
    `period` VARCHAR(7) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `dueAt` DATETIME(3) NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'requested',
    `answer` TEXT NULL,
    `answeredAt` DATETIME(3) NULL,
    `note` TEXT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_firm_pieces_mandateId_idx`(`mandateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `fin_firm_anomalies` (
    `id` VARCHAR(191) NOT NULL,
    `mandateId` VARCHAR(191) NOT NULL,
    `source` VARCHAR(10) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `fingerprint` VARCHAR(160) NOT NULL,
    `label` VARCHAR(240) NOT NULL,
    `amount` DOUBLE NULL,
    `period` VARCHAR(7) NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'open',
    `assignedMemberId` VARCHAR(191) NULL,
    `closedNote` TEXT NULL,
    `closedById` VARCHAR(191) NULL,
    `closedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_firm_anomalies_mandateId_fingerprint_key`(`mandateId`, `fingerprint`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `fin_firm_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `mandateId` VARCHAR(191) NOT NULL,
    `period` VARCHAR(7) NOT NULL,
    `figures` JSON NOT NULL,
    `note` TEXT NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `authorId` VARCHAR(191) NOT NULL,
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_firm_reviews_mandateId_idx`(`mandateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `fin_firm_events` (
    `id` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `objectId` VARCHAR(191) NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_firm_events_spaceId_createdAt_idx`(`spaceId`, `createdAt`),
    INDEX `fin_firm_events_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_firm_mandates` DROP FOREIGN KEY IF EXISTS `fin_firm_mandates_spaceId_fkey`;
ALTER TABLE `fin_firm_mandates` ADD CONSTRAINT `fin_firm_mandates_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_firm_mandates` DROP FOREIGN KEY IF EXISTS `fin_firm_mandates_businessId_fkey`;
ALTER TABLE `fin_firm_mandates` ADD CONSTRAINT `fin_firm_mandates_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_firm_pieces` DROP FOREIGN KEY IF EXISTS `fin_firm_pieces_mandateId_fkey`;
ALTER TABLE `fin_firm_pieces` ADD CONSTRAINT `fin_firm_pieces_mandateId_fkey` FOREIGN KEY (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_firm_anomalies` DROP FOREIGN KEY IF EXISTS `fin_firm_anomalies_mandateId_fkey`;
ALTER TABLE `fin_firm_anomalies` ADD CONSTRAINT `fin_firm_anomalies_mandateId_fkey` FOREIGN KEY (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_firm_reviews` DROP FOREIGN KEY IF EXISTS `fin_firm_reviews_mandateId_fkey`;
ALTER TABLE `fin_firm_reviews` ADD CONSTRAINT `fin_firm_reviews_mandateId_fkey` FOREIGN KEY (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- The values each status may take.
ALTER TABLE `fin_partner_space_members` DROP CONSTRAINT IF EXISTS `chk_partner_member_role`;
ALTER TABLE `fin_partner_space_members` ADD CONSTRAINT `chk_partner_member_role` CHECK (`role` IN ('manager', 'controller', 'member'));
ALTER TABLE `fin_firm_mandates` DROP CONSTRAINT IF EXISTS `chk_firm_mandate_status`;
ALTER TABLE `fin_firm_mandates` ADD CONSTRAINT `chk_firm_mandate_status` CHECK (`dossierStatus` IN ('to_start', 'in_progress', 'review', 'done'));
ALTER TABLE `fin_firm_pieces` DROP CONSTRAINT IF EXISTS `chk_firm_piece_kind`;
ALTER TABLE `fin_firm_pieces` ADD CONSTRAINT `chk_firm_piece_kind` CHECK (`kind` IN ('invoice', 'receipt', 'bank', 'payroll', 'tax', 'other'));
ALTER TABLE `fin_firm_pieces` DROP CONSTRAINT IF EXISTS `chk_firm_piece_status`;
ALTER TABLE `fin_firm_pieces` ADD CONSTRAINT `chk_firm_piece_status` CHECK (`status` IN ('requested', 'provided', 'validated', 'anomaly'));
ALTER TABLE `fin_firm_anomalies` DROP CONSTRAINT IF EXISTS `chk_firm_anomaly_source`;
ALTER TABLE `fin_firm_anomalies` ADD CONSTRAINT `chk_firm_anomaly_source` CHECK (`source` IN ('ledger', 'bank', 'pieces', 'manual'));
ALTER TABLE `fin_firm_anomalies` DROP CONSTRAINT IF EXISTS `chk_firm_anomaly_status`;
ALTER TABLE `fin_firm_anomalies` ADD CONSTRAINT `chk_firm_anomaly_status` CHECK (`status` IN ('open', 'assigned', 'closed'));
ALTER TABLE `fin_firm_reviews` DROP CONSTRAINT IF EXISTS `chk_firm_review_status`;
ALTER TABLE `fin_firm_reviews` ADD CONSTRAINT `chk_firm_review_status` CHECK (`status` IN ('draft', 'validated'));
-- A review is validated by someone else than its author (DRT-008).
ALTER TABLE `fin_firm_reviews` DROP CONSTRAINT IF EXISTS `chk_firm_review_four_eyes`;
ALTER TABLE `fin_firm_reviews` ADD CONSTRAINT `chk_firm_review_four_eyes` CHECK (`validatedById` IS NULL OR `validatedById` <> `authorId`);
