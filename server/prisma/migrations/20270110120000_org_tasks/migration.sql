-- test.txt « partiel » (2026-12-19): the tasks of an organisation. A task may come from an action of the
-- référentiel's checklist (origin = its id): finishing it ticks the action. Tax obligations are never copied
-- here: they stay in the tax calendar.
CREATE TABLE IF NOT EXISTS `fin_business_tasks` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `origin` VARCHAR(40) NULL,
  `owner` VARCHAR(120) NULL,
  `dueAt` DATETIME(3) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'todo',
  `note` VARCHAR(500) NULL,
  `doneAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_business_tasks_businessId_status_idx`(`businessId`, `status`),
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_business_task_status` CHECK (`status` IN ('todo', 'doing', 'done'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_business_tasks` DROP FOREIGN KEY IF EXISTS `fin_business_tasks_businessId_fkey`;
ALTER TABLE `fin_business_tasks` ADD CONSTRAINT `fin_business_tasks_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
