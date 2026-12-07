-- CreateTable
CREATE TABLE `fin_business_recurring_contracts` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `contract` VARCHAR(250) NOT NULL,
    `periodicity` VARCHAR(12) NOT NULL,
    `amountExcl` INTEGER NOT NULL,
    `taxAmount` INTEGER NOT NULL DEFAULT 0,
    `nextIssueOn` DATE NOT NULL,
    `endsOn` DATE NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'actif',
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_recurring_contracts_businessId_status_idx`(`businessId`, `status`),
    INDEX `fin_business_recurring_contracts_contactId_idx`(`contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_recurring_runs` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `periodOn` DATE NOT NULL,
    `documentId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_recurring_runs_contractId_periodOn_key`(`contractId`, `periodOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_recurring_contracts` ADD CONSTRAINT `fin_business_recurring_contracts_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_recurring_contracts` ADD CONSTRAINT `fin_business_recurring_contracts_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_recurring_runs` ADD CONSTRAINT `fin_business_recurring_runs_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `fin_business_recurring_contracts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- ECR-0253 (2026-12-07): the lists and bounds of a recurring contract (CHECK, as the other lots).
ALTER TABLE `fin_business_recurring_contracts` ADD CONSTRAINT `chk_recurring_periodicity` CHECK (`periodicity` IN ('mensuel', 'trimestriel', 'semestriel', 'annuel'));
ALTER TABLE `fin_business_recurring_contracts` ADD CONSTRAINT `chk_recurring_status` CHECK (`status` IN ('actif', 'suspendu', 'termine'));
ALTER TABLE `fin_business_recurring_contracts` ADD CONSTRAINT `chk_recurring_amounts` CHECK (`amountExcl` > 0 AND `taxAmount` >= 0);
