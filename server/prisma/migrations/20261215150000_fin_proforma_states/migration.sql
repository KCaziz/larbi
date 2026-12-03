-- R25-04 (2026-12-02): a pro forma has the states of a quote, and is a sale.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `chk_document_state`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `chk_document_state` CHECK (
    (`docType` IN ('quote', 'proforma') AND `state` IN ('draft', 'sent', 'accepted', 'refused', 'invoiced'))
    OR (`docType` = 'invoice' AND `state` IN ('draft', 'issued'))
    OR (`docType` = 'credit_note' AND `state` = 'issued'));
ALTER TABLE `fin_business_documents` DROP CONSTRAINT IF EXISTS `chk_document_quote_sale`;
ALTER TABLE `fin_business_documents` ADD CONSTRAINT `chk_document_quote_sale` CHECK (`docType` NOT IN ('quote', 'proforma') OR `kind` = 'sale');
