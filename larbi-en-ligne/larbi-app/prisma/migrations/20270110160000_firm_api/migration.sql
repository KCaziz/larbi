-- complement 3, espace cabinet partie 06: API tokens of a firm's members, webhooks and their deliveries.
CREATE TABLE IF NOT EXISTS `fin_firm_api_tokens` (
  `id` VARCHAR(191) NOT NULL,
  `spaceId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `prefix` VARCHAR(12) NOT NULL,
  `tokenHash` VARCHAR(64) NOT NULL,
  `scopes` JSON NOT NULL,
  `expiresAt` DATETIME(3) NULL,
  `revokedAt` DATETIME(3) NULL,
  `lastUsedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_firm_api_tokens_tokenHash_key`(`tokenHash`),
  INDEX `fin_firm_api_tokens_spaceId_idx`(`spaceId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_firm_api_tokens_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fin_firm_api_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_firm_webhooks` (
  `id` VARCHAR(191) NOT NULL,
  `spaceId` VARCHAR(191) NOT NULL,
  `url` VARCHAR(500) NOT NULL,
  `secret` VARCHAR(80) NOT NULL,
  `events` JSON NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_firm_webhooks_spaceId_idx`(`spaceId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_firm_webhooks_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_firm_webhook_deliveries` (
  `id` VARCHAR(191) NOT NULL,
  `webhookId` VARCHAR(191) NOT NULL,
  `eventId` VARCHAR(191) NOT NULL,
  `event` VARCHAR(40) NOT NULL,
  `businessId` VARCHAR(191) NULL,
  `payload` JSON NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'pending',
  `httpStatus` INTEGER NULL,
  `error` VARCHAR(300) NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `deliveredAt` DATETIME(3) NULL,
  UNIQUE INDEX `fin_firm_webhook_deliveries_webhookId_eventId_key`(`webhookId`, `eventId`),
  INDEX `fin_firm_webhook_deliveries_webhookId_createdAt_idx`(`webhookId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_firm_delivery_status` CHECK (`status` IN ('pending', 'ok', 'failed')),
  CONSTRAINT `fin_firm_webhook_deliveries_webhookId_fkey` FOREIGN KEY (`webhookId`) REFERENCES `fin_firm_webhooks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Entries received from a firm's software arrive as drafts, to validate.
ALTER TABLE `fin_ledger_entries` DROP CONSTRAINT IF EXISTS `chk_ledger_source`;
ALTER TABLE `fin_ledger_entries` ADD CONSTRAINT `chk_ledger_source` CHECK (`source` IN ('manual', 'auto', 'import', 'api'));
