-- test.txt GP01-F002 (2026-12-23): the missions of an auto-entrepreneur's project (offer and quote), never revenue.
ALTER TABLE `fin_business_projects` ADD COLUMN `missions` JSON NULL;
