-- SRV-0165 (24/12): versioned feature flags per module and public, with their history.
CREATE TABLE `fin_feature_flags` (
    `id` VARCHAR(191) NOT NULL,
    `module` VARCHAR(40) NOT NULL,
    `publicKey` VARCHAR(10) NOT NULL DEFAULT '*',
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `note` VARCHAR(300) NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fin_feature_flags_module_publicKey_key`(`module`, `publicKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_feature_flag_changes` (
    `id` VARCHAR(191) NOT NULL,
    `flagId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `enabled` BOOLEAN NOT NULL,
    `note` VARCHAR(300) NULL,
    `changedById` VARCHAR(191) NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_feature_flag_changes_flagId_version_idx`(`flagId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_feature_flag_changes` ADD CONSTRAINT `fin_feature_flag_changes_flagId_fkey` FOREIGN KEY (`flagId`) REFERENCES `fin_feature_flags`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
