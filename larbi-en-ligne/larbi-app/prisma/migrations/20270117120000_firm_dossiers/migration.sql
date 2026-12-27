-- 2026-12-20 (complement 3, 02 « Espace cabinet » and 03 « Circuit de validation »): the firm RECEIVES its clients'
-- files. A piece carries a file of the client's vault (asked by the firm, or deposited by the client unprompted),
-- with the reason given to keep a duplicate; the mandate carries its engagement letter; one message thread per
-- mandate; the firm may invite a client, who alone gives the mandate. Written to be imported twice.

ALTER TABLE `fin_firm_pieces` ADD COLUMN IF NOT EXISTS `origin` VARCHAR(6) NOT NULL DEFAULT 'firm';
ALTER TABLE `fin_firm_pieces` ADD COLUMN IF NOT EXISTS `vaultDocId` VARCHAR(191) NULL;
ALTER TABLE `fin_firm_pieces` ADD COLUMN IF NOT EXISTS `duplicateReason` VARCHAR(300) NULL;
CREATE INDEX IF NOT EXISTS `fin_firm_pieces_vaultDocId_idx` ON `fin_firm_pieces`(`vaultDocId`);
ALTER TABLE `fin_firm_pieces` DROP CONSTRAINT IF EXISTS `chk_firm_piece_origin`;
ALTER TABLE `fin_firm_pieces` ADD CONSTRAINT `chk_firm_piece_origin` CHECK (`origin` IN ('firm', 'client'));
ALTER TABLE `fin_firm_pieces` DROP FOREIGN KEY IF EXISTS `fin_firm_pieces_vaultDocId_fkey`;
ALTER TABLE `fin_firm_pieces` ADD CONSTRAINT `fin_firm_pieces_vaultDocId_fkey` FOREIGN KEY (`vaultDocId`) REFERENCES `fin_business_vault_docs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `fin_firm_mandates` ADD COLUMN IF NOT EXISTS `engagementDocId` VARCHAR(191) NULL;
CREATE INDEX IF NOT EXISTS `fin_firm_mandates_engagementDocId_idx` ON `fin_firm_mandates`(`engagementDocId`);
ALTER TABLE `fin_firm_mandates` DROP FOREIGN KEY IF EXISTS `fin_firm_mandates_engagementDocId_fkey`;
ALTER TABLE `fin_firm_mandates` ADD CONSTRAINT `fin_firm_mandates_engagementDocId_fkey` FOREIGN KEY (`engagementDocId`) REFERENCES `fin_business_vault_docs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `fin_firm_messages` (
    `id` VARCHAR(191) NOT NULL,
    `mandateId` VARCHAR(191) NOT NULL,
    `side` VARCHAR(6) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `pieceId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_firm_messages_mandateId_createdAt_idx`(`mandateId`, `createdAt`),
    INDEX `fin_firm_messages_pieceId_idx`(`pieceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_firm_messages` DROP CONSTRAINT IF EXISTS `chk_firm_message_side`;
ALTER TABLE `fin_firm_messages` ADD CONSTRAINT `chk_firm_message_side` CHECK (`side` IN ('client', 'firm'));
ALTER TABLE `fin_firm_messages` DROP FOREIGN KEY IF EXISTS `fin_firm_messages_mandateId_fkey`;
ALTER TABLE `fin_firm_messages` ADD CONSTRAINT `fin_firm_messages_mandateId_fkey` FOREIGN KEY (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_firm_messages` DROP FOREIGN KEY IF EXISTS `fin_firm_messages_pieceId_fkey`;
ALTER TABLE `fin_firm_messages` ADD CONSTRAINT `fin_firm_messages_pieceId_fkey` FOREIGN KEY (`pieceId`) REFERENCES `fin_firm_pieces`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `fin_firm_invitations` (
    `id` VARCHAR(191) NOT NULL,
    `spaceId` VARCHAR(191) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `entityName` VARCHAR(160) NOT NULL,
    `contactName` VARCHAR(120) NULL,
    `mission` VARCHAR(240) NOT NULL,
    `status` VARCHAR(9) NOT NULL DEFAULT 'pending',
    `createdById` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NULL,
    `mandateId` VARCHAR(191) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `fin_firm_invitations_mandateId_key`(`mandateId`),
    INDEX `fin_firm_invitations_spaceId_status_idx`(`spaceId`, `status`),
    INDEX `fin_firm_invitations_email_status_idx`(`email`, `status`),
    INDEX `fin_firm_invitations_businessId_idx`(`businessId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `fin_firm_invitations` DROP CONSTRAINT IF EXISTS `chk_firm_invitation_status`;
ALTER TABLE `fin_firm_invitations` ADD CONSTRAINT `chk_firm_invitation_status` CHECK (`status` IN ('pending', 'accepted', 'declined', 'cancelled'));
ALTER TABLE `fin_firm_invitations` DROP FOREIGN KEY IF EXISTS `fin_firm_invitations_spaceId_fkey`;
ALTER TABLE `fin_firm_invitations` ADD CONSTRAINT `fin_firm_invitations_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_firm_invitations` DROP FOREIGN KEY IF EXISTS `fin_firm_invitations_businessId_fkey`;
ALTER TABLE `fin_firm_invitations` ADD CONSTRAINT `fin_firm_invitations_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `fin_firm_invitations` DROP FOREIGN KEY IF EXISTS `fin_firm_invitations_mandateId_fkey`;
ALTER TABLE `fin_firm_invitations` ADD CONSTRAINT `fin_firm_invitations_mandateId_fkey` FOREIGN KEY (`mandateId`) REFERENCES `fin_firm_mandates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
