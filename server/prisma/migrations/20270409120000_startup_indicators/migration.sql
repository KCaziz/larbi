-- QUESTIONS_AU_CLIENT points 10 and 11 (validated 2026-12-22): the stage a startup declares, and the day a contact was recorded as a prospect.
ALTER TABLE `fin_businesses` ADD COLUMN `startupStage` VARCHAR(20) NULL;
ALTER TABLE `fin_business_contacts` ADD COLUMN `prospectAt` DATETIME(3) NULL;
