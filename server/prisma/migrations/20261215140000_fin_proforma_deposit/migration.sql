-- R25-04 (2026-12-02): the pro forma invoice, and the invoices of a down payment.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `chk_document_type`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `chk_document_type` CHECK (`docType` IN ('quote', 'proforma', 'invoice', 'credit_note'));
ALTER TABLE `fin_business_documents` ADD COLUMN IF NOT EXISTS `deposit` BOOLEAN NOT NULL DEFAULT false;
