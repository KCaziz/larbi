-- SRV-0005, 0030, 0045, 0102, 0166 (24/12): the durable event queue, the organisations' webhooks and the automatic retries.
CREATE TABLE `fin_outbox_events` (
    `seq` INTEGER NOT NULL AUTO_INCREMENT,
    `eventId` VARCHAR(191) NOT NULL,
    `journalId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(60) NOT NULL,
    `aggregateType` VARCHAR(40) NOT NULL,
    `aggregateId` VARCHAR(191) NULL,
    `actorId` VARCHAR(191) NULL,
    `occurredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `publishedAt` DATETIME(3) NULL,

    UNIQUE INDEX `fin_outbox_events_eventId_key`(`eventId`),
    UNIQUE INDEX `fin_outbox_events_journalId_key`(`journalId`),
    INDEX `fin_outbox_events_publishedAt_seq_idx`(`publishedAt`, `seq`),
    INDEX `fin_outbox_events_businessId_seq_idx`(`businessId`, `seq`),
    INDEX `fin_outbox_events_businessId_aggregateType_aggregateId_seq_idx`(`businessId`, `aggregateType`, `aggregateId`, `seq`),
    PRIMARY KEY (`seq`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_business_webhooks` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `secret` VARCHAR(255) NOT NULL,
    `actions` JSON NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,

    INDEX `fin_business_webhooks_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_business_webhook_deliveries` (
    `id` VARCHAR(191) NOT NULL,
    `webhookId` VARCHAR(191) NOT NULL,
    `eventSeq` INTEGER NOT NULL,
    `eventId` VARCHAR(36) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'pending',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `httpStatus` INTEGER NULL,
    `error` VARCHAR(300) NULL,
    `nextAttemptAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deliveredAt` DATETIME(3) NULL,

    UNIQUE INDEX `fin_business_webhook_deliveries_webhookId_eventId_key`(`webhookId`, `eventId`),
    INDEX `fin_business_webhook_deliveries_status_nextAttemptAt_idx`(`status`, `nextAttemptAt`),
    INDEX `fin_business_webhook_deliveries_webhookId_eventSeq_idx`(`webhookId`, `eventSeq`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_firm_webhook_deliveries` ADD COLUMN `nextAttemptAt` DATETIME(3) NULL;

ALTER TABLE `fin_outbox_events` ADD CONSTRAINT `fin_outbox_events_journalId_fkey` FOREIGN KEY (`journalId`) REFERENCES `fin_organization_journal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_business_webhooks` ADD CONSTRAINT `fin_business_webhooks_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_business_webhook_deliveries` ADD CONSTRAINT `fin_business_webhook_deliveries_webhookId_fkey` FOREIGN KEY (`webhookId`) REFERENCES `fin_business_webhooks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
