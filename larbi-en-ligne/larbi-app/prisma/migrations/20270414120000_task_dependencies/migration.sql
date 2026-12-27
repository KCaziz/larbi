-- 2026-12-23 (GP-F09): the tasks a task waits for, and its place in the board (reordering).
ALTER TABLE `fin_project_tasks`
    ADD COLUMN `dependsOn` JSON NULL,
    ADD COLUMN `position` INTEGER NOT NULL DEFAULT 0;
