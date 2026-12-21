-- R57-6 (ECR-0348): the snapshot of a month, taken when it is closed.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_ledger_periods` ADD COLUMN IF NOT EXISTS `snapshot` JSON NULL;
ALTER TABLE `fin_ledger_periods` ADD COLUMN IF NOT EXISTS `snapshotHash` VARCHAR(64) NULL;
ALTER TABLE `fin_ledger_periods` ADD COLUMN IF NOT EXISTS `snapshotVersion` INTEGER NOT NULL DEFAULT 0;
