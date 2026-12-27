-- QUESTIONS_AU_CLIENT point 2 (2026-12-23): the « trainer » role of an institution — the member who runs a session.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_institution_sessions` ADD COLUMN IF NOT EXISTS `trainerUserId` VARCHAR(36) NULL;
CREATE INDEX IF NOT EXISTS `fin_institution_sessions_trainerUserId_idx` ON `fin_institution_sessions`(`trainerUserId`);
ALTER TABLE `fin_partner_space_members` DROP CONSTRAINT IF EXISTS `chk_partner_member_role`;
ALTER TABLE `fin_partner_space_members` ADD CONSTRAINT `chk_partner_member_role` CHECK (`role` IN ('manager', 'controller', 'member', 'expert', 'auditor', 'trainer'));
