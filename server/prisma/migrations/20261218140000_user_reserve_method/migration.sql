-- R32 (2026-12-05): the method the person chose for the safety reserve (salary months or savings ratio).
ALTER TABLE `users` ADD COLUMN `finReserveMethod` VARCHAR(10) NULL;
