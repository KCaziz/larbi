-- test.txt I.8 (2026-12-16, the client: « oui » to the data the indicators lack): a dated value entered by the
-- organisation for an indicator of its dashboards the platform does not compute (time spent, acquisition cost, trips,
-- repatriation, cadence, energy, missing documents…), one per indicator and month, with its note and proof.
CREATE TABLE IF NOT EXISTS `fin_business_indicator_entries` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(60) NOT NULL,
    `period` DATE NOT NULL,
    `value` DOUBLE NOT NULL,
    `unit` VARCHAR(10) NOT NULL,
    `note` VARCHAR(300) NULL,
    `proof` VARCHAR(200) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_indicator_entries_businessId_key_period_key`(`businessId`, `key`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @c := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_business_indicator_entries' AND CONSTRAINT_NAME = 'fin_business_indicator_entries_businessId_fkey');
SET @s := IF(@c = 0, 'ALTER TABLE `fin_business_indicator_entries` ADD CONSTRAINT `fin_business_indicator_entries_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
