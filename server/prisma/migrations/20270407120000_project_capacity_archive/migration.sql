-- test.txt V2-U and V2-V (2026-12-23): the capacity a manager declares per person, and the archive of a model migration.
ALTER TABLE `fin_business_projects` ADD COLUMN `capacity` JSON NULL, ADD COLUMN `modelArchive` JSON NULL;
