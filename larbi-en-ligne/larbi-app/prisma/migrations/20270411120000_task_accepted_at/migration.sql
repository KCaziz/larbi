-- QUESTIONS_AU_CLIENT points 12 and 13 on a project: the day a task was accepted, to count its points in its sprint.
ALTER TABLE `fin_project_tasks` ADD COLUMN `acceptedAt` DATETIME(3) NULL;
