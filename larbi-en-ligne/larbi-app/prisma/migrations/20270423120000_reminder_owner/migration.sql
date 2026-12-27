-- TST-00054 (2026-12-24): a reminder of an unpaid invoice can be entrusted to a member of the organisation.
ALTER TABLE `fin_business_reminders` ADD COLUMN `ownerUserId` VARCHAR(191) NULL;
