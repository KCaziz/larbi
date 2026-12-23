-- QUESTIONS_AU_CLIENT point 4 (2026-12-23): the crowdfunding process as a path of steps, each with its status, piece and date.
-- Replayable: the statement can run twice.
ALTER TABLE `fin_business_campaigns` ADD COLUMN IF NOT EXISTS `journey` JSON NULL;
