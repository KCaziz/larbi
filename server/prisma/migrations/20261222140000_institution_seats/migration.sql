-- ECR-0143 (2026-12-07): offres et places attribuées par une institution.
-- CreateTable
CREATE TABLE `fin_institution_offers` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `description` VARCHAR(1000) NULL,
    `unitAmount` INTEGER NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `durationMonths` INTEGER NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_institution_purchases` (
    `id` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `offerName` VARCHAR(160) NOT NULL,
    `unitAmount` INTEGER NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `places` INTEGER NOT NULL,
    `amount` INTEGER NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `contractRef` VARCHAR(120) NOT NULL,
    `responsible` VARCHAR(160) NOT NULL,
    `kind` VARCHAR(10) NOT NULL DEFAULT 'purchase',
    `extendsId` VARCHAR(191) NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'invoiced',
    `invoiceNumber` VARCHAR(30) NOT NULL,
    `paidAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelNote` VARCHAR(300) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_institution_purchases_invoiceNumber_key`(`invoiceNumber`),
    INDEX `fin_institution_purchases_spaceId_status_idx`(`spaceId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_institution_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `purchaseId` VARCHAR(191) NOT NULL,
    `cohortId` VARCHAR(191) NOT NULL,
    `places` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_institution_allocations_cohortId_idx`(`cohortId`),
    UNIQUE INDEX `fin_institution_allocations_purchaseId_cohortId_key`(`purchaseId`, `cohortId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_institution_logs` (
    `id` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `action` VARCHAR(40) NOT NULL,
    `objectId` VARCHAR(191) NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_institution_logs_spaceId_createdAt_idx`(`spaceId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_institution_purchases` ADD CONSTRAINT `fin_institution_purchases_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_institution_purchases` ADD CONSTRAINT `fin_institution_purchases_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `fin_institution_offers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_institution_allocations` ADD CONSTRAINT `fin_institution_allocations_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `fin_institution_purchases`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_institution_allocations` ADD CONSTRAINT `fin_institution_allocations_cohortId_fkey` FOREIGN KEY (`cohortId`) REFERENCES `fin_partner_cohorts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_institution_logs` ADD CONSTRAINT `fin_institution_logs_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- CHECK constraints (vocabulary of services/finInstitutionSeats.service.js).
ALTER TABLE `fin_institution_offers` ADD CONSTRAINT `chk_institution_offer` CHECK (`unitAmount` > 0 AND `durationMonths` BETWEEN 1 AND 60);
ALTER TABLE `fin_institution_purchases` ADD CONSTRAINT `chk_institution_purchase` CHECK (`kind` IN ('purchase', 'extension') AND `status` IN ('invoiced', 'paid', 'cancelled') AND `places` > 0 AND `amount` > 0 AND `endsAt` > `startsAt`);
ALTER TABLE `fin_institution_allocations` ADD CONSTRAINT `chk_institution_allocation` CHECK (`places` > 0);
