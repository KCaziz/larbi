-- R24 (2026-11-30, test.txt « coté formations »): a lesson is cut into parts by
-- « part » markers (a part of the course, or an exercise); the learner sees one
-- part at a time and goes on only once it is validated. `partsDone` is the
-- number of parts of the lesson this learner has validated.
-- Replayable: every statement can run twice.

ALTER TABLE `lesson_blocks` DROP CONSTRAINT IF EXISTS `lesson_blocks_type_check`;
ALTER TABLE `lesson_blocks`
  ADD CONSTRAINT `lesson_blocks_type_check`
    CHECK (`type` IN ('text', 'image', 'video', 'file', 'code', 'table', 'quote', 'callout', 'resources', 'part'));

ALTER TABLE `course_progress` ADD COLUMN IF NOT EXISTS `partsDone` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `course_progress` DROP CONSTRAINT IF EXISTS `course_progress_parts_check`;
ALTER TABLE `course_progress` ADD CONSTRAINT `course_progress_parts_check` CHECK (`partsDone` >= 0);
