-- test.txt V2-B (GP-F, jalons J0 à J6, LAT1, LAT2): the life cycle of a project.
ALTER TABLE `fin_business_projects`
  ADD COLUMN `phase` VARCHAR(12) NOT NULL DEFAULT 'draft',
  ADD COLUMN `phaseBefore` VARCHAR(12) NULL,
  ADD COLUMN `phaseNote` VARCHAR(300) NULL,
  ADD COLUMN `phaseAt` DATETIME(3) NULL;

-- The projects that already exist keep the place they were in.
UPDATE `fin_business_projects` SET `phase` = 'running' WHERE `status` = 'active';
UPDATE `fin_business_projects` SET `phase` = 'closed' WHERE `status` = 'done';
UPDATE `fin_business_projects` SET `phase` = 'abandoned' WHERE `status` = 'cancelled';
