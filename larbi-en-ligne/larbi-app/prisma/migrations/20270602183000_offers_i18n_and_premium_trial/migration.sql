-- 27/12 (session 2): payment offers in three languages, and the free trial given at registration.
ALTER TABLE `payment_offers` ADD COLUMN IF NOT EXISTS `nameEn` VARCHAR(120) NULL, ADD COLUMN IF NOT EXISTS `nameAr` VARCHAR(120) NULL, ADD COLUMN IF NOT EXISTS `descriptionEn` TEXT NULL, ADD COLUMN IF NOT EXISTS `descriptionAr` TEXT NULL;
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `trialEndsAt` DATETIME(3) NULL;
