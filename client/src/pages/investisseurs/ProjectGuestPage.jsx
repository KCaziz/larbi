import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import '../entreprise/Business.css';
import '../entreprise/Watch.css';

// test.txt D9 (2026-12-22) — a project as its guest reads it: the independent controller (PRT-032) or the financer
// (PRT-019). No account, the link only. The controller declares his independence, accepts or refuses a proof, asks
// for a correction and files a report; the financer returns a status. FINCLUDIA certifies nothing and grants
// nothing: the screen says so. An expired or revoked link says so; the server answers no-store.

const CONTROLLER_STATUSES = ['conform', 'reserves', 'nonconform'];
const FINANCER_STATUSES = ['received', 'in_review', 'more_info', 'decided_outside'];

export default function ProjectGuestPage() {
  const { t, i18n } = useTranslation();
  const { secret } = useParams();
  const k = (key, options) => t(`guestPublic.${key}`, options);
  const [state, setState] = useState({ status: 'loading' });
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [declaration, setDeclaration] = useState('');
  const [row, setRow] = useState({});
  const [report, setReport] = useState({ status: 'conform', note: '' });
  const [financer, setFinancer] = useState({ status: 'received', note: '' });
  useDocumentMeta(k('title'));

  const load = useCallback(async () => {
    try {
      setState({ status: 'ok', data: await api.get(`/invites-projet/${encodeURIComponent(secret)}`) });
    } catch (err) {
      setState({ status: err.status === 410 ? 'expired' : 'missing' });
    }
  }, [secret]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first read of the link
    load();
  }, [load]);

  const send = async (path, body, done) => {
    setError(null);
    setMessage(null);
    try {
      const s = encodeURIComponent(secret);
      if (path === 'independance') await api.post(`/invites-projet/${s}/independance`, body);
      else if (path === 'decisions') await api.post(`/invites-projet/${s}/decisions`, body);
      else if (path === 'rapport') await api.post(`/invites-projet/${s}/rapport`, body);
      else await api.post(`/invites-projet/${s}/statut`, body);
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
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, d.projet.devise));
  const controller = d.role === 'controller';
  const declared = Boolean(d.invite.independance);

  return (
    <main className="investor-public" id="project-guest-page">
      <h1>
        <ShieldCheck size={22} aria-hidden="true" /> {d.projet.nom}
      </h1>
      <p className="watch-ref">
        {k('meta', { company: d.entreprise, role: k(`role.${d.role}`), name: d.invite.nom, until: formatDate(i18n.language, d.invite.expireLe) })}
      </p>
      <p className="business-document-warning">{k(controller ? 'noCertification' : 'noGrant')}</p>
      {message && <p className="inv-note" role="status">{message}</p>}
      {error && <p className="form-error">{error}</p>}

      <section>
        <h2>{k('project')}</h2>
        <ul className="trade-pieces">
          <li><span>{k('purpose')}</span><strong>{d.invite.objet}</strong></li>
          <li><span>{k('budget')}</span><strong>{money(d.projet.budget)}</strong></li>
          <li><span>{k('funds')}</span><strong>{money(d.projet.fondsConfirmes)}</strong></li>
          <li><span>{k('spent')}</span><strong>{money(d.projet.depense)}</strong></li>
          {d.projet.echeance && <li><span>{k('target')}</span><strong>{formatDate(i18n.language, d.projet.echeance)}</strong></li>}
        </ul>
      </section>

      {d.jalons.length > 0 && (
        <section>
          <h2>{k('milestones')}</h2>
          <ul className="trade-pieces">
            {d.jalons.map((m) => (
              <li key={m.id}>
                <span>{m.label}{m.dueAt && <span className="inv-muted"> · {formatDate(i18n.language, m.dueAt)}</span>}</span>
                <strong>{k(`milestoneStatus.${m.status}`, { defaultValue: m.status })}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!controller && d.financements.length > 0 && (
        <section>
          <h2>{k('fundings')}</h2>
          <ul className="trade-pieces">
            {d.financements.map((f, i) => (
              <li key={i}><span>{f.label}</span><strong>{formatMoney(i18n.language, f.amount, f.currency)}</strong></li>
            ))}
          </ul>
        </section>
      )}

      {controller && !declared && (
        <section>
          <h2>{k('independenceTitle')}</h2>
          <p>{k('independenceText')}</p>
          <form
            className="business-form"
            id="guest-independence"
            onSubmit={(e) => {
              e.preventDefault();
              send('independance', { declaration: declaration.trim() }, 'independenceDone');
            }}
          >
            <label>
              {fieldLabel(k('declaration'))}
              <textarea id="gp-declaration" rows={4} minLength={20} maxLength={600} value={declaration} onChange={(e) => setDeclaration(e.target.value)} required />
            </label>
            <Button type="submit" variant="secondary">{k('declare')}</Button>
          </form>
        </section>
      )}

      {controller && declared && (
        <>
          <section>
            <h2>{k('proofs')}</h2>
            <p className="inv-muted">{k('verification', d.verification)}</p>
            <div className="pilot-table-wrap">
              <table className="pilot-table" id="guest-expenses">
                <thead>
                  <tr>
                    <th scope="col">{k('expense')}</th>
                    <th scope="col">{k('amount')}</th>
                    <th scope="col">{k('proof')}</th>
                    <th scope="col">{k('decision')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.depenses.map((e) => {
                    const r = row[e.id] ?? { decision: 'accept', note: '' };
                    return (
                      <tr key={e.id} data-expense={e.id}>
                        <td>
                          {e.libelle}
                          <br />
                          <span className="inv-muted">{[e.fournisseur, formatDate(i18n.language, e.date)].filter(Boolean).join(' · ')}</span>
                        </td>
                        <td>{formatMoney(i18n.language, e.montant, e.devise)}</td>
                        <td>{e.preuve ?? '—'}</td>
                        <td>
                          {e.decision && (
                            <p className="inv-muted">
                              {k(`decisionKind.${e.decision.type}`)}{e.decision.note ? ` — ${e.decision.note}` : ''}
                            </p>
                          )}
                          <form
                            className="firm-row"
                            onSubmit={(ev) => {
                              ev.preventDefault();
                              send('decisions', { expenseId: e.id, decision: r.decision, note: r.note.trim() || null }, 'decisionDone');
                              setRow((p) => ({ ...p, [e.id]: { decision: 'accept', note: '' } }));
                            }}
                          >
                            <select aria-label={k('decision')} value={r.decision} onChange={(ev) => setRow((p) => ({ ...p, [e.id]: { ...r, decision: ev.target.value } }))}>
                              <option value="accept">{k('decisionKind.accept')}</option>
                              <option value="reject">{k('decisionKind.reject')}</option>
                              <option value="correction">{k('decisionKind.correction')}</option>
                            </select>
                            <input aria-label={k('note')} placeholder={k('note')} value={r.note} maxLength={500} onChange={(ev) => setRow((p) => ({ ...p, [e.id]: { ...r, note: ev.target.value } }))} />
                            <Button type="submit" variant="ghost">{k('record')}</Button>
                          </form>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2>{k('reportTitle')}</h2>
            {d.rapport && (
              <p className="inv-note">
                {k('lastReport', { status: k(`reportStatus.${d.rapport.statut}`), date: formatDate(i18n.language, d.rapport.le) })}{d.rapport.note ? ` — ${d.rapport.note}` : ''}
              </p>
            )}
            <form
              className="business-form"
              id="guest-report"
              onSubmit={(e) => {
                e.preventDefault();
                send('rapport', { status: report.status, note: report.note.trim() || null }, 'reportDone');
              }}
            >
              <label>
                {fieldLabel(k('reportField'))}
                <select id="gp-report" value={report.status} onChange={(e) => setReport((p) => ({ ...p, status: e.target.value }))}>
                  {CONTROLLER_STATUSES.map((s) => (
                    <option key={s} value={s}>{k(`reportStatus.${s}`)}</option>
                  ))}
                </select>
              </label>
              <label>
                {fieldLabel(k('note'))}
                <input id="gp-report-note" value={report.note} maxLength={500} onChange={(e) => setReport((p) => ({ ...p, note: e.target.value }))} />
              </label>
              <Button type="submit" variant="secondary">{k('fileReport')}</Button>
            </form>
          </section>
        </>
      )}

      {!controller && (
        <section>
          <h2>{k('statusTitle')}</h2>
          {d.statutFinanceur && (
            <p className="inv-note">
              {k('lastStatus', { status: k(`financerStatus.${d.statutFinanceur.statut}`), date: formatDate(i18n.language, d.statutFinanceur.le) })}{d.statutFinanceur.note ? ` — ${d.statutFinanceur.note}` : ''}
            </p>
          )}
          <form
            className="business-form"
            id="guest-status"
            onSubmit={(e) => {
              e.preventDefault();
              send('statut', { status: financer.status, note: financer.note.trim() || null }, 'statusDone');
            }}
          >
            <label>
              {fieldLabel(k('statusField'))}
              <select id="gp-status" value={financer.status} onChange={(e) => setFinancer((p) => ({ ...p, status: e.target.value }))}>
                {FINANCER_STATUSES.map((s) => (
                  <option key={s} value={s}>{k(`financerStatus.${s}`)}</option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(k('note'))}
              <input id="gp-status-note" value={financer.note} maxLength={500} onChange={(e) => setFinancer((p) => ({ ...p, note: e.target.value }))} />
            </label>
            <Button type="submit" variant="secondary">{k('returnStatus')}</Button>
          </form>
        </section>
      )}
    </main>
  );
}
