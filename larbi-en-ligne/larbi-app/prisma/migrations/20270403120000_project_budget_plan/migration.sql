-- test.txt V2-M (2026-12-23): the budget plan of a project (lines by lot, period and nature, scenarios, owner flows).
ALTER TABLE `fin_business_projects` ADD COLUMN `budgetPlan` JSON NULL;
