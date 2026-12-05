-- R32-08 (2026-12-05): the scan of a recorded invoice or purchase, attached to it.
ALTER TABLE `media` ADD COLUMN `businessDocumentId` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `media_businessDocumentId_key` ON `media`(`businessDocumentId`);
ALTER TABLE `media` ADD CONSTRAINT `media_businessDocumentId_fkey`
  FOREIGN KEY (`businessDocumentId`) REFERENCES `fin_business_documents`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
