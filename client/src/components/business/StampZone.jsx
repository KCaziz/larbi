import { useTranslation } from 'react-i18next';
import { useStampUrl } from '../../lib/stamp.js';
import './StampZone.css';

// G1: the signature zone at the bottom of a printed document. It carries the stamp of the organisation when the
// document is an issued one (`enabled`), at the date of the document (`at`); otherwise the zone stays empty.
export default function StampZone({ at, enabled = true }) {
  const { t } = useTranslation();
  const url = useStampUrl({ at, enabled });
  return (
    <div className="stamp-zone" data-stamped={url ? 'yes' : 'no'}>
      <span className="stamp-zone-label">{t('stamp.zone')}</span>
      <div className="stamp-zone-box">{url && <img src={url} alt={t('stamp.alt')} />}</div>
    </div>
  );
}
