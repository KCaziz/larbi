-- complement 3 (2026-12-19): payroll and HR, the accounting firms' spaces, the validation circuit of the accounts.

-- 01 Paie et RH, step 03 « Contrôle : contrôleur distinct », before the approval (step 04).
ALTER TABLE `fin_payroll_runs` ADD COLUMN IF NOT EXISTS `controlledById` VARCHAR(191) NULL;
ALTER TABLE `fin_payroll_runs` ADD COLUMN IF NOT EXISTS `controlledAt` DATETIME(3) NULL;
ALTER TABLE `fin_payroll_runs` ADD COLUMN IF NOT EXISTS `controlNote` VARCHAR(300) NULL;
ALTER TABLE `fin_payroll_runs` DROP CONSTRAINT IF EXISTS `chk_payroll_status`;
ALTER TABLE `fin_payroll_runs` ADD CONSTRAINT `chk_payroll_status` CHECK (`status` IN ('draft', 'controlled', 'validated', 'closed'));
ALTER TABLE `fin_payroll_runs` DROP CONSTRAINT IF EXISTS `chk_payroll_controller`;
ALTER TABLE `fin_payroll_runs` ADD CONSTRAINT `chk_payroll_controller` CHECK (`controlledById` IS NULL OR `controlledById` <> `preparedById`);
-- 01, steps 01 and 02: the employer file and the employee's individual file.
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `employerFile` JSON NULL;
ALTER TABLE `fin_business_employees` ADD COLUMN IF NOT EXISTS `dossier` JSON NULL;

-- 02 Espace cabinet: the mandate covers payroll and filing apart; the professional quality, verified, never self-declared.
ALTER TABLE `fin_firm_mandates` ADD COLUMN IF NOT EXISTS `payroll` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `fin_firm_mandates` ADD COLUMN IF NOT EXISTS `filing` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `fin_partner_space_members` ADD COLUMN IF NOT EXISTS `quality` VARCHAR(20) NULL;
ALTER TABLE `fin_partner_space_members` ADD COLUMN IF NOT EXISTS `qualityRef` VARCHAR(80) NULL;
ALTER TABLE `fin_partner_space_members` ADD COLUMN IF NOT EXISTS `qualityVerifiedAt` DATETIME(3) NULL;
ALTER TABLE `fin_partner_space_members` ADD COLUMN IF NOT EXISTS `qualityVerifiedById` VARCHAR(191) NULL;

-- 02, part 04: the missions, their planning, the time spent and the fees.
CREATE TABLE IF NOT EXISTS `fin_firm_missions` (
    `id` VARCHAR(191) NOT NULL,
    `mandateId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'planned',
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `leadMemberId` VARCHAR(191) NULL,
    `feeMode` VARCHAR(10) NOT NULL DEFAULT 'forfait',
    `feeAmount` DOUBLE NULL,
    `hourlyRate` DOUBLE NULL,
    `tasks` JSON NOT NULL,
    `closingNote` VARCHAR(500) NULL,
    `closedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `fin_firm_missions_mandateId_idx`(`mandateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_firm_missions` ADD CONSTRAINT `fin_firm_missions_mandateId_fkey` FOREIGN KEY IF NOT EXISTS (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `fin_firm_time_entries` (
    `id` VARCHAR(191) NOT NULL,
    `missionId` VARCHAR(191) NOT NULL,
    `memberId` VARCHAR(191) NOT NULL,
    `day` DATETIME(3) NOT NULL,
    `hours` DOUBLE NOT NULL,
    `activity` VARCHAR(120) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'submitted',
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `fin_firm_time_entries_missionId_idx`(`missionId`),
    INDEX `fin_firm_time_entries_memberId_idx`(`memberId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_firm_time_entries` ADD CONSTRAINT `fin_firm_time_entries_missionId_fkey` FOREIGN KEY IF NOT EXISTS (`missionId`) REFERENCES `fin_firm_missions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- 03 Workflow de validation: the closing file of a year, its two visas on one version, its filing and its payment.
CREATE TABLE IF NOT EXISTS `fin_closing_files` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `status` VARCHAR(14) NOT NULL DEFAULT 'saisie',
    `cycles` JSON NOT NULL,
    `controls` JSON NULL,
    `controlledAt` DATETIME(3) NULL,
    `visa1ById` VARCHAR(191) NULL,
    `visa1At` DATETIME(3) NULL,
    `visa1Fingerprint` CHAR(64) NULL,
    `visa1Comment` VARCHAR(500) NULL,
    `visa2ById` VARCHAR(191) NULL,
    `visa2At` DATETIME(3) NULL,
    `visa2Fingerprint` CHAR(64) NULL,
    `visa2Comment` VARCHAR(500) NULL,
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `approvedFingerprint` CHAR(64) NULL,
    `declaration` VARCHAR(12) NULL,
    `filedAt` DATETIME(3) NULL,
    `filingRef` VARCHAR(80) NULL,
    `filingProof` VARCHAR(300) NULL,
    `rejectReason` VARCHAR(500) NULL,
    `dueAmount` DOUBLE NULL,
    `paidAmount` DOUBLE NOT NULL DEFAULT 0,
    `payments` JSON NOT NULL,
    `archivedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `fin_closing_files_businessId_year_key`(`businessId`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_closing_files` ADD CONSTRAINT `fin_closing_files_businessId_fkey` FOREIGN KEY IF NOT EXISTS (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_closing_files` DROP CONSTRAINT IF EXISTS `chk_closing_two_visas`;
ALTER TABLE `fin_closing_files` ADD CONSTRAINT `chk_closing_two_visas` CHECK (`visa2ById` IS NULL OR `visa1ById` IS NULL OR `visa2ById` <> `visa1ById`);

CREATE TABLE IF NOT EXISTS `fin_closing_events` (
    `id` VARCHAR(191) NOT NULL,
    `fileId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `actorKind` VARCHAR(10) NOT NULL,
    `action` VARCHAR(30) NOT NULL,
    `fromStatus` VARCHAR(14) NULL,
    `toStatus` VARCHAR(14) NULL,
    `fingerprint` CHAR(64) NULL,
    `comment` VARCHAR(500) NULL,
    `proof` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `fin_closing_events_fileId_idx`(`fileId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_closing_events` ADD CONSTRAINT `fin_closing_events_fileId_fkey` FOREIGN KEY IF NOT EXISTS (`fileId`) REFERENCES `fin_closing_files`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
