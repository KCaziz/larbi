-- 2026-12-12 (the client): « nom, prénom » for every account; for a professional account, before it
-- reaches its space, its company (if created), NIF, NIS, social security number, trade register and legal
-- form. And a fourth space, the accounting firms' (« un espace dédié pour les comptables et les experts
-- comptables pour traiter leurs clients »), opened at registration.

-- First and last name. `name` stays the name shown everywhere (« Prénom Nom »).
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `firstName` VARCHAR(60) NULL;
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `lastName` VARCHAR(60) NULL;

-- The professional identity of an account: one row per account, erased with it.
CREATE TABLE IF NOT EXISTS `user_pro_identities` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `companyCreated` BOOLEAN NOT NULL DEFAULT false,
    `companyName` VARCHAR(160) NULL,
    `legalForm` VARCHAR(4) NULL,
    `taxId` VARCHAR(40) NULL,
    `statisticalId` VARCHAR(40) NULL,
    `socialSecurityNumber` VARCHAR(40) NULL,
    `tradeRegister` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_pro_identities_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `user_pro_identities` DROP FOREIGN KEY IF EXISTS `user_pro_identities_userId_fkey`;
ALTER TABLE `user_pro_identities` ADD CONSTRAINT `user_pro_identities_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- The accounting firms' space, and the account type that opens it.
INSERT IGNORE INTO `account_types` (`id`, `slug`, `label`, `isActive`, `order`, `space`, `createdAt`, `updatedAt`) VALUES
  ('a0000000-0000-4000-8000-000000000201', 'comptable', 'Comptable / expert-comptable', true, 30, 'cabinet', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
