-- test.txt D1 (2026-12-16): the full-cost calculation of a year (SCF manual, chapter 09): auxiliary and principal
-- centres, their units of work, the cost of purchase, production and revient of each product, reconciled with the books.
CREATE TABLE IF NOT EXISTS `fin_business_cost_models` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `data` JSON NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updatedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_cost_models_businessId_year_key`(`businessId`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @c := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_business_cost_models' AND CONSTRAINT_NAME = 'fin_business_cost_models_businessId_fkey');
SET @s := IF(@c = 0, 'ALTER TABLE `fin_business_cost_models` ADD CONSTRAINT `fin_business_cost_models_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
