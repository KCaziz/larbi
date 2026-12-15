-- R45: per operation, the country of origin apart from the provenance, the agreement claimed and the tariff code.
ALTER TABLE `fin_business_operations` ADD COLUMN IF NOT EXISTS `originCountry` CHAR(2) NULL;
ALTER TABLE `fin_business_operations` ADD COLUMN IF NOT EXISTS `agreement` VARCHAR(12) NULL;
ALTER TABLE `fin_business_operations` ADD COLUMN IF NOT EXISTS `tariffCode` VARCHAR(16) NULL;
