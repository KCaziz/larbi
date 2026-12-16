-- test.txt B5 (2026-12-16): « associer factures, paiements, commandes et écritures validées au projet ».
-- A purchase order and a ledger entry may name the project they serve (invoices already do, through the cost centre).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_business_purchase_orders' AND COLUMN_NAME = 'projectId');
SET @s := IF(@c = 0, 'ALTER TABLE `fin_business_purchase_orders` ADD COLUMN `projectId` VARCHAR(191) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_business_purchase_orders' AND INDEX_NAME = 'fin_business_purchase_orders_projectId_idx');
SET @s := IF(@c = 0, 'CREATE INDEX `fin_business_purchase_orders_projectId_idx` ON `fin_business_purchase_orders`(`projectId`)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_business_purchase_orders' AND CONSTRAINT_NAME = 'fin_business_purchase_orders_projectId_fkey');
SET @s := IF(@c = 0, 'ALTER TABLE `fin_business_purchase_orders` ADD CONSTRAINT `fin_business_purchase_orders_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_ledger_entries' AND COLUMN_NAME = 'projectId');
SET @s := IF(@c = 0, 'ALTER TABLE `fin_ledger_entries` ADD COLUMN `projectId` VARCHAR(191) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_ledger_entries' AND INDEX_NAME = 'fin_ledger_entries_projectId_idx');
SET @s := IF(@c = 0, 'CREATE INDEX `fin_ledger_entries_projectId_idx` ON `fin_ledger_entries`(`projectId`)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fin_ledger_entries' AND CONSTRAINT_NAME = 'fin_ledger_entries_projectId_fkey');
SET @s := IF(@c = 0, 'ALTER TABLE `fin_ledger_entries` ADD CONSTRAINT `fin_ledger_entries_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
