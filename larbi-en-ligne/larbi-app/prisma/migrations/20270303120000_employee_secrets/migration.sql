-- R60-6 (SRV-0011, 0035, 0148): the social security number of an employee is stored encrypted, which is longer than the number.
-- Replayable: widening a column twice is harmless.
ALTER TABLE `fin_business_employees` MODIFY `socialNumber` VARCHAR(200) NULL;
