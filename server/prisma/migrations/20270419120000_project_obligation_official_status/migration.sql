-- DATA-47 (2026-12-23): the official status of a project obligation (filed, accepted, rejected) and its proof, apart from
-- the internal state of the follow-up.
ALTER TABLE `fin_project_obligations` ADD COLUMN `officialStatus` VARCHAR(12) NULL;
ALTER TABLE `fin_project_obligations` ADD COLUMN `officialRef` VARCHAR(200) NULL;
ALTER TABLE `fin_project_obligations` ADD COLUMN `officialAt` DATETIME(3) NULL;
