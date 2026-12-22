-- test.txt V2-J, models GP03 to GP10 (2026-12-23): what the project of each model records (its sections), one JSON file.
ALTER TABLE `fin_business_projects` ADD COLUMN `modelFile` JSON NULL;
