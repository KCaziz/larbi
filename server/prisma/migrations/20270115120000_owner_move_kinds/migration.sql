-- 2026-12-20 (FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs §3 « Autres flux »): the movements outside the activity —
-- loan received and principal repaid, interest, taxes (IFU), social contributions (CASNOS), transfers between the bank
-- and the till — next to the owner's money in and out and the opening balances.
ALTER TABLE `fin_business_owner_moves` DROP CONSTRAINT IF EXISTS `fin_business_owner_moves_kind_check`;
ALTER TABLE `fin_business_owner_moves` ADD CONSTRAINT `fin_business_owner_moves_kind_check` CHECK (`kind` IN ('solde_initial', 'apport', 'retrait', 'emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation', 'vers_caisse', 'vers_banque'));
