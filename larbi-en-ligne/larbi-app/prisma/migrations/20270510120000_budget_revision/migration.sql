-- Point 18: a budget revision is proposed, then approved by another person; `amount` changes only on approval.
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `revisionAmount` DOUBLE NULL;
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `revisionById` VARCHAR(191) NULL;
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `revisionAt` DATETIME(3) NULL;
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `approvedById` VARCHAR(191) NULL;
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `approvedAt` DATETIME(3) NULL;
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `selfApproved` BOOLEAN NOT NULL DEFAULT false;
