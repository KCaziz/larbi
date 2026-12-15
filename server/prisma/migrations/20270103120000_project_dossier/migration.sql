-- R45-C (2026-12-15): the project file (model GP01 to GP12, mode, tools in their order of priority, SWOT, SMART, BMC, chronogram).
ALTER TABLE `fin_business_projects` ADD COLUMN IF NOT EXISTS `dossier` JSON NULL;
