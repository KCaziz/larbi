-- CAL-0487: the conditions of applicability of a regulatory rule.
ALTER TABLE `fin_reg_rules` ADD COLUMN `conditions` JSON NULL;
