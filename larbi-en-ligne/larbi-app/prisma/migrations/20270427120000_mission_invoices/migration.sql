-- TST-00084: the invoices of a professional's mission (a project), each tied to one mission and optionally to a milestone.
CREATE TABLE `fin_project_mission_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `documentId` VARCHAR(191) NOT NULL,
    `milestoneId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `fin_project_mission_invoices_documentId_key`(`documentId`),
    INDEX `fin_project_mission_invoices_projectId_idx`(`projectId`),
    INDEX `fin_project_mission_invoices_milestoneId_idx`(`milestoneId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `fin_project_mission_invoices` ADD CONSTRAINT `fin_project_mission_invoices_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `fin_business_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_mission_invoices` ADD CONSTRAINT `fin_project_mission_invoices_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `fin_business_documents`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `fin_project_mission_invoices` ADD CONSTRAINT `fin_project_mission_invoices_milestoneId_fkey` FOREIGN KEY (`milestoneId`) REFERENCES `fin_business_project_milestones`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
