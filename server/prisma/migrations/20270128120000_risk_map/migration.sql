-- test.txt E3 (2026-12-22): the risk map of the PME (ECR-0102) — the risks of the company by family, each with a documented
-- probability and an estimated impact, and the threshold the organisation itself calls critical.
CREATE TABLE IF NOT EXISTS `fin_risk_map_entries` (
  `id` VARCHAR(191) NOT NULL,
  `businessId` VARCHAR(191) NOT NULL,
  `family` VARCHAR(12) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `probability` INTEGER NOT NULL,
  `basis` VARCHAR(250) NOT NULL,
  `impactAmount` DOUBLE NOT NULL,
  `ownerUserId` VARCHAR(191) NULL,
  `actionPlan` VARCHAR(250) NULL,
  `status` VARCHAR(8) NOT NULL DEFAULT 'open',
  `reviewAt` DATE NULL,
  `closedAt` DATETIME(3) NULL,
  `createdById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `fin_risk_map_entries_businessId_status_idx`(`businessId`, `status`),
  PRIMARY KEY (`id`),
  CONSTRAINT `fin_risk_map_entries_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_risk_map_family` CHECK (`family` IN ('customers', 'liquidity', 'exchange', 'stock', 'compliance', 'suppliers', 'other')),
  CONSTRAINT `chk_risk_map_status` CHECK (`status` IN ('open', 'treated', 'closed')),
  CONSTRAINT `chk_risk_map_probability` CHECK (`probability` BETWEEN 0 AND 100)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fin_risk_map_settings` (
  `businessId` VARCHAR(191) NOT NULL,
  `criticalAmount` DOUBLE NULL,
  `updatedById` VARCHAR(191) NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`businessId`),
  CONSTRAINT `fin_risk_map_settings_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
