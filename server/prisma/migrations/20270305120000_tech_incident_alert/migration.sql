-- R60-7: the metrics raise alerts, kept as incidents of kind « alert ».
ALTER TABLE `tech_incidents` DROP CONSTRAINT IF EXISTS `chk_tech_incident_kind`;
ALTER TABLE `tech_incidents` ADD CONSTRAINT `chk_tech_incident_kind` CHECK (`kind` IN ('server', 'slow', 'client', 'network', 'alert'));
