-- AlterTable
ALTER TABLE `fin_firm_mandates` ADD COLUMN `leadMemberId` VARCHAR(191) NULL,
    ADD COLUMN `reviewerMemberId` VARCHAR(191) NULL,
    ADD COLUMN `expertMemberId` VARCHAR(191) NULL,
    ADD COLUMN `backupMemberId` VARCHAR(191) NULL;
