import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, History, Scale } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// ECR-0084 « BFR simplifié » (Micro) and ECR-0122 « BFR et cycle industriel » (PMI), 2026-12-07.
// Measured from the organisation's records (stock lots, open invoices); the other items added by hand;
// compared with the last snapshot; simulations (lower stock, sales growth) save nothing.
const DAYS = ['clients', 'stock', 'fournisseurs', 'cycle'];

export function WorkingCapitalSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const [lower, setLower] = useState(0);
  const [growth, setGrowth] = useState(0);
  const data = useApi(`/fin/entreprise/bfr?baisseStock=${lower}&croissanceVentes=${growth}`);
  const [form, setForm] = useState({ stock: '', actifs: '', passifs: '', note: '' });
  const [invalid, setInvalid] = useState(false);
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;
  const currency = v.devise ?? business.currency;
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, currency));
  const write = can('workingcap.write');
  const needsStock = v.vide || v.postes?.stock === null || v.postes?.stockDeclare;

  const record = async (e) => {
    e.preventDefault();
    const parse = (text) => (text.trim() === '' ? undefined : toMinorUnits(text, currency, { allowZero: true }));
    const body = { stockDeclare: needsStock ? parse(form.stock) : undefined, autresActifs: parse(form.actifs), autresPassifs: parse(form.passifs), note: form.note.trim() || undefined };
    const bad = Object.values(body).some((x) => x === null);
    setInvalid(bad);
    if (bad) return;
    const clean = Object.fromEntries(Object.entries(body).filter(([, x]) => x !== undefined));
    if (await run(() => api.post('/fin/entreprise/bfr/releves', clean, { idempotencyKey: newIdempotencyKey() }), 'wc.recorded')) {
      setForm({ stock: '', actifs: '', passifs: '', note: '' });
      data.reload();
    }
  };

  const recordForm = write && (
    <form className="business-form" onSubmit={record}>
      <h3>{t(v.vide ? 'wc.openTitle' : 'wc.recordTitle')}</h3>
      <div className="business-form-row">
        {needsStock && (
          <label>
            {fieldLabel(t('wc.declaredStock'))}
            <input inputMode="decimal" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
          </label>
        )}
        <label>
          {fieldLabel(t('wc.otherAssets'))}
          <input inputMode="decimal" value={form.actifs} onChange={(e) => setForm({ ...form, actifs: e.target.value })} placeholder={v.postes ? fromMinorUnits(v.postes.autresActifs ?? 0, currency) : ''} />
        </label>
        <label>
          {fieldLabel(t('wc.otherLiabilities'))}
          <input inputMode="decimal" value={form.passifs} onChange={(e) => setForm({ ...form, passifs: e.target.value })} placeholder={v.postes ? fromMinorUnits(v.postes.autresPassifs ?? 0, currency) : ''} />
        </label>
        <label className="regw-wide">
          {fieldLabel(t('wc.note'))}
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={300} />
        </label>
        <Button type="submit">{t('wc.record')}</Button>
      </div>
      <p className="watch-ref">{t('wc.recordHint')}</p>
      {invalid && <p className="form-error" role="alert">{t('wc.invalid')}</p>}
    </form>
  );

  return (
    <section className="startup-validation" aria-labelledby="wc-title">
      <h2 id="wc-title">
        <Scale size={18} aria-hidden="true" /> {t(v.industriel ? 'wc.titleIndustrial' : 'wc.title')}
      </h2>
      <p className="business-blocked-intro">{t(v.industriel ? 'wc.introIndustrial' : 'wc.intro')}</p>

      {v.vide ? (
        <>
          <p className="business-empty">{t('wc.empty')}</p>
          {recordForm}
        </>
      ) : (
        <>
          <ul className="startup-stats">
            <li>
              <span>{t('wc.kpis.bfr')}</span>
              <strong>{money(v.bfr)}</strong>
            </li>
            <li>
              <span>{t('wc.kpis.salesDays')}</span>
              <strong>{v.joursDeVentes === null ? t('fincludia.notComputed') : t('wc.days', { n: v.joursDeVentes })}</strong>
            </li>
            <li>
              <span>{t('wc.kpis.cash')}</span>
              <strong>{money(v.tresorerie)}</strong>
            </li>
            <li>
              <span>{t('wc.kpis.confidence')}</span>
              <strong>{t(`wc.confidence.${v.confiance}`)}</strong>
            </li>
          </ul>
          {v.partiel && <p className="business-document-warning">{t('wc.partial')}</p>}

          {v.alertes.length > 0 && (
            <ul className="pilot-notes" role="status">
              {v.alertes.map((a) => (
                <li key={a}>
                  <AlertTriangle size={14} aria-hidden="true" /> {t(`wc.alerts.${a}`)}
                  {a === 'twoValuations' && ` ${v.deuxValorisations.map((x) => t('wc.twoValuationsLine', { item: x.article, lots: money(x.coutLots), standard: money(x.coutStandard) })).join(' ; ')}`}
                </li>
              ))}
            </ul>
          )}

          <h3>{t('wc.itemsTitle')}</h3>
          <table className="pilot-table">
            <thead>
              <tr>
                <th scope="col">{t('wc.item')}</th>
                <th scope="col">{t('wc.amount')}</th>
                <th scope="col">{t('wc.share')}</th>
                {v.comparaison && <th scope="col">{t('wc.change')}</th>}
              </tr>
            </thead>
            <tbody>
              {v.facteurs.map((f) => (
                <tr key={f.poste}>
                  <th scope="row">{t(`wc.items.${f.poste}`)}</th>
                  <td>{money(f.montant)}</td>
                  <td>{f.part === null ? '—' : `${Math.round(f.part * 100)} %`}</td>
                  {v.comparaison && <td>{v.comparaison.variations[f.poste] === undefined || v.comparaison.variations[f.poste] === null ? '—' : money(f.poste === 'fournisseurs' ? -v.comparaison.variations[f.poste] : v.comparaison.variations[f.poste])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {v.comparaison && (
            <p className={v.comparaison.impactCash < 0 ? 'business-document-warning' : 'watch-ref'}>
              {t('wc.compare', { date: formatDate(i18n.language, v.comparaison.depuis), change: money(v.comparaison.variation), impact: money(v.comparaison.impactCash) })}
            </p>
          )}

          <h3>{t('wc.daysTitle', { n: v.periodeJours })}</h3>
          <ul className="startup-stats">
            {DAYS.map((k) => (
              <li key={k}>
                <span>{t(`wc.dayKpis.${k}`)}</span>
                <strong>{v.jours[k] === null ? t('fincludia.notComputed') : t('wc.days', { n: v.jours[k] })}</strong>
              </li>
            ))}
          </ul>

          <h3>{t('wc.simulateTitle')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('wc.lowerStock'))}
              <select value={lower} onChange={(e) => setLower(Number(e.target.value))}>
                {[0, 10, 20, 30, 50].map((p) => (
                  <option key={p} value={p}>
                    {p === 0 ? t('wc.none') : `− ${p} %`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('wc.salesGrowth'))}
              <select value={growth} onChange={(e) => setGrowth(Number(e.target.value))}>
                {[0, 10, 25, 50, -20].map((p) => (
                  <option key={p} value={p}>
                    {p === 0 ? t('wc.none') : `${p > 0 ? '+' : '−'} ${Math.abs(p)} %`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {v.simulation && <p className="watch-ref">{t('wc.simulation', { pct: v.simulation.baisseStock, stock: money(v.simulation.stockApres), cash: money(v.simulation.cashLibere) })}</p>}
          {v.prevision && <p className="watch-ref">{t(v.prevision.besoinCash > 0 ? 'wc.forecastNeed' : 'wc.forecastFree', { pct: v.prevision.croissanceVentes, bfr: money(v.prevision.bfr), cash: money(Math.abs(v.prevision.besoinCash)) })}</p>}
          <p className="watch-ref">{t('wc.simulationNote')}</p>

          {recordForm}
        </>
      )}

      {v.historique.length > 0 && (
        <details>
          <summary>
            <History size={14} aria-hidden="true" /> {t('wc.history', { count: v.historique.length })}
          </summary>
          <table className="pilot-table">
            <thead>
              <tr>
                <th scope="col">{t('wc.date')}</th>
                <th scope="col">{t('wc.kpis.bfr')}</th>
                <th scope="col">{t('wc.items.stock')}</th>
                <th scope="col">{t('wc.items.creances')}</th>
                <th scope="col">{t('wc.items.fournisseurs')}</th>
                <th scope="col">{t('wc.kpis.cash')}</th>
              </tr>
            </thead>
            <tbody>
              {v.historique.map((h) => (
                <tr key={h.id}>
                  <td>{formatDate(i18n.language, h.le)}</td>
                  <td>{money(h.bfr)}</td>
                  <td>
                    {money(h.stock)}
                    {h.stockDeclare && ` (${t('wc.declared')})`}
                  </td>
                  <td>{money(h.creances)}</td>
                  <td>{money(h.fournisseurs)}</td>
                  <td>{money(h.tresorerie)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
