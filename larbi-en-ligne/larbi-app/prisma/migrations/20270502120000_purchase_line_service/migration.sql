-- QUESTIONS_AU_CLIENT point 14 (2026-12-23): a purchase line can be attached to a service; its cost then enters the profitability of
-- that service. Without it, the unit cost stays entered by hand. Replayable: every statement can run twice.
ALTER TABLE `fin_business_document_lines` ADD COLUMN IF NOT EXISTS `serviceProfileId` VARCHAR(191) NULL;
CREATE INDEX IF NOT EXISTS `fin_business_document_lines_serviceProfileId_idx` ON `fin_business_document_lines`(`serviceProfileId`);
ALTER TABLE `fin_business_document_lines` ADD CONSTRAINT `fin_business_document_lines_serviceProfileId_fkey` FOREIGN KEY IF NOT EXISTS (`serviceProfileId`) REFERENCES `fin_business_service_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
