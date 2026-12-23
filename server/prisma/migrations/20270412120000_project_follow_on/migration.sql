-- GP03-F008, GP04-F007, GP06-F008, GP07-F008 (2026-12-23): the project a project follows on from.
ALTER TABLE `fin_business_projects` ADD COLUMN `originProjectId` VARCHAR(36) NULL;
CREATE INDEX `fin_business_projects_originProjectId_idx` ON `fin_business_projects`(`originProjectId`);
