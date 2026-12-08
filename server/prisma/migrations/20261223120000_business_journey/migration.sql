-- R22-03 (2026-12-08): the journey of each professional public (tab 09_PARCOURS), its steps ticked.
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `journeySteps` JSON NULL;
