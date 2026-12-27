-- SRV-0142 (24/12): a cohort an institution opens to an employer (aggregates only).
-- CreateTable
CREATE TABLE `fin_cohort_employer_access` (
    `id` VARCHAR(191) NOT NULL,
    `cohortId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `grantedById` VARCHAR(191) NOT NULL,
    `grantedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,

    INDEX `fin_cohort_employer_access_businessId_idx`(`businessId`),
    UNIQUE INDEX `fin_cohort_employer_access_cohortId_businessId_key`(`cohortId`, `businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_cohort_employer_access` ADD CONSTRAINT `fin_cohort_employer_access_cohortId_fkey` FOREIGN KEY (`cohortId`) REFERENCES `fin_partner_cohorts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_cohort_employer_access` ADD CONSTRAINT `fin_cohort_employer_access_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

