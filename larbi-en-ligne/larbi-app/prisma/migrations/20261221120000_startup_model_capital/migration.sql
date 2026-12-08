-- CreateTable
CREATE TABLE `fin_business_value_propositions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `segment` VARCHAR(250) NOT NULL,
    `problem` VARCHAR(250) NOT NULL,
    `benefit` VARCHAR(250) NOT NULL,
    `evidence` JSON NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_value_propositions_businessId_version_key`(`businessId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_model_scenarios` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `revenues` JSON NOT NULL,
    `costs` JSON NOT NULL,
    `partners` JSON NOT NULL,
    `channels` JSON NOT NULL,
    `growth` VARCHAR(250) NULL,
    `monthlyGrowth` DOUBLE NULL,
    `horizonMonths` INTEGER NOT NULL DEFAULT 12,
    `launchBudget` INTEGER NULL,
    `persona` VARCHAR(250) NULL,
    `marketSize` VARCHAR(250) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_model_scenarios_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_capital` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `authorizedShares` INTEGER NOT NULL,
    `nominal` INTEGER NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_business_capital_businessId_key`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_shareholders` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(250) NOT NULL,
    `category` VARCHAR(12) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_shareholders_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_share_issues` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `shareholderId` VARCHAR(191) NOT NULL,
    `shares` INTEGER NOT NULL,
    `issuedOn` DATE NOT NULL,
    `pricePerShare` INTEGER NULL,
    `note` VARCHAR(300) NULL,
    `authorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_share_issues_businessId_idx`(`businessId`),
    INDEX `fin_business_share_issues_shareholderId_idx`(`shareholderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_value_propositions` ADD CONSTRAINT `fin_business_value_propositions_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_model_scenarios` ADD CONSTRAINT `fin_business_model_scenarios_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_capital` ADD CONSTRAINT `fin_business_capital_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_shareholders` ADD CONSTRAINT `fin_business_shareholders_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_share_issues` ADD CONSTRAINT `fin_business_share_issues_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_share_issues` ADD CONSTRAINT `fin_business_share_issues_shareholderId_fkey` FOREIGN KEY (`shareholderId`) REFERENCES `fin_business_shareholders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Lot S (2026-12-07): the lists and bounds of the startup's model and capital (CHECK, as the other lots).
ALTER TABLE `fin_business_shareholders` ADD CONSTRAINT `chk_shareholder_category` CHECK (`category` IN ('fondateur', 'associe', 'investisseur', 'salarie', 'autre'));
ALTER TABLE `fin_business_share_issues` ADD CONSTRAINT `chk_share_issue_shares` CHECK (`shares` > 0 AND (`pricePerShare` IS NULL OR `pricePerShare` >= 0));
ALTER TABLE `fin_business_capital` ADD CONSTRAINT `chk_capital_authorized` CHECK (`authorizedShares` > 0 AND (`nominal` IS NULL OR `nominal` >= 0));
ALTER TABLE `fin_business_model_scenarios` ADD CONSTRAINT `chk_model_horizon` CHECK (`horizonMonths` BETWEEN 1 AND 60 AND (`launchBudget` IS NULL OR `launchBudget` >= 0));
