-- R60-25 (ECR-0349): an archived report of the export centre can be signed; the check constraint only allowed documents and payslips.
-- Replayable: every statement can run twice.
ALTER TABLE `fin_signatures` DROP CONSTRAINT IF EXISTS `chk_signature_object`;
ALTER TABLE `fin_signatures` ADD CONSTRAINT `chk_signature_object` CHECK (`objectType` IN ('document', 'bulletin', 'rapport'));
