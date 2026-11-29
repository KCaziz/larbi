-- R22 (2026-11-29): three separate spaces — Particuliers, Professionnels,
-- Diaspora & commerce international (test.txt). A person reaches only the
-- spaces they have opened; each keeps its own data. Nothing is deleted.

-- The spaces an account has opened: a JSON array of « particulier »,
-- « professionnel », « international ». NULL means « not set yet »: the server
-- then derives it from the account type.
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `spaces` JSON NULL;

-- Which space an account type opens at registration.
ALTER TABLE `account_types` ADD COLUMN IF NOT EXISTS `space` VARCHAR(16) NOT NULL DEFAULT 'particulier';
UPDATE `account_types` SET `space` = 'professionnel' WHERE `slug` IN ('auto-entrepreneur', 'pme', 'pmi');

-- The publics of the professionals' referential that had no account type yet
-- (PUB-01 to PUB-10).
INSERT IGNORE INTO `account_types` (`id`, `slug`, `label`, `isActive`, `order`, `space`, `createdAt`, `updatedAt`) VALUES
  ('a0000000-0000-4000-8000-000000000101', 'profession-liberale', 'Profession libérale', true, 10, 'professionnel', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('a0000000-0000-4000-8000-000000000102', 'startup', 'Start-up / start-upeur', true, 11, 'professionnel', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('a0000000-0000-4000-8000-000000000103', 'micro-entreprise', 'Micro-entreprise', true, 12, 'professionnel', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('a0000000-0000-4000-8000-000000000104', 'micro-importateur', 'Micro-importateur', true, 20, 'international', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('a0000000-0000-4000-8000-000000000105', 'import-export', 'Importateur / exportateur', true, 21, 'international', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('a0000000-0000-4000-8000-000000000106', 'diaspora', 'Diaspora', true, 22, 'international', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Existing accounts keep everything they already reach: the space of their
-- account type, the personal space when they hold personal data, and the
-- space of every organisation they belong to.
UPDATE `users` `u`
LEFT JOIN `account_types` `t` ON `t`.`slug` = `u`.`accountType`
SET `u`.`spaces` = CONCAT('[', CONCAT_WS(',',
  IF(COALESCE(`t`.`space`, 'particulier') = 'particulier'
     OR EXISTS (SELECT 1 FROM `fin_accounts` `a` WHERE `a`.`userId` = `u`.`id`)
     OR EXISTS (SELECT 1 FROM `fin_transactions` `x` WHERE `x`.`userId` = `u`.`id`), '"particulier"', NULL),
  IF(`t`.`space` = 'professionnel'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND (`b`.`publicKey` IS NULL OR `b`.`publicKey` NOT IN ('PUB-08', 'PUB-09', 'PUB-10'))), '"professionnel"', NULL),
  IF(`t`.`space` = 'international'
     OR EXISTS (SELECT 1 FROM `fin_organization_members` `m` JOIN `fin_businesses` `b` ON `b`.`id` = `m`.`businessId`
                WHERE `m`.`userId` = `u`.`id` AND `m`.`status` = 'active' AND `b`.`publicKey` IN ('PUB-08', 'PUB-09', 'PUB-10')), '"international"', NULL)
), ']')
WHERE `u`.`spaces` IS NULL;

-- The formations of each space (test.txt: « les modules de formation intégrés
-- selon les publics cibles »): the Academy formations aimed at a space receive
-- its account types. Only those no administrator has targeted yet; the
-- general ones (method, banking, economy...) stay open to every space.
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY('diaspora') WHERE `slug` = 'academy-diaspora-finance' AND JSON_LENGTH(`targetAccountTypes`) = 0;
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY('micro-importateur', 'import-export') WHERE `slug` IN ('academy-micro-importation', 'academy-commerce-international') AND JSON_LENGTH(`targetAccountTypes`) = 0;
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY('profession-liberale', 'auto-entrepreneur') WHERE `slug` = 'academy-professionnels-indpendants' AND JSON_LENGTH(`targetAccountTypes`) = 0;
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY('startup', 'micro-entreprise') WHERE `slug` = 'academy-entrepreneuriat-startup' AND JSON_LENGTH(`targetAccountTypes`) = 0;
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY('pme', 'pmi', 'micro-entreprise') WHERE `slug` = 'academy-finance-dentreprise-pme-pmi' AND JSON_LENGTH(`targetAccountTypes`) = 0;
UPDATE `formations` SET `targetAccountTypes` = JSON_ARRAY('salarie', 'etudiant', 'lyceen') WHERE `slug` IN ('academy-fondamentaux-budget-rsilience', 'academy-finance-collective-familiale') AND JSON_LENGTH(`targetAccountTypes`) = 0;
