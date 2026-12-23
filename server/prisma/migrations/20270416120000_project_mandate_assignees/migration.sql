-- DATA-48 (2026-12-23): the collaborators of the firm a project mandate is assigned to; null = every member of the firm.
ALTER TABLE `fin_project_firm_mandates` ADD COLUMN `assignees` JSON NULL;
