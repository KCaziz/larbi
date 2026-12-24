-- TST-00174: post-financing follow-up (commitments per funding and verified snapshots).
CREATE TABLE `fin_project_funding_followups` (
    `id` VARCHAR(191) NOT NULL,
    `fundingId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(14) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `dueAt` DATE NOT NULL,
    `status` VARCHAR(8) NOT NULL DEFAULT 'open',
    `doneAt` DATE NULL,
    `evidence` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `fin_project_funding_followups_fundingId_idx`(`fundingId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `chk_funding_followup_kind` CHECK (`kind` IN ('report', 'covenant', 'use_of_funds', 'repayment', 'other')),
    CONSTRAINT `chk_funding_followup_status` CHECK (`status` IN ('open', 'done', 'waived'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_project_funding_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `fundingId` VARCHAR(191) NOT NULL,
    `takenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `figures` JSON NOT NULL,
    `fingerprint` CHAR(64) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    INDEX `fin_project_funding_snapshots_fundingId_idx`(`fundingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_funding_followups` ADD CONSTRAINT `fin_project_funding_followups_fundingId_fkey` FOREIGN KEY (`fundingId`) REFERENCES `fin_business_project_fundings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_funding_snapshots` ADD CONSTRAINT `fin_project_funding_snapshots_fundingId_fkey` FOREIGN KEY (`fundingId`) REFERENCES `fin_business_project_fundings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
