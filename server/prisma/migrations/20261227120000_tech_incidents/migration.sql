-- 2026-12-10 (« une erreur est survenue », lenteurs en ligne): the technical incidents — the server's errors, the
-- slow answers and the errors a browser met — kept 30 days for the administration. No personal data: the route
-- with its identifiers masked, the status, the duration, a short technical message and a reference.
CREATE TABLE `tech_incidents` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `method` VARCHAR(8) NOT NULL,
    `route` VARCHAR(191) NOT NULL,
    `status` INTEGER NULL,
    `durationMs` INTEGER NULL,
    `message` VARCHAR(300) NULL,
    `reference` VARCHAR(16) NULL,
    `page` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `tech_incidents_createdAt_idx`(`createdAt`),
    INDEX `tech_incidents_kind_createdAt_idx`(`kind`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `tech_incidents` ADD CONSTRAINT `chk_tech_incident_kind` CHECK (`kind` IN ('server', 'slow', 'client', 'network'));
