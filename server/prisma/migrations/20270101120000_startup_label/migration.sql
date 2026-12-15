-- R45-E (2026-12-15): the « label Startup » of an organisation (day obtained, renewed) — exonerates the tax on the
-- result for 4 years (6 if renewed), the declarations staying due.
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `startupLabelAt` DATE NULL;
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `startupLabelRenewed` BOOLEAN NOT NULL DEFAULT false;
