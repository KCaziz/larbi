-- DATA-42 (2026-12-23): a review can name the change request it decides on.
ALTER TABLE `fin_project_reviews` ADD COLUMN `changeId` VARCHAR(36) NULL;
