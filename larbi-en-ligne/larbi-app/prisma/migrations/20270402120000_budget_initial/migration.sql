-- R61-7 (MES-0018, MES-0073, MES-0380, MES-0391): the amount a budget line was first set to, kept when it is revised.
-- Replayable: every statement can run twice. A line set once (version 1) starts at its own amount; a line already revised
-- before this column existed has no known initial amount and stays empty: the variation is then « not computable », never 0.
ALTER TABLE `fin_business_budgets` ADD COLUMN IF NOT EXISTS `initialAmount` DOUBLE NULL;
UPDATE `fin_business_budgets` SET `initialAmount` = `amount` WHERE `initialAmount` IS NULL AND `version` = 1;
