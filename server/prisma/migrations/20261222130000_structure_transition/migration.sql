-- ECR-0051 (2026-12-07): passage à une structure supérieure.
-- CreateTable
CREATE TABLE `fin_business_transitions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `annualRevenue` DOUBLE NULL,
    `revenueSource` VARCHAR(10) NOT NULL DEFAULT 'saisi',
    `revenueYear` INTEGER NOT NULL,
    `project` VARCHAR(250) NULL,
    `headcount` INTEGER NULL,
    `currentStatus` VARCHAR(30) NOT NULL,
    `statusListVersion` VARCHAR(20) NOT NULL,
    `targetStatus` VARCHAR(30) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_transitions_businessId_key`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_transition_items` (
    `id` VARCHAR(191) NOT NULL,
    `transitionId` VARCHAR(191) NOT NULL,
    `target` VARCHAR(30) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `label` VARCHAR(250) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'todo',
    `custom` BOOLEAN NOT NULL DEFAULT false,
    `position` INTEGER NOT NULL,
    `cost` DOUBLE NULL,
    `doneAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_transition_items_transitionId_target_idx`(`transitionId`, `target`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_transitions` ADD CONSTRAINT `fin_business_transitions_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_transition_items` ADD CONSTRAINT `fin_business_transition_items_transitionId_fkey` FOREIGN KEY (`transitionId`) REFERENCES `fin_business_transitions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- CHECK constraints (vocabulary of services/finTransition.service.js).
ALTER TABLE `fin_business_transitions` ADD CONSTRAINT `chk_transition` CHECK (`revenueSource` IN ('saisi', 'factures') AND (`annualRevenue` IS NULL OR `annualRevenue` >= 0) AND (`headcount` IS NULL OR `headcount` >= 0));
ALTER TABLE `fin_business_transition_items` ADD CONSTRAINT `chk_transition_item` CHECK (`kind` IN ('step', 'document') AND `status` IN ('todo', 'done', 'na') AND (`cost` IS NULL OR `cost` >= 0));
