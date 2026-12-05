-- R33 (2026-12-05): the choice made for a negative balance left from the period before.
ALTER TABLE `users` ADD COLUMN `finCarryChoices` JSON NULL;
UPDATE `users` SET `finCarryChoices` = '{}';
ALTER TABLE `users` MODIFY `finCarryChoices` JSON NOT NULL DEFAULT '{}';
