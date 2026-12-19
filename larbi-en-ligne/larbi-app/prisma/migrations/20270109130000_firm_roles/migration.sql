-- complement 3, 05 « Droits et confidentialité »: the expert (visa 2) and the statutory auditor (read only) join the firm's roles.
ALTER TABLE `fin_partner_space_members` DROP CONSTRAINT IF EXISTS `chk_partner_member_role`;
ALTER TABLE `fin_partner_space_members` ADD CONSTRAINT `chk_partner_member_role` CHECK (`role` IN ('manager', 'controller', 'member', 'expert', 'auditor'));
ALTER TABLE `fin_partner_space_members` DROP CONSTRAINT IF EXISTS `chk_partner_member_quality`;
ALTER TABLE `fin_partner_space_members` ADD CONSTRAINT `chk_partner_member_quality` CHECK (`quality` IS NULL OR `quality` IN ('comptable', 'expert_comptable', 'cac'));
ALTER TABLE `fin_closing_files` DROP CONSTRAINT IF EXISTS `chk_closing_status`;
ALTER TABLE `fin_closing_files` ADD CONSTRAINT `chk_closing_status` CHECK (`status` IN ('saisie', 'revue', 'visa1', 'visa2', 'autorise', 'depose', 'rejete', 'archive'));
