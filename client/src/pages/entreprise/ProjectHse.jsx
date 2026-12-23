import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HardHat } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';

// QUESTIONS_AU_CLIENT point 7 (validated 2026-12-22) — the HSE and technical register of the project. A closed line stays in
// the register; an open major non-conformity blocks the reception of the project.

const KINDS = ['risque', 'inspection', 'non_conformite', 'autorisation'];
const CATEGORIES = ['incendie', 'electrique', 'chimique', 'chute', 'mecanique', 'bruit', 'environnement', 'autre'];
const EMPTY = { kind: 'risque', label: '', category: '', measure: '', heldAt: '', result: '', severity: 'mineur', correctiveAction: '', expiresAt: '' };

export default function ProjectHse({ base, run }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectHse.${key}`, options);
  const view = useApi(`${base}/hse`);
  const [form, setForm] = useState(EMPTY);
  const [key, setKey] = useState(newIdempotencyKey());
  const [fix, setFix] = useState({});
  const d = view.data;
  if (!d) return null;
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const body = { kind: form.kind, label: form.label.trim() };
    if (form.category) body.category = form.category;
    if (form.measure.trim()) body.measure = form.measure.trim();
    if (form.kind === 'inspection') Object.assign(body, { heldAt: form.heldAt || null, result: form.result.trim() || null });
    if (form.kind === 'non_conformite') Object.assign(body, { severity: form.severity, correctiveAction: form.correctiveAction.trim() || null });
    if (form.kind === 'autorisation') body.expiresAt = form.expiresAt || null;
    const ok = await run(() => api.post(`${base}/hse`, body, { idempotencyKey: key }), 'business.projectHse.saved');
    if (ok) {
      setForm(EMPTY);
      setKey(newIdempotencyKey());
      view.reload();
    }
  };
  const close = async (item) => {
    const body = fix[item.id]?.trim() ? { correctiveAction: fix[item.id].trim() } : {};
    if (await run(() => api.put(`${base}/hse/${item.id}/cloture`, body), 'business.projectHse.closed')) view.reload();
  };
  return (
    <div className="dia-shares" id="project-hse" data-reception-blocked={d.receptionBloquee ? 'yes' : 'no'}>
      <h3 className="pilot-subtitle">
        <HardHat size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {d.alertes.length > 0 && (
        <ul>
          {d.alertes.map((a, i) => (
            <li key={`${a.cle}-${i}`} className="is-alert">{k(`alert.${a.cle}`, a)}</li>
          ))}
        </ul>
      )}
      {KINDS.map((kind) => {
        const rows = d.elements.filter((x) => x.kind === kind);
        if (rows.length === 0) return null;
        return (
          <div key={kind}>
            <h4>{k(`kind.${kind}`)}</h4>
            <ul className="business-documents">
              {rows.map((x) => (
                <li key={x.id} className={`business-document${x.status === 'open' && x.severity === 'majeur' ? ' is-alert' : ''}`}>
                  <div>
                    <strong>{x.label}</strong>
                    {x.category && <small> — {k(`category.${x.category}`)}</small>}
                    {x.severity && <small> — {k(`severity.${x.severity}`)}</small>}
                    {x.heldAt && <small> — {k('heldOn', { date: x.heldAt })}</small>}
                    {x.expiresAt && <small> — {k('expiresOn', { date: x.expiresAt })}</small>}
                    {x.measure && <p className="inv-muted">{x.measure}</p>}
                    {x.result && <p className="inv-muted">{x.result}</p>}
                    {x.correctiveAction && <p className="inv-muted">{k('corrective')} : {x.correctiveAction}</p>}
                    <small>{x.status === 'open' ? k('open') : k('closedOn', { date: x.closedAt })}</small>
                  </div>
                  {x.status === 'open' && (
                    <div>
                      {x.kind === 'non_conformite' && !x.correctiveAction && (
                        <input aria-label={k('corrective')} value={fix[x.id] ?? ''} onChange={(e) => setFix((f) => ({ ...f, [x.id]: e.target.value }))} />
                      )}
                      <Button type="button" onClick={() => close(x)}>
                        {k('close')}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <form onSubmit={submit} className="inv-form">
        <label>
          {k('kindLabel')}
          <select value={form.kind} onChange={set('kind')}>
            {KINDS.map((x) => (
              <option key={x} value={x}>{k(`kind.${x}`)}</option>
            ))}
          </select>
        </label>
        <label>
          {k('label')}
          <input value={form.label} onChange={set('label')} required maxLength={200} />
        </label>
        <label>
          {k('categoryLabel')}
          <select value={form.category} onChange={set('category')}>
            <option value="">—</option>
            {CATEGORIES.map((x) => (
              <option key={x} value={x}>{k(`category.${x}`)}</option>
            ))}
          </select>
        </label>
        <label>
          {k('measure')}
          <input value={form.measure} onChange={set('measure')} maxLength={1000} />
        </label>
        {form.kind === 'inspection' && (
          <>
            <label>
              {k('heldAt')}
              <input type="date" value={form.heldAt} onChange={set('heldAt')} required />
            </label>
            <label>
              {k('result')}
              <input value={form.result} onChange={set('result')} maxLength={500} />
            </label>
          </>
        )}
        {form.kind === 'non_conformite' && (
          <>
            <label>
              {k('severityLabel')}
              <select value={form.severity} onChange={set('severity')}>
                <option value="mineur">{k('severity.mineur')}</option>
                <option value="majeur">{k('severity.majeur')}</option>
              </select>
            </label>
            <label>
              {k('corrective')}
              <input value={form.correctiveAction} onChange={set('correctiveAction')} maxLength={1000} />
            </label>
          </>
        )}
        {form.kind === 'autorisation' && (
          <label>
            {k('expiresAt')}
            <input type="date" value={form.expiresAt} onChange={set('expiresAt')} required />
          </label>
        )}
        <Button type="submit" variant="primary" disabled={!form.label.trim()}>
          {k('add')}
        </Button>
      </form>
    </div>
  );
}
