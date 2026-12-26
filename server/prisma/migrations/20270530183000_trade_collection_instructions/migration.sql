-- R61-25 (2026-12-26): the instructions in case of refusal of a documentary collection and the credit insurance of a term (RDI-F003, RDE-F001, RDE-F004).
ALTER TABLE `fin_trade_instruments` ADD COLUMN `refusalInstructions` VARCHAR(300) NULL, ADD COLUMN `insuranceRef` VARCHAR(60) NULL;
