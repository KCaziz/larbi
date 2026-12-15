-- R45-0 (2026-12-14): the legal forms of the professional identity follow the client's « Référentiel juridique,
-- fiscal et comptable 2026 » (J01–J21) instead of the 0.7.0 workbook (J01–J22). Run once (the migration is noted).
UPDATE `user_pro_identities` SET `legalForm` = CASE `legalForm`
    WHEN 'J02' THEN 'J12' WHEN 'J03' THEN 'J13' WHEN 'J04' THEN 'J14' WHEN 'J05' THEN 'J02'
    WHEN 'J06' THEN 'J03' WHEN 'J07' THEN 'J04' WHEN 'J08' THEN 'J05' WHEN 'J09' THEN 'J06'
    WHEN 'J10' THEN 'J07' WHEN 'J11' THEN 'J08' WHEN 'J12' THEN 'J09' WHEN 'J13' THEN 'J10'
    WHEN 'J14' THEN 'J11' WHEN 'J22' THEN 'J21' ELSE `legalForm` END
WHERE `legalForm` IN ('J02', 'J03', 'J04', 'J05', 'J06', 'J07', 'J08', 'J09', 'J10', 'J11', 'J12', 'J13', 'J14', 'J22');
