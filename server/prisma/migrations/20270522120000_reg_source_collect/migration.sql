-- SRV-0015 (24/12): the daily reading of the official sources by the server.
-- AlterTable
ALTER TABLE `fin_reg_sources` ADD COLUMN `changedAt` DATETIME(3) NULL,
    ADD COLUMN `collectError` VARCHAR(200) NULL,
    ADD COLUMN `collectedAt` DATETIME(3) NULL,
    ADD COLUMN `contentHash` VARCHAR(64) NULL;

