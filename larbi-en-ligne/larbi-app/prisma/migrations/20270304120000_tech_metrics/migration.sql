-- R60-7 (SRV-0022, 0069, 0158, 0207): the answers of the API counted by hour and by route (masked), without personal data.
-- Replayable: every statement can run twice.
CREATE TABLE IF NOT EXISTS `tech_metric_hours` (
    `id` VARCHAR(191) NOT NULL,
    `hour` DATETIME(3) NOT NULL,
    `method` VARCHAR(8) NOT NULL,
    `route` VARCHAR(191) NOT NULL,
    `count` INTEGER NOT NULL DEFAULT 0,
    `errors5xx` INTEGER NOT NULL DEFAULT 0,
    `errors4xx` INTEGER NOT NULL DEFAULT 0,
    `sumMs` INTEGER NOT NULL DEFAULT 0,
    `maxMs` INTEGER NOT NULL DEFAULT 0,
    `under100` INTEGER NOT NULL DEFAULT 0,
    `under300` INTEGER NOT NULL DEFAULT 0,
    `under1000` INTEGER NOT NULL DEFAULT 0,
    `under2000` INTEGER NOT NULL DEFAULT 0,
    `over2000` INTEGER NOT NULL DEFAULT 0,

    INDEX `tech_metric_hours_hour_idx`(`hour`),
    UNIQUE INDEX `tech_metric_hours_hour_method_route_key`(`hour`, `method`, `route`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
