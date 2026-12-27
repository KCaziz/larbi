-- SOC-F036, MOD14 (2026-12-23): the approval of a change by the project's mode: the holder (essentiel), a delegation by
-- amount and delay (structure), a committee of several approvers (avance); each approval is kept on the request.
ALTER TABLE `fin_business_projects` ADD COLUMN `delegation` JSON NULL;
ALTER TABLE `fin_project_changes` ADD COLUMN `approvals` JSON NULL;
