-- TST-00120 (2026-12-24): the manager validates a forecast (scenario); the version validated is kept, a later change makes it stale.
ALTER TABLE `fin_business_model_scenarios` ADD COLUMN `validatedAt` DATETIME(3) NULL, ADD COLUMN `validatedById` VARCHAR(191) NULL, ADD COLUMN `validatedVersion` INTEGER NULL;
