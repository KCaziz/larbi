-- test.txt V2-O and V2-P (2026-12-23): the residual rating of a risk, its mandatory control, and the alert settings of a project.
ALTER TABLE `fin_business_project_risks` ADD COLUMN `residualProbability` INTEGER NULL, ADD COLUMN `residualImpact` INTEGER NULL, ADD COLUMN `blocker` BOOLEAN NOT NULL DEFAULT false, ADD COLUMN `evidence` VARCHAR(300) NULL;
ALTER TABLE `fin_business_projects` ADD COLUMN `alertConfig` JSON NULL;
