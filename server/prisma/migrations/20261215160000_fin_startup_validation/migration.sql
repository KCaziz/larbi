-- R26 (2026-12-02): l'atelier de validation du start-uppeur — hypothèses et jalons.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_business_hypotheses` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `statement` VARCHAR(500) NOT NULL,
    `test` VARCHAR(500) NULL,
    `criterion` VARCHAR(300) NULL,
    `result` VARCHAR(1000) NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'a_tester',
    `testedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_hypotheses_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_business_hypotheses` DROP CONSTRAINT IF EXISTS `fin_business_hypotheses_status_check`;
ALTER TABLE `fin_business_hypotheses` ADD CONSTRAINT `fin_business_hypotheses_status_check` CHECK (`status` IN ('a_tester', 'en_test', 'validee', 'invalidee'));

CREATE TABLE IF NOT EXISTS `fin_business_milestones` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `dueDate` DATE NULL,
    `doneAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_milestones_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
