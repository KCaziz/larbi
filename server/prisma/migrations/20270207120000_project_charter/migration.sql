-- test.txt V2-A, V2-C, V2-I (gestion de projet V2): the qualification of a project, its charter, the baseline frozen at
-- the approval (J3), and the content fingerprint of an idempotent request.
ALTER TABLE `fin_business_projects`
  ADD COLUMN `qualification` JSON NULL,
  ADD COLUMN `charter` JSON NULL,
  ADD COLUMN `baseline` JSON NULL,
  ADD COLUMN `baselineAt` DATETIME(3) NULL;

ALTER TABLE `fin_idempotency_keys` ADD COLUMN `fingerprint` VARCHAR(64) NOT NULL DEFAULT '';
