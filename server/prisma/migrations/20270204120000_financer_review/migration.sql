-- R57-3 (ECR-0134, 0135): the financer ranks a file and annotates its figures.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_partner_requests` ADD COLUMN IF NOT EXISTS `ranking` VARCHAR(12) NULL;

CREATE TABLE IF NOT EXISTS `fin_partner_annotations` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `target` VARCHAR(40) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_partner_annotations_requestId_idx`(`requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_partner_annotations` DROP FOREIGN KEY IF EXISTS `fin_partner_annotations_requestId_fkey`;
ALTER TABLE `fin_partner_annotations` ADD CONSTRAINT `fin_partner_annotations_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `fin_partner_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
