-- R61-3 (MES-0577, MES-0580): the skills a position requires, with the level and the weight the organisation sets.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_business_position_skills` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `position` VARCHAR(120) NOT NULL,
    `positionKey` VARCHAR(120) NOT NULL,
    `skill` VARCHAR(120) NOT NULL,
    `level` INTEGER NOT NULL,
    `weight` DOUBLE NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_position_skills_businessId_positionKey_skill_key`(`businessId`, `positionKey`, `skill`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
