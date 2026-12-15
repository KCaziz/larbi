-- R45-B (2026-12-15): the activity profile given at registration, for each public of the référentiel.
ALTER TABLE `user_pro_identities` ADD COLUMN IF NOT EXISTS `profile` JSON NULL;
