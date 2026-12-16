-- test.txt B6, GP-T08 (2026-12-16): « hypothèse invalidée, jalon bloqué ; décision et preuve enregistrées » — a
-- milestone of a project may rest on a hypothesis of the validation workshop; once that hypothesis is invalidated
-- (its result written), the milestone can be neither declared done nor accepted.
ALTER TABLE `fin_business_project_milestones` ADD COLUMN IF NOT EXISTS `hypothesisId` VARCHAR(191) NULL;
ALTER TABLE `fin_business_project_milestones` ADD INDEX IF NOT EXISTS `fin_business_project_milestones_hypothesisId_idx` (`hypothesisId`);
ALTER TABLE `fin_business_project_milestones` ADD CONSTRAINT `fin_business_project_milestones_hypothesisId_fkey` FOREIGN KEY IF NOT EXISTS (`hypothesisId`) REFERENCES `fin_business_hypotheses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
