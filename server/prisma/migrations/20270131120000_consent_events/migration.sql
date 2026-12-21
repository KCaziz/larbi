-- CreateTable
CREATE TABLE `consent_events` (
    `id` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(20) NOT NULL,
    `subjectId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `locale` VARCHAR(5) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `consent_events_channel_subjectId_createdAt_idx`(`channel`, `subjectId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddCheck
ALTER TABLE `consent_events` ADD CONSTRAINT `chk_consent_event_kind` CHECK (`kind` IN ('requested', 'given', 'withdrawn'));
ALTER TABLE `consent_events` ADD CONSTRAINT `chk_consent_event_channel` CHECK (`channel` IN ('newsletter', 'regwatch'));
