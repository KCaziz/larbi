-- TST-00085, TST-00140 (2026-12-24): the catalogue of services and its fee grid keep their versions.
ALTER TABLE `fin_business_service_profiles` ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1, ADD COLUMN `history` JSON NULL;
