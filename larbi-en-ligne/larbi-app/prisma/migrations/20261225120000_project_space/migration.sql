-- R42 (2026-12-09): the project management, its own space for every public (ECR-0177 to ECR-0182).
-- A project has the type of its public, a code, its client, a start, a reference budget approved by a manager,
-- and (by public) the revenue expected from its client or the yearly gain expected from an investment.
ALTER TABLE `fin_business_projects` ADD COLUMN `kind` VARCHAR(24) NULL,
    ADD COLUMN `code` VARCHAR(40) NULL,
    ADD COLUMN `clientName` VARCHAR(160) NULL,
    ADD COLUMN `expectedRevenue` DOUBLE NULL,
    ADD COLUMN `annualGain` DOUBLE NULL,
    ADD COLUMN `startAt` DATETIME(3) NULL,
    ADD COLUMN `budgetApprovedAt` DATETIME(3) NULL,
    ADD COLUMN `budgetApprovedById` VARCHAR(191) NULL;

-- ECR-0181: a cost is committed (an order, a contract), then invoiced; paid is its date of payment. The states stay apart.
ALTER TABLE `fin_business_project_expenses` ADD COLUMN `stage` VARCHAR(10) NOT NULL DEFAULT 'invoiced';

ALTER TABLE `fin_business_projects` ADD CONSTRAINT `chk_business_project_space` CHECK ((`expectedRevenue` IS NULL OR `expectedRevenue` >= 0) AND (`annualGain` IS NULL OR `annualGain` >= 0) AND (`budgetApprovedAt` IS NULL) = (`budgetApprovedById` IS NULL) AND (`startAt` IS NULL OR `targetAt` IS NULL OR `targetAt` >= `startAt`));
ALTER TABLE `fin_business_project_expenses` ADD CONSTRAINT `chk_business_project_expense_stage` CHECK (`stage` IN ('committed', 'invoiced') AND (`stage` = 'invoiced' OR `paidAt` IS NULL));
ALTER TABLE `fin_business_projects` ADD CONSTRAINT `chk_business_project_kind` CHECK (`kind` IS NULL OR `kind` IN ('mission', 'equipement', 'cabinet', 'prestation', 'commande', 'prototype', 'marche', 'creation', 'produit', 'lancement', 'levee', 'local', 'gamme', 'investissement', 'client', 'organisation', 'machine', 'capacite', 'qualite', 'entrepot', 'vehicule', 'export', 'logistique', 'certification', 'construction', 'immobilier', 'agriculture', 'commerce', 'industrie', 'services', 'autre'));
