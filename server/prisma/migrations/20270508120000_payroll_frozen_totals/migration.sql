-- MES-0554: totals frozen at validation.
ALTER TABLE `fin_payroll_runs` ADD COLUMN IF NOT EXISTS `frozenTotals` JSON NULL;
