-- R27 (2026-12-02, le client): « commerce international, diaspora et micro-
-- importation […] sont tout à fait différents » — inside the international
-- space, each solution is its own access (PUB-08 micro-importation, PUB-09
-- import-export, PUB-10 diaspora). NULL = not set: every solution.
-- Replayable: every statement can run twice.
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `solutions` JSON NULL;

-- Existing accounts of the international space keep what they really use:
-- the solution of their account type, and the solution of every
-- international organisation they belong to. An account that uses none of
-- them (a premium account that opened the space without an organisation)
-- keeps NULL, that is every solution, as before.
UPDATE `users` `u`
SET `u`.`solutions` = CONCAT('[', CONCAT_WS(',',
  IF(`u`.`accountType` = 'micro-importateur'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` = 'PUB-08'), '"PUB-08"', NULL),
  IF(`u`.`accountType` = 'import-export'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` = 'PUB-09'), '"PUB-09"', NULL),
  IF(`u`.`accountType` = 'diaspora'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` = 'PUB-10'), '"PUB-10"', NULL)
), ']')
WHERE `u`.`solutions` IS NULL
  AND JSON_CONTAINS(COALESCE(`u`.`spaces`, '[]'), '"international"')
  AND (`u`.`accountType` IN ('micro-importateur', 'import-export', 'diaspora')
       OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                  WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` IN ('PUB-08', 'PUB-09', 'PUB-10')));
