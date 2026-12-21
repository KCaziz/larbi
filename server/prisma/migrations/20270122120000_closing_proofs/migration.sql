-- CreateTable
CREATE TABLE `fin_closing_proofs` (
    `id` VARCHAR(191) NOT NULL,
    `fileId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(8) NOT NULL,
    `label` VARCHAR(160) NOT NULL,
    `vaultDocId` VARCHAR(191) NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `side` VARCHAR(4) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_closing_proofs_fileId_idx`(`fileId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_closing_proofs` ADD CONSTRAINT `fin_closing_proofs_fileId_fkey` FOREIGN KEY (`fileId`) REFERENCES `fin_closing_files`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
