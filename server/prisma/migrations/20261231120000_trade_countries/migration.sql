-- R45-A (2026-12-14): the register of countries for international trade (FATF, EU, agreements of Algeria) and the
-- history of its changes. The register is filled from constants/tradeCountries.js the first time it is read.
CREATE TABLE IF NOT EXISTS `trade_countries` (
    `iso` CHAR(2) NOT NULL,
    `nameFr` VARCHAR(120) NULL,
    `nameEn` VARCHAR(120) NULL,
    `nameAr` VARCHAR(120) NULL,
    `fatf` VARCHAR(12) NOT NULL DEFAULT 'none',
    `fatfMeasure` VARCHAR(16) NULL,
    `euListed` BOOLEAN NOT NULL DEFAULT false,
    `euSection` VARCHAR(4) NULL,
    `euChange` VARCHAR(10) NOT NULL DEFAULT 'none',
    `euAgreement` BOOLEAN NOT NULL DEFAULT false,
    `gzale` BOOLEAN NOT NULL DEFAULT false,
    `bilateral` BOOLEAN NOT NULL DEFAULT false,
    `zlecafSigned` DATE NULL,
    `zlecafRatified` DATE NULL,
    `zlecafDgd` VARCHAR(12) NULL,
    `note` VARCHAR(500) NULL,
    `source` VARCHAR(300) NULL,
    `verifiedAt` DATE NULL,
    `updatedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`iso`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `trade_country_changes` (
    `id` VARCHAR(191) NOT NULL,
    `iso` CHAR(2) NOT NULL,
    `action` VARCHAR(10) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `decision` VARCHAR(300) NULL,
    `changedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `trade_country_changes_iso_createdAt_idx`(`iso`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
