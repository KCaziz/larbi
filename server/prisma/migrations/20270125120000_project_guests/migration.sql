-- test.txt D9 (2026-12-22): the guests of a project — an independent controller (PRT-032) or a financer (PRT-019) — and their actions.
CREATE TABLE IF NOT EXISTS `fin_project_guests` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `role` VARCHAR(12) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `organisation` VARCHAR(160) NULL,
  `email` VARCHAR(190) NULL,
  `purpose` VARCHAR(200) NOT NULL,
  `tokenHash` VARCHAR(64) NOT NULL,
  `consentAt` DATETIME(3) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `revokedAt` DATETIME(3) NULL,
  `independenceAt` DATETIME(3) NULL,
  `independenceText` VARCHAR(600) NULL,
  `createdById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `fin_project_guests_tokenHash_key`(`tokenHash`),
  INDEX `fin_project_guests_projectId_idx`(`projectId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_project_guests_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_project_guest_actions` (
  `id` VARCHAR(191) NOT NULL,
  `guestId` VARCHAR(191) NOT NULL,
  `expenseId` VARCHAR(191) NULL,
  `kind` VARCHAR(14) NOT NULL,
  `status` VARCHAR(20) NULL,
  `note` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `fin_project_guest_actions_guestId_idx`(`guestId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_project_guest_actions_guestId_fkey` FOREIGN KEY (`guestId`) REFERENCES `fin_project_guests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
