import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, UserCheck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt D9 (2026-12-22) — the owner's side of PRT-032 / PRT-019: invite an independent controller or a financer to
// ONE project, with the owner's consent, by a link shown once; follow what they did; revoke. Nothing here gives a
// guest an account or any other project.

const blank = { role: 'controller', name: '', organisation: '', email: '', purpose: '', validityDays: '30', consent: false };

export default function ProjectGuests({ base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.guests.${key}`, options);
  const list = useApi(`${base}/invites`);
  const [form, setForm] = useState(blank);
  const [key, setKey] = useState(newIdempotencyKey);
  const [link, setLink] = useState(null);
  const [error, setError] = useState(null);
  const set = (field) => (value) => setForm((p) => ({ ...p, [field]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const made = await api.post(`${base}/invites`, {
        role: form.role,
        name: form.name.trim(),
        organisation: form.organisation.trim() || null,
        email: form.email.trim() || null,
        purpose: form.purpose.trim(),
        validityDays: Math.round(Number(form.validityDays)),
        consent: form.consent,
      }, { idempotencyKey: key });
      setLink(`${window.location.origin}/invitation-projet/${made.secret}`);
      setKey(newIdempotencyKey());
      setForm(blank);
      list.reload();
    } catch (err) {
      setError(invoicingError(t, err));
    }
  };
  const revoke = async (id) => {
    setError(null);
    try {
      await api.delete(`${base}/invites/${id}`);
      list.reload();
    } catch (err) {
      setError(invoicingError(t, err));
    }
  };

  const invites = list.data?.invites ?? [];
  return (
    <div className="dia-shares" id="project-guests">
      <h3 className="pilot-subtitle">
        <UserCheck size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {invites.length === 0 ? (
        <p className="business-empty">{k('none')}</p>
      ) : (
        <ul className="trade-pieces">
          {invites.map((g) => (
            <li key={g.id} data-guest={g.id}>
              <span>
                <strong>{g.nom}</strong>
                {g.organisme && <> · {g.organisme}</>} · {k(`role.${g.role}`)} · {k(`status.${g.statut}`)}
                <span className="inv-muted"> · {k('until', { date: formatDate(i18n.language, g.expireLe) })} · {k('views', { count: g.consultations })}</span>
                <br />
                <span className="inv-muted">{g.objet}</span>
                {g.role === 'controller' && (
                  <>
                    <br />
                    <span className="inv-muted">
                      {g.independance ? k('independent', { date: formatDate(i18n.language, g.independance.le) }) : k('notIndependent')}
                      {g.verification && <> · {k('verification', g.verification)}</>}
                      {g.rapport && <> · {k('report')} : {k(`reportStatus.${g.rapport.statut}`)}{g.rapport.note ? ` — ${g.rapport.note}` : ''}</>}
                    </span>
                  </>
                )}
                {g.role === 'financer' && g.statutFinanceur && (
                  <>
                    <br />
                    <span className="inv-muted">{k('financerStatus')} : {k(`financerStatuses.${g.statutFinanceur.statut}`)}{g.statutFinanceur.note ? ` — ${g.statutFinanceur.note}` : ''}</span>
                  </>
                )}
              </span>
              {g.statut === 'actif' && (
                <Button type="button" variant="ghost" onClick={() => revoke(g.id)}>
                  {t('business.org.revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {link && (
        <p className="inv-note" id="project-guest-link">
          <Link2 size={14} aria-hidden="true" /> {k('linkOnce')} <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label={k('linkLabel')} />
        </p>
      )}
      <form className="business-form business-payment" id="project-guest-form" onSubmit={submit}>
        <label>
          {fieldLabel(k('roleField'))}
          <select id="pg-role" value={form.role} onChange={(e) => set('role')(e.target.value)}>
            <option value="controller">{k('role.controller')}</option>
            <option value="financer">{k('role.financer')}</option>
          </select>
        </label>
        <label>
          {fieldLabel(k('name'))}
          <input id="pg-name" value={form.name} onChange={(e) => set('name')(e.target.value)} minLength={2} maxLength={160} required />
        </label>
        <label>
          {fieldLabel(k('organisation'))}
          <input id="pg-organisation" value={form.organisation} onChange={(e) => set('organisation')(e.target.value)} maxLength={160} />
        </label>
        <label>
          {fieldLabel(k('email'))}
          <input id="pg-email" type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} maxLength={190} />
        </label>
        <label>
          {fieldLabel(k('purpose'))}
          <input id="pg-purpose" value={form.purpose} onChange={(e) => set('purpose')(e.target.value)} minLength={3} maxLength={200} required />
        </label>
        <label>
          {fieldLabel(k('validityDays'))}
          <input id="pg-days" type="number" min="1" max="180" step="1" value={form.validityDays} onChange={(e) => set('validityDays')(e.target.value)} required />
        </label>
        <label className="check-row">
          <input id="pg-consent" type="checkbox" checked={form.consent} onChange={(e) => set('consent')(e.target.checked)} required />
          <span>{fieldLabel(k(`consent.${form.role}`))}</span>
        </label>
        <Button type="submit" variant="secondary">
          {k('invite')}
        </Button>
      </form>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
