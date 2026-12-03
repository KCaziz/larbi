-- R25-06 (2026-12-02): les demandes sur ses données (loi 18-07).
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `data_requests` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `message` TEXT NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'received',
    `answer` TEXT NULL,
    `answeredAt` DATETIME(3) NULL,
    `answeredById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `data_requests_reference_key`(`reference`),
    INDEX `data_requests_userId_idx`(`userId`),
    INDEX `data_requests_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `data_requests` DROP CONSTRAINT IF EXISTS `data_requests_kind_check`;
ALTER TABLE `data_requests` ADD CONSTRAINT `data_requests_kind_check` CHECK (`kind` IN ('acces', 'rectification', 'opposition', 'effacement', 'retrait', 'autre'));
ALTER TABLE `data_requests` DROP CONSTRAINT IF EXISTS `data_requests_status_check`;
ALTER TABLE `data_requests` ADD CONSTRAINT `data_requests_status_check` CHECK (`status` IN ('received', 'in_progress', 'answered', 'rejected'));
