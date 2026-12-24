-- R60-69 (24/12): the spaces and solutions opened beyond the account type (invitation, premium).
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `grantedSpaces` JSON NULL;
