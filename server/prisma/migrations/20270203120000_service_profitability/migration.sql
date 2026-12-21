-- R57-1 (ECR-0026, ECR-0197): direct cost, time and hourly target of each service of a liberal profession.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `fin_business_service_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `labelKey` VARCHAR(200) NOT NULL,
    `directCost` INTEGER NULL,
    `minutesPerUnit` DOUBLE NULL,
    `targetHourly` INTEGER NULL,
    `note` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_service_profiles_businessId_labelKey_key`(`businessId`, `labelKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
