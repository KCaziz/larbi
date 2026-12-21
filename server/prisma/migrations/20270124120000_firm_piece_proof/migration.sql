-- AlterTable
ALTER TABLE `fin_ledger_entries` ADD COLUMN `proofRequired` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `fin_firm_pieces` ADD COLUMN `reference` VARCHAR(80) NULL,
    ADD COLUMN `amount` DOUBLE NULL,
    ADD COLUMN `documentDate` DATETIME(3) NULL,
    ADD COLUMN `entryId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `fin_firm_pieces_entryId_idx` ON `fin_firm_pieces`(`entryId`);

-- AddForeignKey
ALTER TABLE `fin_firm_pieces` ADD CONSTRAINT `fin_firm_pieces_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `fin_ledger_entries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
