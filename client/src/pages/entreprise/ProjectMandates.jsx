import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Briefcase } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';

// QUESTIONS_AU_CLIENT point 9 (validated 2026-12-22) — an accounting firm's mandate limited to this project: its purpose and
// its dates. The firm sees this project only, and the mandate stops by itself at its end date.

const PURPOSES = ['montage_financement', 'suivi_comptable', 'revue'];
const EMPTY = { spaceId: '', purpose: 'montage_financement', startsAt: '', endsAt: '', consent: false };

export default function ProjectMandates({ base, run, canManage }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectMandates.${key}`, options);
  const view = useApi(`${base}/mandats-cabinet`);
  const firms = useApi('/fin/entreprise/cabinets');
  const [form, setForm] = useState(EMPTY);
  const [key, setKey] = useState(newIdempotencyKey());
  const d = view.data;
  if (!d) return null;
  const directory = firms.data?.annuaire ?? [];
  const submit = async (e) => {
    e.preventDefault();
    const ok = await run(() => api.post(`${base}/mandats-cabinet`, { ...form, consent: true }, { idempotencyKey: key }), 'business.projectMandates.saved');
    if (ok) {
      setForm(EMPTY);
      setKey(newIdempotencyKey());
      view.reload();
    }
  };
  const revoke = async (m) => {
    if (await run(() => api.delete(`${base}/mandats-cabinet/${m.id}`), 'business.projectMandates.revoked')) view.reload();
  };
  return (
    <div className="dia-shares" id="project-mandates">
      <h3 className="pilot-subtitle">
        <Briefcase size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {d.mandats.length === 0 ? (
        <p className="inv-muted">{k('none')}</p>
      ) : (
        <ul className="business-documents">
          {d.mandats.map((m) => (
            <li key={m.id} className="business-document">
              <div>
                <strong>{m.cabinet}</strong> — {k(`purpose.${m.purpose}`)}
                <small> — {k('dates', { from: m.startsAt, to: m.endsAt })} — {k(`state.${m.etat}`)}</small>
              </div>
              {canManage && (m.etat === 'en_vigueur' || m.etat === 'a_venir') && (
                <Button type="button" onClick={() => revoke(m)}>
                  {k('revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form onSubmit={submit} className="inv-form">
          <label>
            {k('firm')}
            <select value={form.spaceId} onChange={(e) => setForm((f) => ({ ...f, spaceId: e.target.value }))} required>
              <option value="">{k('chooseFirm')}</option>
              {directory.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </label>
          <label>
            {k('purposeLabel')}
            <select value={form.purpose} onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}>
              {PURPOSES.map((x) => (
                <option key={x} value={x}>{k(`purpose.${x}`)}</option>
              ))}
            </select>
          </label>
          <label>
            {k('startsAt')}
            <input type="date" value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} required />
          </label>
          <label>
            {k('endsAt')}
            <input type="date" value={form.endsAt} onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))} required />
          </label>
          <label>
            <input type="checkbox" checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} /> {k('consent')}
          </label>
          <Button type="submit" variant="primary" disabled={!form.spaceId || !form.startsAt || !form.endsAt || !form.consent}>
            {k('grant')}
          </Button>
        </form>
      )}
    </div>
  );
}
