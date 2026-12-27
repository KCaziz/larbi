-- test.txt V2-D, V2-E (gestion de projet V2): work packages and tasks (Kanban), versioned pieces, obligations.
CREATE TABLE `fin_project_work_packages` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `parentId` VARCHAR(191) NULL,
  `title` VARCHAR(160) NOT NULL,
  `deliverable` VARCHAR(300) NULL,
  `ownerName` VARCHAR(160) NULL,
  `acceptance` VARCHAR(300) NULL,
  `targetCost` DOUBLE NULL,
  `position` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_project_work_packages_projectId_idx`(`projectId`),
  INDEX `fin_project_work_packages_parentId_idx`(`parentId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_project_tasks` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `workPackageId` VARCHAR(191) NULL,
  `title` VARCHAR(200) NOT NULL,
  `ownerName` VARCHAR(160) NULL,
  `validatorName` VARCHAR(160) NULL,
  `priority` VARCHAR(10) NOT NULL DEFAULT 'normal',
  `weight` DOUBLE NOT NULL DEFAULT 1,
  `durationDays` DOUBLE NULL,
  `effortHours` DOUBLE NULL,
  `proofRef` VARCHAR(200) NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'todo',
  `statusNote` VARCHAR(300) NULL,
  `links` JSON NULL,
  `recurrenceKey` VARCHAR(120) NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_project_tasks_projectId_recurrenceKey_key`(`projectId`, `recurrenceKey`),
  INDEX `fin_project_tasks_projectId_status_idx`(`projectId`, `status`),
  INDEX `fin_project_tasks_workPackageId_idx`(`workPackageId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_project_pieces` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `pieceKey` VARCHAR(120) NOT NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `label` VARCHAR(200) NOT NULL,
  `authorId` VARCHAR(191) NOT NULL,
  `confidentiality` VARCHAR(12) NOT NULL DEFAULT 'internal',
  `state` VARCHAR(12) NOT NULL DEFAULT 'draft',
  `proofRef` VARCHAR(200) NULL,
  `note` VARCHAR(300) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_project_pieces_projectId_pieceKey_version_key`(`projectId`, `pieceKey`, `version`),
  INDEX `fin_project_pieces_projectId_idx`(`projectId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `fin_project_obligations` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `ruleKey` VARCHAR(120) NOT NULL,
  `period` VARCHAR(20) NOT NULL,
  `trigger` VARCHAR(80) NOT NULL,
  `label` VARCHAR(200) NOT NULL,
  `dueAt` DATETIME(3) NULL,
  `state` VARCHAR(12) NOT NULL DEFAULT 'to_check',
  `notApplicableReason` VARCHAR(300) NULL,
  `pieceKey` VARCHAR(120) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `fin_project_obligations_unique_key`(`projectId`, `ruleKey`, `period`, `trigger`),
  INDEX `fin_project_obligations_projectId_idx`(`projectId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_work_packages` ADD CONSTRAINT `fin_project_work_packages_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_work_packages` ADD CONSTRAINT `fin_project_work_packages_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `fin_project_work_packages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `fin_project_tasks` ADD CONSTRAINT `fin_project_tasks_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_tasks` ADD CONSTRAINT `fin_project_tasks_workPackageId_fkey` FOREIGN KEY (`workPackageId`) REFERENCES `fin_project_work_packages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `fin_project_pieces` ADD CONSTRAINT `fin_project_pieces_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_obligations` ADD CONSTRAINT `fin_project_obligations_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
