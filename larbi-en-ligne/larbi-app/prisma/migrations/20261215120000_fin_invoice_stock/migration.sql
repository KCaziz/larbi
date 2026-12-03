-- R25-04 (2026-12-02): a line of an invoice can name the stock item it sells.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_business_document_lines` ADD COLUMN IF NOT EXISTS `itemId` VARCHAR(191) NULL;
CREATE INDEX IF NOT EXISTS `fin_business_document_lines_itemId_idx` ON `fin_business_document_lines`(`itemId`);
ALTER TABLE `fin_business_document_lines` DROP FOREIGN KEY IF EXISTS `fin_business_document_lines_itemId_fkey`;
ALTER TABLE `fin_business_document_lines` ADD CONSTRAINT `fin_business_document_lines_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `fin_business_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
