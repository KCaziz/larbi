import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';

// QUESTIONS_AU_CLIENT point 8 (validated 2026-12-22) — the label request (filing date, organism, pieces, status) and its
// decision (date and number). The label lasts 4 years, renewable 2 years; a reminder shows 90 days before its end.

const NEXT = { deposee: ['instruction', 'accordee', 'refusee'], instruction: ['accordee', 'refusee'], accordee: [], refusee: [] };

export function LabelRequestsSection({ can, run }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.labelRequests.${key}`, options);
  const view = useApi('/fin/entreprise/label');
  const [form, setForm] = useState({ filedAt: '', organism: '', pieces: '' });
  const [decision, setDecision] = useState({});
  const [key, setKey] = useState(newIdempotencyKey());
  const d = view.data;
  if (!d) return null;
  const write = can('org.update');
  const file = async (e) => {
    e.preventDefault();
    const pieces = form.pieces.split('\n').map((x) => x.trim()).filter(Boolean);
    if (await run(() => api.post('/fin/entreprise/label/demandes', { filedAt: form.filedAt, organism: form.organism.trim(), pieces }, { idempotencyKey: key }), 'business.labelRequests.saved')) {
      setForm({ filedAt: '', organism: '', pieces: '' });
      setKey(newIdempotencyKey());
      view.reload();
    }
  };
  const decide = async (r, status) => {
    const x = decision[r.id] ?? {};
    const body = { version: r.version, status };
    if (status !== 'instruction') body.decidedAt = x.decidedAt || null;
    if (status === 'accordee') body.decisionNumber = x.number?.trim() || null;
    if (await run(() => api.put(`/fin/entreprise/label/demandes/${r.id}`, body), 'business.labelRequests.saved')) view.reload();
  };
  const edit = (id, field) => (e) => setDecision((s) => ({ ...s, [id]: { ...s[id], [field]: e.target.value } }));
  return (
    <section aria-labelledby="label-title">
      <h2 id="label-title">
        <Award size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <p>
        {d.label ? k(d.label.actif ? 'current' : 'expired', { from: d.label.obtenuLe, to: d.label.finLe, years: d.label.annees }) : k('noLabel')}
      </p>
      {d.rappel && <p className="is-alert">{k('reminder', { date: d.rappel.finLe, days: d.rappel.jours })}</p>}
      {d.demandes.length > 0 && (
        <ul className="business-documents">
          {d.demandes.map((r) => (
            <li key={r.id} className="business-document">
              <div>
                <strong>{r.organism}</strong> — {k('filedOn', { date: r.filedAt })} — {k(`status.${r.status}`)}
                {r.decisionNumber && <small> — {k('decision', { number: r.decisionNumber, date: r.decidedAt })}</small>}
                {r.pieces.length > 0 && <p className="inv-muted">{k('pieces')} : {r.pieces.join(', ')}</p>}
              </div>
              {write && NEXT[r.status].length > 0 && (
                <div>
                  <input type="date" aria-label={k('decidedAt')} value={decision[r.id]?.decidedAt ?? ''} onChange={edit(r.id, 'decidedAt')} />
                  <input aria-label={k('number')} placeholder={k('number')} value={decision[r.id]?.number ?? ''} onChange={edit(r.id, 'number')} maxLength={60} />
                  {NEXT[r.status].map((s) => (
                    <Button key={s} type="button" onClick={() => decide(r, s)}>
                      {k(`to.${s}`)}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {write && (
        <form onSubmit={file} className="inv-form">
          <label>
            {k('filedAt')}
            <input type="date" value={form.filedAt} onChange={(e) => setForm((f) => ({ ...f, filedAt: e.target.value }))} required />
          </label>
          <label>
            {k('organism')}
            <input value={form.organism} onChange={(e) => setForm((f) => ({ ...f, organism: e.target.value }))} required maxLength={160} />
          </label>
          <label>
            {k('piecesHint')}
            <textarea value={form.pieces} onChange={(e) => setForm((f) => ({ ...f, pieces: e.target.value }))} rows={3} />
          </label>
          <Button type="submit" variant="primary" disabled={!form.filedAt || !form.organism.trim()}>
            {k('file')}
          </Button>
        </form>
      )}
    </section>
  );
}
