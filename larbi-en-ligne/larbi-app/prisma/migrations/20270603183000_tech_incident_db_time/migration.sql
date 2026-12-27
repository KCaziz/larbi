-- 2026-12-27: the time a slow answer spent in the database (queries counted and summed).
ALTER TABLE `tech_incidents` ADD COLUMN IF NOT EXISTS `dbMs` INTEGER NULL;
ALTER TABLE `tech_incidents` ADD COLUMN IF NOT EXISTS `dbQueries` INTEGER NULL;
