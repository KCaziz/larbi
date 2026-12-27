-- R60-3 (ECR-0136): an answer to a financer may carry one document of the organisation's vault, shared by that act.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_partner_messages` ADD COLUMN IF NOT EXISTS `vaultDocId` VARCHAR(191) NULL;
