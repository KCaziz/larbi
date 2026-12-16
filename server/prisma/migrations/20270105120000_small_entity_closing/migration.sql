-- test.txt C2: the closing inventories of the small entities' cash accounting (PE01 to PE04).
CREATE TABLE IF NOT EXISTS `fin_small_entity_closings` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `values` JSON NOT NULL,
    `updatedById` VARCHAR(191) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_small_entity_closings_businessId_year_key`(`businessId`, `year`),
    PRIMARY KEY (`id`),
    CONSTRAINT `fin_small_entity_closings_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

