-- CreateTable
CREATE TABLE `fin_business_project_risks` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(10) NOT NULL DEFAULT 'risk',
    `scope` VARCHAR(160) NOT NULL,
    `projectId` VARCHAR(191) NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` VARCHAR(1000) NULL,
    `category` VARCHAR(20) NOT NULL,
    `probability` INTEGER NOT NULL,
    `impact` INTEGER NOT NULL,
    `mitigation` VARCHAR(1000) NULL,
    `ownerName` VARCHAR(160) NOT NULL,
    `occurredAt` DATETIME(3) NULL,
    `reviewAt` DATETIME(3) NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'open',
    `escalatedAt` DATETIME(3) NULL,
    `escalationNote` VARCHAR(500) NULL,
    `escalatedById` VARCHAR(191) NULL,
    `decision` VARCHAR(1000) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decidedById` VARCHAR(191) NULL,
    `closedAt` DATETIME(3) NULL,
    `closeNote` VARCHAR(500) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fin_business_project_risks_businessId_status_idx`(`businessId`, `status`),
    INDEX `fin_business_project_risks_projectId_idx`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fin_business_project_risk_actions` (
    `id` VARCHAR(191) NOT NULL,
    `riskId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(255) NOT NULL,
    `ownerName` VARCHAR(160) NOT NULL,
    `dueAt` DATETIME(3) NULL,
    `doneAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_project_risk_actions_riskId_idx`(`riskId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_project_risks` ADD CONSTRAINT `fin_business_project_risks_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_project_risks` ADD CONSTRAINT `fin_business_project_risks_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_project_risk_actions` ADD CONSTRAINT `fin_business_project_risk_actions_riskId_fkey` FOREIGN KEY (`riskId`) REFERENCES `fin_business_project_risks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Checks (ECR-0182).
ALTER TABLE `fin_business_project_risks` ADD CONSTRAINT `chk_project_risk` CHECK (`kind` IN ('risk', 'incident') AND `status` IN ('open', 'closed') AND `category` IN ('delai', 'cout', 'qualite', 'ressources', 'fournisseur', 'client', 'reglementaire', 'financement', 'securite', 'autre') AND `probability` BETWEEN 1 AND 5 AND `impact` BETWEEN 1 AND 5);
