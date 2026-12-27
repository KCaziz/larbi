-- DATA-14, DATA-15, DATA-17, SOC-F021 (2026-12-23): the owner and the validator of a work package or a task are members
-- of the organisation (the name stays for an outside person); a task is linked to one activity of the chronogram.
ALTER TABLE `fin_project_work_packages` ADD COLUMN `ownerId` VARCHAR(191) NULL;
ALTER TABLE `fin_project_tasks` ADD COLUMN `ownerId` VARCHAR(191) NULL;
ALTER TABLE `fin_project_tasks` ADD COLUMN `validatorId` VARCHAR(191) NULL;
ALTER TABLE `fin_project_tasks` ADD COLUMN `activityId` VARCHAR(40) NULL;
