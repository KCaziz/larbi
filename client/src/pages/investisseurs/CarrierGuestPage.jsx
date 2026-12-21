import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import '../entreprise/Business.css';
import '../entreprise/Watch.css';

// test.txt F3a (2026-12-22) — a shipment as its carrier or forwarder reads it. No account, the link only, and only this
// shipment: its reference, its place and its dates, the two documents asked of him (the transport document, the packing
// list). Never a cost, a counterparty, a bank or a margin. He records the milestones and sends a proof; the link ends
// when the goods are received. An expired, revoked or ended link says so; the server answers no-store.

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function CarrierGuestPage() {
  const { t, i18n } = useTranslation();
  const { secret } = useParams();
  const k = (key, options) => t(`carrierPublic.${key}`, options);
  const [state, setState] = useState({ status: 'loading' });
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [step, setStep] = useState({ milestone: 'pickup', occurredAt: today(), note: '' });
  const [proof, setProof] = useState({ note: '', file: null });
  useDocumentMeta(k('title'));

  const load = useCallback(async () => {
    try {
      setState({ status: 'ok', data: await api.get(`/invites-expedition/${encodeURIComponent(secret)}`) });
    } catch (err) {
      setState({ status: err.status === 410 ? 'expired' : 'missing' });
    }
  }, [secret]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first read of the link
    load();
  }, [load]);

  const run = async (work, done) => {
    setError(null);
    setMessage(null);
    try {
      await work();
      setMessage(k(done));
      await load();
    } catch (err) {
      setError(k(`error.${err.details?.reason ?? 'generic'}`, { defaultValue: k('error.generic') }));
    }
  };

  if (state.status === 'loading') return <LoadingState />;
  if (state.status !== 'ok') {
    return (
      <main className="investor-public">
        <h1>{k('title')}</h1>
        <p className="business-document-warning">{k(state.status === 'expired' ? 'expired' : 'missing')}</p>
      </main>
    );
  }
  const d = state.data;
  const s = encodeURIComponent(secret);

  return (
    <main className="investor-public" id="carrier-guest-page">
      <h1>
        <Truck size={22} aria-hidden="true" /> {d.expedition.reference}
      </h1>
      <p className="watch-ref">{k('meta', { company: d.entreprise, role: k(`role.${d.role}`), name: d.invite.nom, until: formatDate(i18n.language, d.invite.expireLe) })}</p>
      <p className="business-document-warning">{k('scope')}</p>
      {message && <p className="inv-note" role="status">{message}</p>}
      {error && <p className="form-error">{error}</p>}

      <section>
        <h2>{k('shipment')}</h2>
        <ul className="trade-pieces">
          <li><span>{k('label')}</span><strong>{d.expedition.libelle}</strong></li>
          <li><span>{k('country')}</span><strong>{d.expedition.pays}</strong></li>
          {d.expedition.incoterm && <li><span>{k('incoterm')}</span><strong>{d.expedition.incoterm}{d.expedition.lieuNomme ? ` ${d.expedition.lieuNomme}` : ''}</strong></li>}
          {d.expedition.dateEnvisagee && <li><span>{k('planned')}</span><strong>{formatDate(i18n.language, d.expedition.dateEnvisagee)}</strong></li>}
        </ul>
      </section>

      <section>
        <h2>{k('pieces')}</h2>
        <ul className="trade-pieces">
          {d.piecesDemandees.map((p) => (
            <li key={p.type}><span>{k(`piece.${p.type}`)}</span><strong>{k(`pieceStatus.${p.statut}`, { defaultValue: p.statut })}</strong></li>
          ))}
        </ul>
      </section>

      {d.jalons.length > 0 && (
        <section>
          <h2>{k('done')}</h2>
          <ul className="trade-pieces" id="carrier-milestones">
            {d.jalons.map((m) => (
              <li key={`${m.jalon}-${m.le}`}>
                <span>{k(`milestone.${m.jalon}`)}{m.note && <span className="inv-muted"> · {m.note}</span>}</span>
                <strong>{formatDate(i18n.language, m.le)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>{k('addMilestone')}</h2>
        <form
          className="business-form"
          id="carrier-step"
          onSubmit={(e) => {
            e.preventDefault();
            const body = { milestone: step.milestone, occurredAt: step.occurredAt };
            if (step.note.trim()) body.note = step.note.trim();
            run(() => api.post(`/invites-expedition/${s}/jalons`, body), 'milestoneDone');
          }}
        >
          <div className="business-form-grid">
            <label>
              {fieldLabel(k('milestoneLabel'))}
              <select value={step.milestone} onChange={(e) => setStep({ ...step, milestone: e.target.value })}>
                {d.jalonsPossibles.map((m) => (
                  <option key={m} value={m}>{k(`milestone.${m}`)}</option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(k('date'))}
              <input type="date" max={today()} value={step.occurredAt} onChange={(e) => setStep({ ...step, occurredAt: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(k('note'))}
              <input value={step.note} maxLength={300} onChange={(e) => setStep({ ...step, note: e.target.value })} />
            </label>
          </div>
          <Button type="submit">{k('record')}</Button>
        </form>
      </section>

      <section>
        <h2>{k('sendProof')}</h2>
        {d.preuves.length > 0 && <p className="inv-muted">{k('proofsSent', { count: d.preuves.length })}</p>}
        <form
          className="business-form"
          id="carrier-proof"
          onSubmit={(e) => {
            e.preventDefault();
            if (!proof.file) return;
            const fields = proof.note.trim() ? { note: proof.note.trim() } : {};
            run(() => api.upload(`/invites-expedition/${s}/preuve`, proof.file, { fields }), 'proofDone').then(() => setProof({ note: '', file: null }));
          }}
        >
          <div className="business-form-grid">
            <label>
              {fieldLabel(k('file'))}
              <input type="file" onChange={(e) => setProof({ ...proof, file: e.target.files?.[0] ?? null })} required />
            </label>
            <label>
              {fieldLabel(k('proofNote'))}
              <input value={proof.note} maxLength={300} onChange={(e) => setProof({ ...proof, note: e.target.value })} />
            </label>
          </div>
          <Button type="submit">{k('send')}</Button>
        </form>
      </section>
    </main>
  );
}
