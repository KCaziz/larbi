-- complement 3, espace cabinet: two-factor sign-in (one-time codes, RFC 6238). A firm may require it of all its
-- members: without it, the firm's space stays closed to them.
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `mfaSecret` VARCHAR(64) NULL;
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `mfaPendingSecret` VARCHAR(64) NULL;
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `mfaEnabledAt` DATETIME(3) NULL;
ALTER TABLE `fin_partner_spaces` ADD COLUMN IF NOT EXISTS `requireMfa` BOOLEAN NOT NULL DEFAULT false;
