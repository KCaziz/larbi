-- 2026-12-20: a sale under the general IFU says whether it sells goods (5 %) or services (12 %): a mixed activity
-- is taxed at the rate of each part (empty: the activity declared in the profile).
ALTER TABLE `fin_business_documents` ADD COLUMN IF NOT EXISTS `ifuNature` VARCHAR(10) NULL;
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `fin_business_documents_ifuNature_check`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `fin_business_documents_ifuNature_check` CHECK (`ifuNature` IS NULL OR `ifuNature` IN ('biens', 'services'));
