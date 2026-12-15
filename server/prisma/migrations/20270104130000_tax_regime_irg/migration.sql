-- R45: the real regime of a natural person (F03, IRG-BIC) next to the company one (F04, IBS).
ALTER TABLE `fin_businesses` DROP CONSTRAINT IF EXISTS `fin_businesses_tax_regime_check`;
ALTER TABLE `fin_businesses` ADD CONSTRAINT `fin_businesses_tax_regime_check` CHECK (`taxRegime` IS NULL OR `taxRegime` IN ('ifu', 'bnc', 'irg', 'reel'));
