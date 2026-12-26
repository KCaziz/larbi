-- R61-23 (2026-12-26): an indirect guarantee and the place of presentation of a guarantee and of its call (GRE-F005, GRE-F009, GAP-F002).
ALTER TABLE `fin_trade_guarantees` ADD COLUMN `indirect` BOOLEAN NOT NULL DEFAULT false, ADD COLUMN `presentationPlace` VARCHAR(120) NULL;
ALTER TABLE `fin_trade_guarantee_calls` ADD COLUMN `place` VARCHAR(120) NULL;
