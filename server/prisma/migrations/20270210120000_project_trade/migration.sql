-- test.txt V2-J, models GP11 (import) and GP12 (export) (2026-12-23): the operations a project follows, and its trade file.
ALTER TABLE `fin_business_projects` ADD COLUMN `tradeFile` JSON NULL;
ALTER TABLE `fin_business_operations` ADD COLUMN `projectId` VARCHAR(191) NULL;
CREATE INDEX `fin_business_operations_projectId_idx` ON `fin_business_operations`(`projectId`);
ALTER TABLE `fin_business_operations` ADD CONSTRAINT `fin_business_operations_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
