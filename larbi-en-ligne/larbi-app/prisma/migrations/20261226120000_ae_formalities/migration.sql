-- R42-04 (2026-12-10): the formalities of an auto-entrepreneur (ECR-0036 to ECR-0038, ECR-0201) — the steps of
-- the registration it validated itself, the activity it declares, and the dates of its card.
ALTER TABLE `fin_businesses` ADD COLUMN `aeFormalities` JSON NULL;
