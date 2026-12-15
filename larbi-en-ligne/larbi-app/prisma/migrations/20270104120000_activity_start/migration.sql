-- R45: the day the activity started (the G8 is due 30 days after it; the IFU has no G12 that year).
ALTER TABLE `fin_businesses` ADD COLUMN IF NOT EXISTS `activityStartedAt` DATE NULL;
