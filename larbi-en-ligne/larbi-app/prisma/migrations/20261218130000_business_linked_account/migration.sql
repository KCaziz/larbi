-- R32-09 (2026-12-05): the personal account where an organisation's invoice payments become movements.
ALTER TABLE `fin_businesses` ADD COLUMN `linkedAccountId` VARCHAR(191) NULL;
CREATE INDEX `fin_businesses_linkedAccountId_idx` ON `fin_businesses`(`linkedAccountId`);
ALTER TABLE `fin_businesses` ADD CONSTRAINT `fin_businesses_linkedAccountId_fkey`
  FOREIGN KEY (`linkedAccountId`) REFERENCES `fin_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
