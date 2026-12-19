-- 2026-12-19: the two-factor and webhook secrets are stored encrypted (AES-256-GCM, « v1:… »): longer columns.
ALTER TABLE `users` MODIFY `mfaSecret` VARCHAR(255) NULL;
ALTER TABLE `users` MODIFY `mfaPendingSecret` VARCHAR(255) NULL;
ALTER TABLE `fin_firm_webhooks` MODIFY `secret` VARCHAR(255) NOT NULL;
