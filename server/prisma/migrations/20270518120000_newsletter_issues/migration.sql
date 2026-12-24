-- SRV-0016, 0038, 0150, 0188 (24/12): the frozen, approved and sent editions of the newsletter.
CREATE TABLE `newsletter_issues` (
    `id` VARCHAR(191) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'draft',
    `messages` JSON NOT NULL,
    `articles` JSON NOT NULL,
    `fingerprint` CHAR(64) NOT NULL,
    `preparedById` VARCHAR(191) NOT NULL,
    `preparedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `sentAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,

    INDEX `newsletter_issues_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `newsletter_deliveries` (
    `id` VARCHAR(191) NOT NULL,
    `issueId` VARCHAR(191) NOT NULL,
    `subscriberId` VARCHAR(191) NOT NULL,
    `sentAt` DATETIME(3) NULL,
    `error` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `newsletter_deliveries_issueId_subscriberId_key`(`issueId`, `subscriberId`),
    INDEX `newsletter_deliveries_subscriberId_fkey`(`subscriberId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `newsletter_deliveries` ADD CONSTRAINT `newsletter_deliveries_issueId_fkey` FOREIGN KEY (`issueId`) REFERENCES `newsletter_issues`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `newsletter_deliveries` ADD CONSTRAINT `newsletter_deliveries_subscriberId_fkey` FOREIGN KEY (`subscriberId`) REFERENCES `newsletter_subscribers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
