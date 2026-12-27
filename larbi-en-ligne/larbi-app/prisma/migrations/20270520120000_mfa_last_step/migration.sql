-- SRV-0138 (24/12): the step of the last one-time code accepted, so a code is never used twice.
ALTER TABLE `users` ADD COLUMN `mfaLastStep` INTEGER NULL;
