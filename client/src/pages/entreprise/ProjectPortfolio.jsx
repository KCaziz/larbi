import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-U (2026-12-23) — consolidating projects. Read only: nothing is stored. A project in another currency enters
// only with a rate, its source and its date; a cost shared by several projects is added once.

export default function ProjectPortfolio({ currency }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectPortfolio.${key}`, options);
  const list = useApi('/fin/entreprise/projets');
  const [rates, setRates] = useState([]);
  const [costs, setCosts] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const projects = list.data?.projets ?? [];
  if (projects.length < 2) return null;
  const today = new Date().toISOString().slice(0, 10);
  const run = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const body = {
        currency,
        rates: rates.filter((r) => r.currency && r.rate && r.source).map((r) => ({ currency: r.currency.toUpperCase(), rate: Number(r.rate), source: r.source.trim(), date: r.date || today })),
        commonCosts: costs.filter((c) => c.label && c.amount && c.projectIds.length > 0).map((c, i) => ({ key: `c${i + 1}`, label: c.label.trim(), amount: toMinorUnits(String(c.amount), currency) ?? 0, projectIds: c.projectIds })),
      };
      setResult(await api.post('/fin/entreprise/portefeuille', body));
    } catch (err) {
      setError(err.message);
    }
  };
  const money = (n) => formatAmount(i18n.language, n, currency);
  return (
    <div className="dia-shares" id="project-portfolio">
      <h3 className="pilot-subtitle">
        <Layers size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      <form onSubmit={run} className="business-form">
        <h4>{k('ratesTitle')}</h4>
        {rates.map((r, i) => (
          <div key={i} className="business-form-row">
            <label>
              {fieldLabel(k('field.currency'))}
              <input value={r.currency} maxLength={3} onChange={(e) => setRates(rates.map((x, j) => (j === i ? { ...x, currency: e.target.value } : x)))} />
            </label>
            <label>
              {fieldLabel(k('field.rate'))}
              <input type="number" min="0" step="0.0001" value={r.rate} onChange={(e) => setRates(rates.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} />
            </label>
            <label>
              {fieldLabel(k('field.source'))}
              <input value={r.source} maxLength={160} onChange={(e) => setRates(rates.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)))} />
            </label>
            <Button type="button" variant="ghost" onClick={() => setRates(rates.filter((_, j) => j !== i))} aria-label={k('remove')}>
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="ghost" onClick={() => setRates([...rates, { currency: '', rate: '', source: '', date: today }])}>
          <Plus size={14} aria-hidden="true" /> {k('addRate')}
        </Button>
        <h4>{k('costsTitle')}</h4>
        {costs.map((c, i) => (
          <div key={i} className="business-form-row">
            <label>
              {fieldLabel(k('field.label'))}
              <input value={c.label} maxLength={160} onChange={(e) => setCosts(costs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            </label>
            <label>
              {fieldLabel(k('field.amount'))}
              <input type="number" min="0" step="0.01" value={c.amount} onChange={(e) => setCosts(costs.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            </label>
            <label>
              {fieldLabel(k('field.carriers'))}
              <select multiple value={c.projectIds} onChange={(e) => setCosts(costs.map((x, j) => (j === i ? { ...x, projectIds: [...e.target.selectedOptions].map((o) => o.value) } : x)))}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <Button type="button" variant="ghost" onClick={() => setCosts(costs.filter((_, j) => j !== i))} aria-label={k('remove')}>
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="ghost" onClick={() => setCosts([...costs, { label: '', amount: '', projectIds: [] }])}>
          <Plus size={14} aria-hidden="true" /> {k('addCost')}
        </Button>
        <Button type="submit">{k('compute')}</Button>
      </form>
      {error && <p role="alert" className="business-document-warning">{error}</p>}
      {result && (
        <div data-portfolio-total={result.total}>
          <p><strong>{k('total', { amount: money(result.total) })}</strong></p>
          <p className="inv-muted">{k('detail', { gross: money(result.gross), deducted: money(result.deducted) })}</p>
          <ul>
            {result.included.map((p) => (
              <li key={p.id}>{p.title} · {money(p.converted)}{p.rate ? ` (${p.currency} × ${p.rate.rate})` : ''}</li>
            ))}
          </ul>
          {result.excluded.length > 0 && (
            <>
              <h4>{k('excludedTitle')}</h4>
              <ul>
                {result.excluded.map((p) => (
                  <li key={p.id} data-excluded={p.reason}>
                    {p.title} · {k(`reason.${p.reason}`)}
                    {p.commitments && p.commitments.amount > 0 && ` · ${k('commitments', { amount: formatAmount(i18n.language, p.commitments.amount, p.currency) })}`}
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.risques && (
            <div data-portfolio-risks={result.risques.ouverts}>
              <h4>{k('risksTitle')}</h4>
              <p className="inv-muted">{k('risksSummary', { open: result.risques.ouverts, blockers: result.risques.bloquants, above: result.risques.auDessusDuSeuil, threshold: result.risques.seuil })}</p>
              {result.risques.principaux.length === 0 ? (
                <p className="inv-muted">{k('risksNone')}</p>
              ) : (
                <ul>
                  {result.risques.principaux.map((r) => (
                    <li key={r.id} data-risk-blocker={r.bloquant ? 'yes' : 'no'}>
                      {r.titreProjet} · {r.titre} · {r.bloquant ? k('riskBlocker') : k('riskScore', { score: r.score })}
                      {r.responsable && ` · ${r.responsable}`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
