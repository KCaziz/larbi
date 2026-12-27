-- CreateTable
CREATE TABLE `fin_ratio_limits` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `ratio` VARCHAR(40) NOT NULL,
    `min` DOUBLE NULL,
    `max` DOUBLE NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_ratio_limits_businessId_ratio_key`(`businessId`, `ratio`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_actions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `detail` VARCHAR(500) NULL,
    `ownerUserId` VARCHAR(191) NULL,
    `dueAt` DATETIME(3) NULL,
    `priority` VARCHAR(8) NOT NULL DEFAULT 'normal',
    `status` VARCHAR(10) NOT NULL DEFAULT 'open',
    `outcome` VARCHAR(300) NULL,
    `doneAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_actions_businessId_status_dueAt_idx`(`businessId`, `status`, `dueAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_ratio_limits` ADD CONSTRAINT `fin_ratio_limits_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_actions` ADD CONSTRAINT `fin_business_actions_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddCheck
ALTER TABLE `fin_business_actions` ADD CONSTRAINT `chk_business_action_priority` CHECK (`priority` IN ('low', 'normal', 'high'));
ALTER TABLE `fin_business_actions` ADD CONSTRAINT `chk_business_action_status` CHECK (`status` IN ('open', 'done', 'cancelled'));

