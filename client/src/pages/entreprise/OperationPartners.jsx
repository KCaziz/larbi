import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { CurrencySelect } from '../../components/fincludia/BusinessFields.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt F3 (2026-12-22) — what the carriers and the insurers add to an operation, as light functions: the policy of the
// operation (with its expiry and its claim), the catalogue of covers compared side by side with an indicative premium, a
// request for a quote, and the carrier invited by a link on this shipment only. FINCLUDIA sells no insurance and
// gives no firm offer: the screen says so. Nothing here shows a cost, a counterparty or a bank to a carrier.

const CLAIMS = ['none', 'declared', 'settled', 'rejected'];
const ROLES = ['forwarder', 'carrier'];

export default function OperationPartners({ op, write }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`partners.${key}`, options);
  const insurances = useApi(`/fin/entreprise/operations/${op.id}/assurances`);
  const carriers = useApi(`/fin/entreprise/operations/${op.id}/transporteurs`);
  const catalogue = useApi('/fin/entreprise/assurances/catalogue');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [link, setLink] = useState(null);
  const [policy, setPolicy] = useState({ insurer: '', policyNumber: '', coverage: '', insuredAmount: '', currency: 'DZD', expiresAt: '', file: null });
  const [invite, setInvite] = useState({ role: 'forwarder', name: '', organisation: '', email: '', consent: false });
  const [picked, setPicked] = useState([]);
  const [insuredValue, setInsuredValue] = useState('');
  const [comparison, setComparison] = useState(null);

  const act = async (work, done, after) => {
    setError(null);
    setMessage(null);
    try {
      await work();
      setMessage(k(done));
      after?.();
    } catch (err) {
      setError(k(`error.${err.details?.reason ?? 'generic'}`, { defaultValue: k('error.generic') }));
    }
  };
  const base = `/fin/entreprise/operations/${op.id}`;
  const money = (x, currency) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, currency ?? 'DZD'));

  const addPolicy = (e) => {
    e.preventDefault();
    const amount = policy.insuredAmount ? toMinorUnits(policy.insuredAmount, policy.currency) : null;
    const fields = { insurer: policy.insurer.trim(), policyNumber: policy.policyNumber.trim(), coverage: policy.coverage.trim(), expiresAt: policy.expiresAt };
    if (amount) Object.assign(fields, { insuredAmount: String(amount), currency: policy.currency });
    act(
      () => (policy.file ? api.upload(`${base}/assurances`, policy.file, { fields }) : api.post(`${base}/assurances`, fields)),
      'policyAdded',
      () => {
        setPolicy({ insurer: '', policyNumber: '', coverage: '', insuredAmount: '', currency: 'DZD', expiresAt: '', file: null });
        insurances.reload();
      },
    );
  };
  const compare = () =>
    act(
      async () => {
        const body = { coverIds: picked };
        const value = insuredValue ? toMinorUnits(insuredValue, 'DZD') : null;
        if (value) body.insuredValue = value;
        setComparison(await api.post('/fin/entreprise/assurances/comparer', body));
      },
      'compared',
    );
  const sendInvite = (e) => {
    e.preventDefault();
    const body = { role: invite.role, name: invite.name.trim(), validityDays: 30, consent: invite.consent };
    if (invite.organisation.trim()) body.organisation = invite.organisation.trim();
    if (invite.email.trim()) body.email = invite.email.trim();
    act(
      async () => {
        const answer = await api.post(`${base}/transporteurs`, body, { idempotencyKey: newIdempotencyKey() });
        setLink(`${window.location.origin}/invitation-expedition/${answer.secret}`);
      },
      'carrierInvited',
      () => {
        setInvite({ role: 'forwarder', name: '', organisation: '', email: '', consent: false });
        carriers.reload();
      },
    );
  };

  return (
    <section className="trade-partners" id={`op-partners-${op.id}`}>
      <h3 className="pilot-subtitle">{k('title')}</h3>
      {message && <p className="inv-note" role="status">{message}</p>}
      {error && <p className="form-error">{error}</p>}

      <h4>{k('policies')}</h4>
      {insurances.status === 'ready' && insurances.data.assurances.length === 0 && <p className="inv-muted">{k('noPolicy')}</p>}
      <ul className="trade-pieces">
        {(insurances.data?.assurances ?? []).map((p) => (
          <li key={p.id}>
            <span>
              {p.assureur} · {p.police} <span className="inv-muted">— {p.garantie}</span>
              {p.montantAssure && <span className="inv-muted"> · {money(p.montantAssure, p.devise)}</span>}
              {p.avertissements.map((w) => (
                <span key={w} className="business-document-warning"> {k(`warning.${w}`)}</span>
              ))}
            </span>
            <strong>{k(`state.${p.etat}`)} · {formatDate(i18n.language, p.echeance)}</strong>
            {write && (
              <select
                aria-label={k('claim')}
                value={p.sinistre.statut}
                onChange={(e) => {
                  const claimStatus = e.target.value;
                  if (claimStatus === 'none') return act(() => api.put(`${base}/assurances/${p.id}`, { claimStatus, claimNote: null, claimAmount: null }), 'policySaved', insurances.reload);
                  const claimNote = window.prompt(k('claimNote')) ?? '';
                  const body = { claimStatus, claimNote };
                  if (claimStatus === 'settled') {
                    const amount = toMinorUnits(window.prompt(k('claimAmount')) ?? '', p.devise ?? 'DZD');
                    if (amount) body.claimAmount = amount;
                  }
                  return act(() => api.put(`${base}/assurances/${p.id}`, body), 'policySaved', insurances.reload);
                }}
              >
                {CLAIMS.map((c) => (
                  <option key={c} value={c}>{k(`claims.${c}`)}</option>
                ))}
              </select>
            )}
            {p.fichier && (
              <Button type="button" variant="ghost" onClick={() => api.openFile(`${base}/assurances/${p.id}/fichier`)}>
                {k('openFile')}
              </Button>
            )}
            {write && (
              <Button type="button" variant="ghost" onClick={() => act(() => api.delete(`${base}/assurances/${p.id}`), 'policyRemoved', insurances.reload)}>
                {k('remove')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {write && (
        <form className="business-form" id={`op-policy-${op.id}`} onSubmit={addPolicy}>
          <div className="business-form-grid">
            <label>
              {fieldLabel(k('insurer'))}
              <input value={policy.insurer} maxLength={160} onChange={(e) => setPolicy({ ...policy, insurer: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(k('policyNumber'))}
              <input value={policy.policyNumber} maxLength={80} onChange={(e) => setPolicy({ ...policy, policyNumber: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(k('coverage'))}
              <input value={policy.coverage} maxLength={300} onChange={(e) => setPolicy({ ...policy, coverage: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(k('expiresAt'))}
              <input type="date" value={policy.expiresAt} onChange={(e) => setPolicy({ ...policy, expiresAt: e.target.value })} required />
            </label>
            <AmountField id={`op-policy-amount-${op.id}`} label={k('insuredAmount')} currency={policy.currency} value={policy.insuredAmount} onChange={(v) => setPolicy({ ...policy, insuredAmount: v })} />
            <label>
              {fieldLabel(k('currency'))}
              <CurrencySelect value={policy.currency} onChange={(v) => setPolicy({ ...policy, currency: v })} />
            </label>
            <label>
              {fieldLabel(k('policyFile'))}
              <input type="file" onChange={(e) => setPolicy({ ...policy, file: e.target.files?.[0] ?? null })} />
            </label>
          </div>
          <Button type="submit">{k('addPolicy')}</Button>
        </form>
      )}

      <h4>{k('catalogue')}</h4>
      <p className="inv-muted inv-note">{k('noSale')}</p>
      {catalogue.status === 'ready' && catalogue.data.couvertures.length === 0 && <p className="inv-muted">{k('noCover')}</p>}
      {catalogue.status === 'ready' && catalogue.data.couvertures.length > 0 && (
        <>
          <ul className="trade-pieces" id={`op-covers-${op.id}`}>
            {catalogue.data.couvertures.map((c) => (
              <li key={c.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={picked.includes(c.id)}
                    disabled={!picked.includes(c.id) && picked.length >= 3}
                    onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))}
                  />{' '}
                  {c.assureur} · {c.produit}
                </label>
                <span className="inv-muted">{k('source', { source: c.source, date: formatDate(i18n.language, c.dateSource) })}</span>
                {c.perime && <span className="business-document-warning">{k('sourceStale')}</span>}
              </li>
            ))}
          </ul>
          <div className="business-form-grid">
            <AmountField id={`op-cover-value-${op.id}`} label={k('valueToInsure')} currency="DZD" value={insuredValue} onChange={setInsuredValue} />
          </div>
          <Button type="button" disabled={picked.length < 2} onClick={compare}>{k('compare')}</Button>
        </>
      )}
      {comparison && (
        <div className="table-scroll" id={`op-compare-${op.id}`}>
          <table className="business-table">
            <thead>
              <tr>
                <th>{k('criterion')}</th>
                {comparison.couvertures.map((c) => (
                  <th key={c.id}>{c.assureur} · {c.produit}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{k('indicativeRate')}</td>
                {comparison.couvertures.map((c) => (
                  <td key={c.id}>{c.tauxIndicatif === null ? t('fincludia.notComputed') : `${c.tauxIndicatif} %`}</td>
                ))}
              </tr>
              <tr>
                <td>{k('indicativePremium')}</td>
                {comparison.couvertures.map((c) => (
                  <td key={c.id}>
                    {money(c.primeIndicative, 'DZD')}
                    {comparison.meilleurs.primeIndicative === c.id && <strong> · {k('lowest')}</strong>}
                  </td>
                ))}
              </tr>
              {comparison.garanties.map((g) => (
                <tr key={`g-${g.libelle}`}>
                  <td>{g.libelle}</td>
                  {comparison.couvertures.map((c) => (
                    <td key={c.id}>{g.parCouverture[c.id] ? k('covered') : '—'}</td>
                  ))}
                </tr>
              ))}
              {comparison.exclusions.map((g) => (
                <tr key={`x-${g.libelle}`}>
                  <td>{k('excluded', { label: g.libelle })}</td>
                  {comparison.couvertures.map((c) => (
                    <td key={c.id}>{g.parCouverture[c.id] ? k('yes') : '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="inv-muted inv-note">{k('notAnOffer')}</p>
          {write && (
            <div className="inv-actions">
              {comparison.couvertures.map((c) => (
                <Button
                  key={c.id}
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    const body = { coverId: c.id, operationId: op.id };
                    const value = insuredValue ? toMinorUnits(insuredValue, 'DZD') : null;
                    if (value) Object.assign(body, { insuredValue: value, currency: 'DZD' });
                    return act(() => api.post('/fin/entreprise/assurances/devis', body, { idempotencyKey: newIdempotencyKey() }), 'quoteAsked');
                  }}
                >
                  {k('askQuote', { insurer: c.assureur })}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      <h4>{k('carriers')}</h4>
      <p className="inv-muted inv-note">{k('carrierNote')}</p>
      {carriers.status === 'ready' && carriers.data.transporteurs.length === 0 && <p className="inv-muted">{k('noCarrier')}</p>}
      <ul className="trade-pieces">
        {(carriers.data?.transporteurs ?? []).map((c) => (
          <li key={c.id}>
            <span>
              {c.nom} <span className="inv-muted">— {k(`role.${c.role}`)}{c.organisme ? ` · ${c.organisme}` : ''}</span>
              <span className="inv-muted"> · {k('views', { count: c.consultations })}</span>
            </span>
            <strong>{k(`carrierState.${c.statut}`)}</strong>
            {c.jalons.map((m) => (
              <span key={`${m.jalon}-${m.le}`} className="inv-muted"> · {k(`milestone.${m.jalon}`)} {formatDate(i18n.language, m.le)}</span>
            ))}
            {c.preuves.map((p) => (
              <Button key={p.id} type="button" variant="ghost" onClick={() => api.openFile(`${base}/transporteurs/${c.id}/preuves/${p.id}/fichier`)}>
                {k('openProof', { date: formatDate(i18n.language, p.le) })}
              </Button>
            ))}
            {write && c.statut === 'actif' && (
              <Button type="button" variant="ghost" onClick={() => act(() => api.delete(`${base}/transporteurs/${c.id}`), 'carrierRevoked', carriers.reload)}>
                {k('revoke')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {write && (
        <form className="business-form" id={`op-carrier-${op.id}`} onSubmit={sendInvite}>
          <div className="business-form-grid">
            <label>
              {fieldLabel(k('carrierRole'))}
              <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{k(`role.${r}`)}</option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(k('carrierName'))}
              <input value={invite.name} minLength={2} maxLength={160} onChange={(e) => setInvite({ ...invite, name: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(k('carrierOrganisation'))}
              <input value={invite.organisation} maxLength={160} onChange={(e) => setInvite({ ...invite, organisation: e.target.value })} />
            </label>
            <label>
              {fieldLabel(k('carrierEmail'))}
              <input type="email" value={invite.email} maxLength={190} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
            </label>
          </div>
          <label className="pilot-inline">
            <input id={`op-carrier-consent-${op.id}`} type="checkbox" checked={invite.consent} onChange={(e) => setInvite({ ...invite, consent: e.target.checked })} required />
            <span>{k('consent')}</span>
          </label>
          <Button type="submit">{k('inviteCarrier')}</Button>
        </form>
      )}
      {link && (
        <p className="business-document-warning" id={`op-carrier-link-${op.id}`}>
          {k('linkOnce')} <code>{link}</code>
        </p>
      )}
    </section>
  );
}
