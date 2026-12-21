import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt E3 (2026-12-22) — ECR-0102 « Cartographie des risques ». The server computes (exposure = documented probability ×
// impact, no universal threshold); this page lays it out: the radar, the matrix, the register, the organisation's own threshold.

const PATH = '/fin/entreprise/cartographie-risques';
const FAMILIES = ['customers', 'liquidity', 'exchange', 'stock', 'compliance', 'suppliers', 'other'];
const BANDS = ['low', 'moderate', 'high', 'veryHigh'];
const IMPACTS = ['low', 'medium', 'high'];

export function RiskMapSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const map = useApi(PATH);
  const data = map.data;
  if (!data) return map.status === 'loading' ? <LoadingState /> : null;
  const write = can('riskmap.write');
  const money = (v) => (v === null || v === undefined ? t('business.riskmap.notComputed') : formatAmount(i18n.language, v, data.devise));
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) map.reload();
    return ok;
  };
  const k = data.synthese;
  const byId = new Map(data.risques.map((r) => [r.id, r]));
  return (
    <section aria-labelledby="rkm-title">
      <h2 id="rkm-title">
        <Gauge size={18} aria-hidden="true" /> {t('business.riskmap.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.riskmap.intro')}</p>
      <ul className="prod-kpis">
        <li>
          <span>{t('business.riskmap.kpi.open')}</span>
          <strong>{k.ouverts}</strong>
        </li>
        <li>
          <span>{t('business.riskmap.kpi.exposure')}</span>
          <strong>{money(k.expositionTotale)}</strong>
        </li>
        <li className={k.critiques > 0 ? 'is-alert' : ''}>
          <span>{t('business.riskmap.kpi.critical')}</span>
          <strong>{data.seuilCritique === null ? t('business.riskmap.notComputed') : k.critiques}</strong>
        </li>
        <li className={k.sansResponsable > 0 ? 'is-alert' : ''}>
          <span>{t('business.riskmap.kpi.noOwner')}</span>
          <strong>{k.sansResponsable}</strong>
        </li>
      </ul>
      {data.avertissement === 'noThreshold' && <p className="business-hint">{t('business.riskmap.noThreshold')}</p>}
      {write && <Threshold data={data} money={money} currency={data.devise} after={after} />}

      <h3>{t('business.riskmap.radarTitle')}</h3>
      <ul className="business-documents" id="rkm-radar">
        {data.radar.map((r) => {
          const hint = data.observe[r.famille];
          return (
            <li key={r.famille} className="business-document">
              <div>
                <strong>{t(`business.riskmap.families.${r.famille}`)}</strong>
                {r.risques === 0 ? (
                  <p className="business-muted">{r.aEvaluer ? t('business.riskmap.noneOpen') : t('business.riskmap.toAssess')}</p>
                ) : (
                  <p>
                    {t('business.riskmap.radarLine', { count: r.risques, amount: money(r.exposition) })}
                    {r.part !== null && ` — ${Math.round(r.part * 100)} %`}
                  </p>
                )}
                {r.part !== null && <progress max="100" value={Math.round(r.part * 100)} aria-label={t(`business.riskmap.families.${r.famille}`)} />}
                {hint && (
                  <p className="business-muted">
                    {t(`business.riskmap.observed.${hint.cle}`)} : {money(hint.valeur)}
                    {hint.semaine ? ` (${hint.semaine})` : ''}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {data.risques.some((r) => r.statut === 'open') && (
        <div className="prk-matrix-wrap">
          <table className="prk-matrix">
            <caption>{t('business.riskmap.matrixCaption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('business.riskmap.matrixCorner')}</th>
                {IMPACTS.map((i) => (
                  <th scope="col" key={i}>
                    {t(`business.riskmap.impactBands.${i}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...data.matrice.lignes].reverse().map((row) => (
                <tr key={row.probabilite}>
                  <th scope="row">{t(`business.riskmap.probBands.${row.probabilite}`)}</th>
                  {row.cases.map((c) => (
                    <td key={c.impact} className="prk-cell">
                      {c.risques.map((id) => byId.get(id)?.titre).filter(Boolean).join(', ')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="business-muted">{t('business.riskmap.matrixNote')}</p>
        </div>
      )}

      {data.risques.length === 0 ? (
        <>
          <p className="business-empty">{t('business.riskmap.empty')}</p>
          <ul className="business-documents">
            {data.aEvaluer.map((f) => (
              <li key={f} className="business-document">
                <strong>{t(`business.riskmap.families.${f}`)}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <ul className="business-documents" id="rkm-list">
          {data.risques.map((r) => (
            <li key={r.id} className={`business-document${r.critique ? ' is-alert' : ''}`}>
              <div>
                <strong>{r.titre}</strong> — {t(`business.riskmap.families.${r.famille}`)}
                <p>
                  {t('business.riskmap.line', { probability: r.probabilite, impact: money(r.impact), exposure: money(r.exposition) })}
                </p>
                <p className="business-muted">{t('business.riskmap.basis', { basis: r.base })}</p>
                <p className="business-muted">
                  {r.responsable ? t('business.riskmap.owner', { name: r.responsable.nom }) : t('business.riskmap.alerts.noOwner')}
                  {r.planAction ? ` · ${r.planAction}` : ''}
                </p>
                {r.alertes.map((a) => (
                  <span key={a} className="business-tag is-alert" role="status">
                    {t(`business.riskmap.alerts.${a}`)}
                  </span>
                ))}
                <span className="business-tag">{t(`business.riskmap.status.${r.statut}`)}</span>
              </div>
              {write && (
                <div className="business-actions">
                  {r.statut === 'open' && (
                    <Button type="button" variant="secondary" onClick={() => after(() => api.put(`${PATH}/${r.id}`, { status: 'treated' }), 'business.riskmap.updated')}>
                      {t('business.riskmap.markTreated')}
                    </Button>
                  )}
                  {r.statut !== 'closed' && (
                    <Button type="button" variant="secondary" onClick={() => after(() => api.put(`${PATH}/${r.id}`, { status: 'closed' }), 'business.riskmap.updated')}>
                      {t('business.riskmap.close')}
                    </Button>
                  )}
                  <Button type="button" variant="secondary" aria-label={t('business.riskmap.remove')} onClick={() => after(() => api.delete(`${PATH}/${r.id}`), 'business.riskmap.removed')}>
                    <Trash2 size={14} aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {write && <RiskForm data={data} currency={business.currency} after={after} />}
    </section>
  );
}

function Threshold({ data, money, currency, after }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const minor = value.trim() === '' ? null : toMinorUnits(value, currency);
        if (value.trim() !== '' && !minor) return;
        if (await after(() => api.put(`${PATH}/seuil`, { criticalAmount: minor }), 'business.riskmap.thresholdSaved')) setValue('');
      }}
    >
      <label>
        {fieldLabel(`${t('business.riskmap.thresholdLabel')} (${t('business.prod.optional')})`)}
        <input id="rkm-threshold" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={data.seuilCritique === null ? '' : money(data.seuilCritique)} />
      </label>
      <p className="business-muted">{t('business.riskmap.thresholdHelp')}</p>
      <Button type="submit" variant="secondary">
        {t('business.riskmap.thresholdSave')}
      </Button>
    </form>
  );
}

function RiskForm({ data, currency, after }) {
  const { t } = useTranslation();
  const empty = { family: 'customers', title: '', probability: '', basis: '', impact: '', owner: '', actionPlan: '', reviewAt: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.riskmap.add')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const impactAmount = toMinorUnits(form.impact, currency);
          const probability = Number(form.probability);
          if (!impactAmount || !Number.isInteger(probability)) return;
          const body = {
            family: form.family,
            title: form.title.trim(),
            probability,
            basis: form.basis.trim(),
            impactAmount,
            ...(form.owner ? { ownerUserId: form.owner } : {}),
            ...(form.actionPlan.trim() ? { actionPlan: form.actionPlan.trim() } : {}),
            ...(form.reviewAt ? { reviewAt: form.reviewAt } : {}),
          };
          if (await after(() => api.post(PATH, body, { idempotencyKey: key }), 'business.riskmap.created')) {
            setForm(empty);
            setKey(newIdempotencyKey());
          }
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.riskmap.f.family'))}
            <select id="rkm-family" value={form.family} onChange={set('family')}>
              {FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {t(`business.riskmap.families.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.riskmap.f.title'))}
            <input id="rkm-title-input" required maxLength={160} value={form.title} onChange={set('title')} />
          </label>
        </div>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.riskmap.f.probability'))}
            <input id="rkm-probability" required type="number" min="0" max="100" step="1" value={form.probability} onChange={set('probability')} />
          </label>
          <label>
            {fieldLabel(t('business.riskmap.f.impact', { currency }))}
            <input id="rkm-impact" required inputMode="decimal" value={form.impact} onChange={set('impact')} />
          </label>
        </div>
        <label>
          {fieldLabel(t('business.riskmap.f.basis'))}
          <input id="rkm-basis" required maxLength={250} value={form.basis} onChange={set('basis')} />
        </label>
        <div className="business-form-row">
          <label>
            {fieldLabel(`${t('business.riskmap.f.owner')} (${t('business.prod.optional')})`)}
            <select id="rkm-owner" value={form.owner} onChange={set('owner')}>
              <option value="">{t('business.riskmap.f.noOwner')}</option>
              {data.membres.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(`${t('business.riskmap.f.review')} (${t('business.prod.optional')})`)}
            <DateInput value={form.reviewAt} onChange={set('reviewAt')} />
          </label>
        </div>
        <label>
          {fieldLabel(`${t('business.riskmap.f.plan')} (${t('business.prod.optional')})`)}
          <input id="rkm-plan" maxLength={250} value={form.actionPlan} onChange={set('actionPlan')} />
        </label>
        <Button type="submit">{t('business.riskmap.save')}</Button>
      </form>
    </details>
  );
}
