-- complement 3, « Paie et RH »: the night hours and the hours worked on a public holiday, entered with the day's
-- time sheet. Their premium is the collective agreement's, set in the employer file; the bulletin keeps the hours.
ALTER TABLE `fin_business_timesheets` ADD COLUMN IF NOT EXISTS `nightHours` DOUBLE NOT NULL DEFAULT 0;
ALTER TABLE `fin_business_timesheets` ADD COLUMN IF NOT EXISTS `holidayHours` DOUBLE NOT NULL DEFAULT 0;
ALTER TABLE `fin_payroll_slips` ADD COLUMN IF NOT EXISTS `nightHours` DOUBLE NOT NULL DEFAULT 0;
ALTER TABLE `fin_payroll_slips` ADD COLUMN IF NOT EXISTS `holidayHours` DOUBLE NOT NULL DEFAULT 0;
