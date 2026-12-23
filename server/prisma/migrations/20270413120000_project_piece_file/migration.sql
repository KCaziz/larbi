-- 2026-12-23 (GP-F10, SOC-F013, DATA-44, DATA-45): each version of a project piece carries its file (never replaced: a new
-- version is a new piece row) and the dates it was submitted and officially acknowledged.
ALTER TABLE `fin_project_pieces`
    ADD COLUMN `fileKey` VARCHAR(255) NULL,
    ADD COLUMN `fileName` VARCHAR(255) NULL,
    ADD COLUMN `fileMime` VARCHAR(100) NULL,
    ADD COLUMN `fileKind` VARCHAR(12) NULL,
    ADD COLUMN `fileSize` INTEGER NULL,
    ADD COLUMN `fileSha256` CHAR(64) NULL,
    ADD COLUMN `submittedAt` DATETIME(3) NULL,
    ADD COLUMN `acceptedAt` DATETIME(3) NULL;
