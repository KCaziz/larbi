-- 2026-12-20 (référentiel 2026 F04: « IBS 19 % production de biens, 23 % BTPH et tourisme, 26 % autres activités »):
-- the activity the IBS rate follows, declared on the tax file.
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `ibsActivity` VARCHAR(20) NULL;
