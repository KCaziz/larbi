-- ECR-0154: number of the grading grid of a quiz, kept on each attempt.
ALTER TABLE `quizzes` ADD COLUMN IF NOT EXISTS `gradingVersion` INTEGER NOT NULL DEFAULT 1;
ALTER TABLE `quiz_attempts` ADD COLUMN IF NOT EXISTS `gradingVersion` INTEGER NOT NULL DEFAULT 1;
