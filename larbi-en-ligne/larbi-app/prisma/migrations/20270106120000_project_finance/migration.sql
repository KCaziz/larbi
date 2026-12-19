-- test.txt B5 (2026-12-16): the project's financial integration — the rest to do not yet committed (« coût final
-- estimé = réalisé + engagé restant + reste à faire non engagé ») and its analytic key, a cost centre of the
-- organisation, through which invoices and their payments are tied to the project.
ALTER TABLE `fin_business_projects` ADD COLUMN IF NOT EXISTS `remainingToDo` DOUBLE NULL;
ALTER TABLE `fin_business_projects` ADD COLUMN IF NOT EXISTS `costCenterId` VARCHAR(191) NULL;
ALTER TABLE `fin_business_projects` ADD INDEX IF NOT EXISTS `fin_business_projects_costCenterId_idx` (`costCenterId`);
ALTER TABLE `fin_business_projects` ADD CONSTRAINT `fin_business_projects_costCenterId_fkey` FOREIGN KEY IF NOT EXISTS (`costCenterId`) REFERENCES `fin_business_cost_centers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `fin_business_projects` ADD CONSTRAINT IF NOT EXISTS `chk_project_remaining` CHECK (`remainingToDo` IS NULL OR `remainingToDo` >= 0);
