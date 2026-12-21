-- test.txt F2 (2026-12-22): the statutory auditors' space (CAC) — a space of its own, and the appointments the organisations make.
ALTER TABLE `fin_partner_spaces` DROP CONSTRAINT IF EXISTS `chk_partner_space_kind`;
ALTER TABLE `fin_partner_spaces` ADD CONSTRAINT `chk_partner_space_kind` CHECK (`kind` IN ('financer', 'institution', 'cip', 'accounting', 'audit'));

CREATE TABLE IF NOT EXISTS `fin_audit_appointments` (
  `id` VARCHAR(191) NOT NULL,
  `spaceId` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'proposed',
  `years` INTEGER NOT NULL DEFAULT 3,
  `assemblyAt` DATE NOT NULL,
  `startsAt` DATE NULL,
  `endsAt` DATE NULL,
  `proposedById` VARCHAR(191) NOT NULL,
  `respondedById` VARCHAR(191) NULL,
  `respondedAt` DATETIME(3) NULL,
  `revokedAt` DATETIME(3) NULL,
  `revokedReason` VARCHAR(240) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_audit_appointments_spaceId_idx`(`spaceId`),
  INDEX `fin_audit_appointments_businessId_idx`(`businessId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_audit_appointments_spaceId_fkey` FOREIGN KEY (`spaceId`) REFERENCES `fin_partner_spaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fin_audit_appointments_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_audit_appointment_status` CHECK (`status` IN ('proposed', 'accepted', 'declined', 'revoked'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_audit_items` (
  `id` VARCHAR(191) NOT NULL,
  `appointmentId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(12) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'open',
  `response` TEXT NULL,
  `respondedAt` DATETIME(3) NULL,
  `respondedById` VARCHAR(191) NULL,
  `vaultDocId` VARCHAR(191) NULL,
  `sha256` CHAR(64) NULL,
  `responseDocId` VARCHAR(191) NULL,
  `responseSha256` CHAR(64) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_audit_items_appointmentId_idx`(`appointmentId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_audit_items_appointmentId_fkey` FOREIGN KEY (`appointmentId`) REFERENCES `fin_audit_appointments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_audit_item_kind` CHECK (`kind` IN ('program', 'finding', 'request', 'conclusion', 'report')),
  CONSTRAINT `chk_audit_item_status` CHECK (`status` IN ('open', 'answered', 'closed'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
