-- AlterTable
ALTER TABLE `media` ADD COLUMN `dataRoomDocId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `fin_business_round_scenarios` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `preMoney` DOUBLE NOT NULL,
    `amount` DOUBLE NOT NULL,
    `optionPool` DOUBLE NOT NULL DEFAULT 0,
    `dilutionCap` DOUBLE NULL,
    `note` VARCHAR(300) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_round_scenarios_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_data_room_docs` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `category` VARCHAR(14) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `confidential` BOOLEAN NOT NULL DEFAULT false,
    `status` VARCHAR(10) NOT NULL DEFAULT 'depose',
    `version` INTEGER NOT NULL DEFAULT 0,
    `checkedAt` DATETIME(3) NULL,
    `checkedById` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_data_room_docs_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_data_room_versions` (
    `id` VARCHAR(191) NOT NULL,
    `docId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `uploadedById` VARCHAR(191) NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_data_room_versions_docId_version_key`(`docId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_investor_packs` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `recipient` VARCHAR(160) NOT NULL,
    `periodFrom` DATETIME(3) NOT NULL,
    `periodTo` DATETIME(3) NOT NULL,
    `content` JSON NOT NULL,
    `documentIds` JSON NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `consentAt` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_business_investor_packs_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `fin_business_investor_packs_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_investor_pack_accesses` (
    `id` VARCHAR(191) NOT NULL,
    `packId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(6) NOT NULL,
    `docId` VARCHAR(191) NULL,
    `accessedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_investor_pack_accesses_packId_idx`(`packId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `media_dataRoomDocId_key` ON `media`(`dataRoomDocId`);

-- AddForeignKey
ALTER TABLE `media` ADD CONSTRAINT `media_dataRoomDocId_fkey` FOREIGN KEY (`dataRoomDocId`) REFERENCES `fin_business_data_room_docs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_round_scenarios` ADD CONSTRAINT `fin_business_round_scenarios_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_data_room_docs` ADD CONSTRAINT `fin_business_data_room_docs_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_data_room_versions` ADD CONSTRAINT `fin_business_data_room_versions_docId_fkey` FOREIGN KEY (`docId`) REFERENCES `fin_business_data_room_docs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_investor_packs` ADD CONSTRAINT `fin_business_investor_packs_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_investor_pack_accesses` ADD CONSTRAINT `fin_business_investor_pack_accesses_packId_fkey` FOREIGN KEY (`packId`) REFERENCES `fin_business_investor_packs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- CHECK: closed lists and bounds.
ALTER TABLE `fin_business_round_scenarios` ADD CONSTRAINT `fin_business_round_scenarios_check` CHECK (`amount` > 0 AND `optionPool` >= 0 AND `optionPool` <= 0.5 AND (`dilutionCap` IS NULL OR (`dilutionCap` > 0 AND `dilutionCap` <= 1)));
ALTER TABLE `fin_business_data_room_docs` ADD CONSTRAINT `fin_business_data_room_docs_check` CHECK (`category` IN ('statuts', 'registre', 'pacte', 'comptes', 'previsionnel', 'captable', 'contrats', 'propriete', 'equipe', 'autre') AND `status` IN ('depose', 'controle') AND `version` >= 0);
ALTER TABLE `fin_business_investor_pack_accesses` ADD CONSTRAINT `fin_business_investor_pack_accesses_kind_check` CHECK (`kind` IN ('vue', 'piece'));
