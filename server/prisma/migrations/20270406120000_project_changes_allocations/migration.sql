-- test.txt V2-S and V2-T (2026-12-23): the change requests of a project (a new reference only on a decision) and the
-- allocations of existing invoices and payments to a project (never above the source amount, never rewritten).
CREATE TABLE `fin_project_changes` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `number` INTEGER NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `reason` VARCHAR(600) NOT NULL,
  `impacts` JSON NULL,
  `proposal` JSON NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'submitted',
  `requestedById` VARCHAR(191) NOT NULL,
  `decidedById` VARCHAR(191) NULL,
  `decidedAt` DATETIME(3) NULL,
  `decisionNote` VARCHAR(300) NULL,
  `oldVersion` INTEGER NOT NULL,
  `newVersion` INTEGER NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `fin_project_changes_projectId_number_key`(`projectId`, `number`),
  INDEX `fin_project_changes_projectId_idx`(`projectId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_project_allocations` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `workPackageId` VARCHAR(191) NULL,
  `sourceKind` VARCHAR(10) NOT NULL,
  `sourceId` VARCHAR(191) NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `importKey` VARCHAR(80) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'active',
  `note` VARCHAR(300) NULL,
  `authorId` VARCHAR(191) NOT NULL,
  `reversedAt` DATETIME(3) NULL,
  `reversedById` VARCHAR(191) NULL,
  `reverseReason` VARCHAR(300) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `fin_project_allocations_projectId_importKey_key`(`projectId`, `importKey`),
  INDEX `fin_project_allocations_projectId_idx`(`projectId`),
  INDEX `fin_project_allocations_source_idx`(`sourceKind`, `sourceId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_changes` ADD CONSTRAINT `fin_project_changes_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_allocations` ADD CONSTRAINT `fin_project_allocations_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
