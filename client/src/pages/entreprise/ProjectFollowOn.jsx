import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightCircle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';

// GP03-F008, GP04-F007, GP06-F008, GP07-F008 (2026-12-23): the project that follows this one. Only confirmed knowledge is
// carried; the costs stay on the project where they were spent and are shown here only « pour mémoire ».

export default function ProjectFollowOn({ base, run, onOpened }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectFollowOn.${key}`, options);
  const view = useApi(`${base}/suite`);
  const [name, setName] = useState('');
  const [key, setKey] = useState(newIdempotencyKey());
  const d = view.data;
  if (!d || (!d.applicable && !d.origine && d.suivants.length === 0)) return null;
  const open = async (e) => {
    e.preventDefault();
    if (await run(() => api.post(`${base}/suite`, { name: name.trim() }, { idempotencyKey: key }), 'business.projectFollowOn.opened')) {
      setName('');
      setKey(newIdempotencyKey());
      view.reload();
      onOpened?.();
    }
  };
  return (
    <div className="dia-shares" id="project-follow-on">
      <h3 className="pilot-subtitle">
        <ArrowRightCircle size={16} aria-hidden="true" /> {k('title')}
      </h3>
      {d.origine && <p className="inv-muted">{k('origin', { name: d.origine.name, costs: formatAmount(d.origine.coutsPourMemoire ?? 0, d.origine.currency) })}</p>}
      {d.suivants.length > 0 && (
        <ul className="inv-muted">
          {d.suivants.map((p) => <li key={p.id}>{k('next', { name: p.name })}</li>)}
        </ul>
      )}
      {d.applicable && (
        <>
          <p className={d.pret ? 'inv-muted' : 'business-error'}>{d.pret ? k('ready', { model: d.vers }) : k('notReady', { model: d.vers, missing: d.manquant })}</p>
          {d.avertissement && <p role="status" className="business-document-warning" id="followon-warning">{d.avertissement}</p>}
          <p className="inv-muted">{k('carried')}</p>
          {d.pret && (
            <form className="business-form-row" onSubmit={open}>
              <label>
                {k('name')}
                <input required minLength={2} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <Button type="submit" disabled={name.trim().length < 2}>{k('open')}</Button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
