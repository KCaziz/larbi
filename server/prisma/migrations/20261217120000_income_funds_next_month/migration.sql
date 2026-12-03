-- R28 (2026-12-03, le client): « les ressources en fin de période donnent un
-- doublon » — a salary paid on the 27th is in the balance at the start of the
-- next month AND counted again as expected at the end of that month. A monthly
-- income paid from the 20th on funds the next month: the budget counts it in
-- the month it is meant for. The person can change it on each recurrence.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_recurrences` ADD COLUMN IF NOT EXISTS `fundsNextMonth` BOOLEAN NOT NULL DEFAULT false;
UPDATE `fin_recurrences` SET `fundsNextMonth` = true
WHERE `kind` = 'income' AND `frequency` = 'mensuel' AND DAYOFMONTH(`nextDate`) >= 20 AND `fundsNextMonth` = false
  AND `updatedAt` < '2026-12-17';
