-- R27 (2026-12-02, le client): « une startup en création n'est pas la même
-- chose qu'une startup fonctionnelle ». Two account types: the startup being
-- created (PUB-03) follows the creation steps first, then reaches the
-- management dashboard; the operating startup (PUB-04) reaches it directly.
-- Replayable: every statement can run twice.
INSERT IGNORE INTO `account_types` (`id`, `slug`, `label`, `isActive`, `order`, `space`, `createdAt`, `updatedAt`) VALUES
  ('a0000000-0000-4000-8000-000000000107', 'startup-creation', 'Startup en création', true, 11, 'professionnel', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
UPDATE `account_types` SET `label` = 'Startup en activité', `order` = 12 WHERE `slug` = 'startup' AND `label` = 'Start-up / start-upeur';
UPDATE `account_types` SET `order` = 13 WHERE `slug` = 'micro-entreprise' AND `order` = 12;

-- The creation steps the startup has ticked, and when it declared itself created.
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `creationSteps` JSON NULL;
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `createdAsStartupAt` DATETIME(3) NULL;

-- The startup formations reach the startup being created too.
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY_APPEND(`targetAccountTypes`, '$', 'startup-creation')
WHERE JSON_CONTAINS(`targetAccountTypes`, '"startup"') AND NOT JSON_CONTAINS(`targetAccountTypes`, '"startup-creation"');
