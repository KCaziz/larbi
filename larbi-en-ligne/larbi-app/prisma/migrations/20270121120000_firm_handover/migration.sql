-- CreateTable
CREATE TABLE `fin_firm_handovers` (
    `id` VARCHAR(191) NOT NULL,
    `mandateId` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `note` VARCHAR(300) NULL,
    `sha256` CHAR(64) NOT NULL,
    `counts` JSON NOT NULL,
    `content` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_firm_handovers_mandateId_key`(`mandateId`),
    INDEX `fin_firm_handovers_businessId_idx`(`businessId`),
    INDEX `fin_firm_handovers_spaceId_idx`(`spaceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_firm_handovers` ADD CONSTRAINT `fin_firm_handovers_mandateId_fkey` FOREIGN KEY (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
