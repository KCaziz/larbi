-- test.txt V2-Q (2026-12-23): the reviews and decisions of a project, one row per review, never rewritten.
CREATE TABLE `fin_project_reviews` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(10) NOT NULL,
  `decision` VARCHAR(10) NOT NULL,
  `reason` VARCHAR(600) NOT NULL,
  `evidence` VARCHAR(300) NULL,
  `impacts` JSON NULL,
  `actions` JSON NULL,
  `authorId` VARCHAR(191) NOT NULL,
  `decidedAt` DATETIME(3) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `fin_project_reviews_projectId_decidedAt_idx`(`projectId`, `decidedAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_reviews` ADD CONSTRAINT `fin_project_reviews_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
