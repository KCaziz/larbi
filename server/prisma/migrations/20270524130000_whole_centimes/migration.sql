-- SRV-0043 (24/12): the amounts of loans and crowdfunding campaigns are whole centimes. Their columns are DOUBLE, which
-- holds every integer exactly up to 2^53 (90 000 milliards de dinars in centimes); these constraints make the database
-- itself refuse a fractional centime, whatever the code that writes it. A NULL passes (an optional amount).
ALTER TABLE `fin_business_loans`
  ADD CONSTRAINT `chk_loans_whole_centimes` CHECK (`principal` = ROUND(`principal`) AND `outstanding` = ROUND(`outstanding`) AND `installment` = ROUND(`installment`));
ALTER TABLE `fin_business_loan_payments`
  ADD CONSTRAINT `chk_loan_payments_whole_centimes` CHECK (`amount` = ROUND(`amount`) AND (`principalPart` IS NULL OR `principalPart` = ROUND(`principalPart`)));
ALTER TABLE `fin_business_campaigns`
  ADD CONSTRAINT `chk_campaigns_whole_centimes` CHECK (`target` = ROUND(`target`) AND (`preMoney` IS NULL OR `preMoney` = ROUND(`preMoney`)));
ALTER TABLE `fin_business_campaign_commitments`
  ADD CONSTRAINT `chk_commitments_whole_centimes` CHECK (`amount` = ROUND(`amount`));
