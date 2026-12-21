import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DRAFTS_EVENT, discardDrafts, pendingDrafts, replayDrafts } from '../../lib/api.js';

// TST-00050: what could not be sent (network down or server unavailable) is kept on this device; the person replays or drops it.
export default function DraftsBanner() {
  const { t } = useTranslation();
  const [count, setCount] = useState(() => pendingDrafts().length);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    const refresh = () => setCount(pendingDrafts().length);
    window.addEventListener(DRAFTS_EVENT, refresh);
    return () => window.removeEventListener(DRAFTS_EVENT, refresh);
  }, []);
  if (count === 0 && !note) return null;
  const replay = async () => {
    setBusy(true);
    const result = await replayDrafts();
    setBusy(false);
    setNote(result.left === 0 ? t('drafts.done', { count: result.done }) : t('drafts.left', { count: result.left }));
  };
  return (
    <div className="business-hint" role="status" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', margin: '0.5rem 1rem' }}>
      <span>{count > 0 ? t('drafts.pending', { count }) : note}</span>
      {count > 0 && (
        <>
          <button type="button" className="btn btn-primary" onClick={replay} disabled={busy}>{t('drafts.replay')}</button>
          <button type="button" className="btn" onClick={discardDrafts} disabled={busy}>{t('drafts.discard')}</button>
        </>
      )}
    </div>
  );
}
