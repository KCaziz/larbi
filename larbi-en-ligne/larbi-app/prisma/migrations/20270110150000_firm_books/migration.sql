-- complement 3, espace cabinet (« facturation des honoraires dans la comptabilité du cabinet »): the organisation
-- whose books are the firm's own. A mission's fees are invoiced there, as a draft the firm issues itself.
ALTER TABLE `fin_partner_spaces` ADD COLUMN IF NOT EXISTS `ownBusinessId` VARCHAR(191) NULL;
