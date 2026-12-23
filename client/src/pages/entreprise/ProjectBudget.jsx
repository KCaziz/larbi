import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { newIdempotencyKey } from '../../lib/organisation.js';

// test.txt V2-M and V2-N (2026-12-23) — the budget plan of a project (lines by lot, period and nature, scenarios, the
// owner's own flows) and its register of measures. The server computes every figure; this screen draws what it answers.
// An unknown figure reads « non calculé », never 0. Amounts are typed in major units and kept in minor units.

const NATURES = ['capex', 'opex'];
const FLOW_KINDS = ['contribution', 'withdrawal', 'transfer'];
const toMinor = (v) => (v === '' || v === null || v === undefined ? 0 : Math.round(Number(String(v).replace(',', '.')) * 100) || 0);
const toMajor = (v) => (v === null || v === undefined ? '' : v / 100);
const nextId = (list, prefix) => `${prefix}${list.reduce((max, r) => Math.max(max, Number(String(r.id).replace(/\D/g, '')) || 0), 0) + 1}`;

// SOC-F034 (2026-12-23): where the detail of a measure sits on the project page.
const SECTION_ANCHOR = { depenses: (id) => `expense-label-${id}`, budget: () => 'project-budget', jalons: () => 'project-gantt', financement: (id) => `funding-plan-${id}` };

export default function ProjectBudget({ project, base, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectBudget.${key}`, options);
  const budget = useApi(`${base}/budget-suivi`);
  const measures = useApi(`${base}/mesures`);
  const data = budget.data;
  const [plan, setPlan] = useState({ lines: [], scenarios: [], flows: [] });
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  useEffect(() => {
    if (data?.plan) setPlan({ lines: data.plan.lignes.map(({ converted, ...line }) => line), scenarios: data.plan.scenarios.map(({ total, ecart, officiel, ...s }) => s), flows: data.plan.flux.liste });
  }, [data]);
  if (!data) return null;
  const currency = data.devise;
  const money = (minor) => (minor === null || minor === undefined ? k('notCalculated') : formatAmount(i18n.language, minor, currency));
  const frozen = data.plan.figeLe;
  const patch = (group, id, change) => setPlan((p) => ({ ...p, [group]: p[group].map((r) => (r.id === id ? { ...r, ...change } : r)) }));
  const drop = (group, id) => setPlan((p) => ({ ...p, [group]: p[group].filter((r) => r.id !== id) }));
  const save = (e) => {
    e.preventDefault();
    const clean = (r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '' && v !== undefined && v !== null));
    const body = { lines: plan.lines.map(clean), scenarios: plan.scenarios.map(clean), flows: plan.flows.map(clean) };
    run(() => api.put(`${base}/budget-suivi`, body, { ifMatch: project.version }), 'business.projectBudget.saved');
  };
  const bases = data.bases;
  const show = (m) => {
    if (m.value === null || m.value === undefined) return k('notCalculated');
    if (m.unit === currency) return money(m.value);
    return Number.isInteger(m.value) ? String(m.value) : m.value.toFixed(2);
  };
  return (
    <div className="dia-shares" id="project-budget">
      <h3 className="pilot-subtitle">
        <Wallet size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{frozen ? k('frozen') : k('intro')}</p>
      <p className="inv-muted" data-budget-total={data.plan.total ?? ''}>
        {k('totals', { total: money(data.plan.total), capex: money(data.plan.parNature.capex), opex: money(data.plan.parNature.opex), reference: money(bases.reference) })}
      </p>
      {data.plan.cours_manquants > 0 && <p role="status" className="business-document-warning">{k('missingRates', { count: data.plan.cours_manquants })}</p>}
      {data.ecartPlanReference !== null && data.ecartPlanReference !== 0 && data.plan.lignes.length > 0 && (
        <p role="status" className="business-document-warning">{k('gap', { amount: money(data.ecartPlanReference) })}</p>
      )}
      <p className="inv-muted">
        {k('bases', { realised: money(bases.realise), committed: money(bases.engage), paid: money(bases.paye), rest: money(bases.resteAFaire), final: money(bases.coutFinalPrevu), variance: money(bases.ecart) })}
      </p>
      <p className="inv-muted">{k('financing', { requested: money(data.plan.financement.demande), confirmed: money(data.plan.financement.confirme) })}</p>
      <p className="inv-muted">{k('flows', { contributions: money(data.plan.flux.apports), withdrawals: money(data.plan.flux.retraits), net: money(data.plan.flux.net) })}</p>
      {data.rapprochementFlux && data.rapprochementFlux.lignes.length > 0 && (
        <div id="budget-flow-reconciliation">
          <p className="inv-muted" data-flows-reconciled={data.rapprochementFlux.rapproches}>{k('reconciliation', { reconciled: data.rapprochementFlux.rapproches, gaps: data.rapprochementFlux.ecarts, declared: data.rapprochementFlux.declares })}</p>
          <ul>
            {data.rapprochementFlux.lignes.filter((l) => l.statut !== 'rapproche').map((l) => (
              <li key={l.id} className={l.statut === 'declare' ? 'inv-muted' : 'business-document-warning'}>{k(`flowStatus.${l.statut}`, { id: l.id, amount: l.ecartMontant === null ? '' : money(l.ecartMontant), days: l.ecartJours ?? 0 })}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="inv-muted" id="budget-cost-types">{k('costTypes', { direct: money(data.plan.parTypeCout?.direct), indirect: money(data.plan.parTypeCout?.indirect), other: money(data.plan.parTypeCout?.nonClasse) })}</p>
      {data.plan.tva && data.plan.tva.nonRecuperable !== null && (data.plan.tva.recuperable > 0 || data.plan.tva.nonRecuperable > 0) && (
        <p className="inv-muted" id="budget-vat">{k('vat', { recoverable: money(data.plan.tva.recuperable), lost: money(data.plan.tva.nonRecuperable), total: money(data.plan.tva.coutAvecTvaNonRecuperable) })}</p>
      )}
      <div id="budget-cash-forecast">
        <h4>{k('cashTitle')}</h4>
        {!data.plan.tresorerie?.suffisant ? (
          <p className="inv-muted">{k(`cashUnknown.${data.plan.tresorerie?.motif ?? 'noPeriod'}`)}</p>
        ) : (
          <>
            <p className="inv-muted">{k('cashNote', { from: data.plan.tresorerie.debut, to: data.plan.tresorerie.fin })}</p>
            {data.plan.tresorerie.horizon && <p className="inv-muted" data-cash-horizon={data.plan.tresorerie.horizon.mois}>{k(`cashHorizon.${data.plan.tresorerie.horizon.motif}`, { count: data.plan.tresorerie.horizon.mois })}</p>}
            <table className="business-table">
              <thead><tr><th>{k('cashCol.scenario')}</th><th>{k('cashCol.final')}</th><th>{k('cashCol.need')}</th><th>{k('cashCol.firstNegative')}</th></tr></thead>
              <tbody>
                {[{ id: 'base', name: k('cashBase'), ...data.plan.tresorerie.base }, ...data.plan.tresorerie.scenarios].map((r) => (
                  <tr key={r.id} data-cash-scenario={r.id}>
                    <td>{r.name}</td>
                    <td>{money(r.soldeFinal)}</td>
                    <td>{money(r.besoinMax)}</td>
                    <td className={r.premierMoisNegatif ? 'business-document-warning' : undefined}>{r.premierMoisNegatif ?? k('cashNever')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details>
              <summary>{k('cashMonths')}</summary>
              <table className="business-table">
                <thead><tr><th>{k('cashCol.month')}</th><th>{k('cashCol.out')}</th><th>{k('cashCol.funding')}</th><th>{k('cashCol.own')}</th><th>{k('cashCol.balance')}</th></tr></thead>
                <tbody>
                  {data.plan.tresorerie.base.mois.filter((m) => m.sorties || m.financement || m.apportsNets).map((m) => (
                    <tr key={m.periode}><td>{m.periode}</td><td>{money(m.sorties)}</td><td>{money(m.financement)}</td><td>{money(m.apportsNets)}</td><td>{money(m.solde)}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
            {data.plan.tresorerie.horsPeriode.depenses > 0 && <p className="inv-muted">{k('cashOutside', { amount: money(data.plan.tresorerie.horsPeriode.depenses) })}</p>}
          </>
        )}
      </div>

      <form onSubmit={save} className="business-form">
        <h4>{k('linesTitle')}</h4>
        {plan.lines.map((l) => (
          <fieldset key={l.id} data-budget-line={l.id} disabled={!canWrite}>
            <legend>{l.id}</legend>
            <div className="business-form-row">
              <label>{fieldLabel(k('field.label'))}<input required maxLength={160} value={l.label ?? ''} onChange={(e) => patch('lines', l.id, { label: e.target.value })} /></label>
              <label>{fieldLabel(k('field.lot'))}<input maxLength={120} value={l.lot ?? ''} onChange={(e) => patch('lines', l.id, { lot: e.target.value })} /></label>
              <label>{fieldLabel(k('field.period'))}<input type="month" value={l.period ?? ''} onChange={(e) => patch('lines', l.id, { period: e.target.value })} /></label>
              <label>
                {fieldLabel(k('field.nature'))}
                <select value={l.nature} onChange={(e) => patch('lines', l.id, { nature: e.target.value })}>
                  {NATURES.map((n) => <option key={n} value={n}>{k(`nature.${n}`)}</option>)}
                </select>
              </label>
              <label>{fieldLabel(k('field.amount'))}<input inputMode="decimal" value={toMajor(l.amount)} onChange={(e) => patch('lines', l.id, { amount: toMinor(e.target.value) })} /></label>
              <label>{fieldLabel(k('field.currency'))}<input maxLength={3} value={l.currency ?? currency} onChange={(e) => patch('lines', l.id, { currency: e.target.value.toUpperCase() })} /></label>
              <label>
                {fieldLabel(`${k('field.costType')} (${k('optional')})`)}
                <select value={l.costType ?? ''} onChange={(e) => patch('lines', l.id, { costType: e.target.value || null })}>
                  <option value="">—</option>
                  {['direct', 'indirect'].map((x) => <option key={x} value={x}>{k(`costType.${x}`)}</option>)}
                </select>
              </label>
              <label>{fieldLabel(`${k('field.vat')} (${k('optional')})`)}<input inputMode="decimal" value={l.vat ? toMajor(l.vat) : ''} onChange={(e) => patch('lines', l.id, { vat: e.target.value ? toMinor(e.target.value) : null })} /></label>
              {l.vat ? <label className="pilot-check"><input type="checkbox" checked={l.vatRecoverable === true} onChange={(e) => patch('lines', l.id, { vatRecoverable: e.target.checked })} /> {k('field.vatRecoverable')}</label> : null}
              {l.currency && l.currency !== currency && (
                <>
                  <label>{fieldLabel(k('field.rate'))}<input inputMode="decimal" value={l.rate ?? ''} onChange={(e) => patch('lines', l.id, { rate: Number(String(e.target.value).replace(',', '.')) || undefined })} /></label>
                  <label>{fieldLabel(k('field.rateDate'))}<input type="date" value={l.rateDate ?? ''} onChange={(e) => patch('lines', l.id, { rateDate: e.target.value })} /></label>
                  <label>{fieldLabel(k('field.rateSource'))}<input maxLength={120} value={l.rateSource ?? ''} onChange={(e) => patch('lines', l.id, { rateSource: e.target.value })} /></label>
                </>
              )}
            </div>
            {canWrite && !frozen && <Button type="button" variant="ghost" onClick={() => drop('lines', l.id)}>{k('remove')}</Button>}
          </fieldset>
        ))}
        {canWrite && !frozen && (
          <Button type="button" variant="secondary" onClick={() => setPlan((p) => ({ ...p, lines: [...p.lines, { id: nextId(p.lines, 'L'), label: '', nature: 'opex', currency, amount: 0 }] }))}>{k('addLine')}</Button>
        )}

        <h4>{k('scenariosTitle')}</h4>
        {plan.scenarios.map((s) => {
          const out = data.plan.scenarios.find((x) => x.id === s.id);
          return (
            <fieldset key={s.id} data-budget-scenario={s.id} disabled={!canWrite}>
              <legend>{s.id}</legend>
              <div className="business-form-row">
                <label>{fieldLabel(k('field.name'))}<input required maxLength={80} value={s.name ?? ''} onChange={(e) => patch('scenarios', s.id, { name: e.target.value })} /></label>
                <label>{fieldLabel(k('field.capexPct'))}<input inputMode="decimal" value={s.capexPct ?? 0} onChange={(e) => patch('scenarios', s.id, { capexPct: Number(String(e.target.value).replace(',', '.')) || 0 })} /></label>
                <label>{fieldLabel(k('field.opexPct'))}<input inputMode="decimal" value={s.opexPct ?? 0} onChange={(e) => patch('scenarios', s.id, { opexPct: Number(String(e.target.value).replace(',', '.')) || 0 })} /></label>
              </div>
              {out && <p className="inv-muted">{k('scenarioResult', { total: money(out.total), gap: money(out.ecart) })}</p>}
              {canWrite && <Button type="button" variant="ghost" onClick={() => drop('scenarios', s.id)}>{k('remove')}</Button>}
            </fieldset>
          );
        })}
        {canWrite && <Button type="button" variant="secondary" onClick={() => setPlan((p) => ({ ...p, scenarios: [...p.scenarios, { id: nextId(p.scenarios, 'S'), name: '', capexPct: 0, opexPct: 0 }] }))}>{k('addScenario')}</Button>}

        <h4>{k('flowsTitle')}</h4>
        <p className="inv-muted">{k('flowsNote')}</p>
        {plan.flows.map((f) => (
          <fieldset key={f.id} data-budget-flow={f.id} disabled={!canWrite}>
            <legend>{f.id}</legend>
            <div className="business-form-row">
              <label>
                {fieldLabel(k('field.kind'))}
                <select value={f.kind} onChange={(e) => patch('flows', f.id, { kind: e.target.value, from: undefined, to: undefined })}>
                  {FLOW_KINDS.map((x) => <option key={x} value={x}>{k(`flowKind.${x}`)}</option>)}
                </select>
              </label>
              <label>{fieldLabel(k('field.amount'))}<input inputMode="decimal" value={toMajor(f.amount)} onChange={(e) => patch('flows', f.id, { amount: toMinor(e.target.value) })} /></label>
              <label>{fieldLabel(k('field.currency'))}<input maxLength={3} value={f.currency ?? currency} onChange={(e) => patch('flows', f.id, { currency: e.target.value.toUpperCase() })} /></label>
              <label>{fieldLabel(k('field.date'))}<input required type="date" value={f.date ?? ''} onChange={(e) => patch('flows', f.id, { date: e.target.value })} /></label>
              <label>
                {fieldLabel(`${k('field.payment')} (${k('optional')})`)}
                <select data-flow-payment={f.id} value={f.paymentId ?? ''} onChange={(e) => patch('flows', f.id, { paymentId: e.target.value || null })}>
                  <option value="">{k('noPayment')}</option>
                  {(data.paiements ?? []).filter((p) => p.devise === (f.currency ?? currency)).map((p) => <option key={p.id} value={p.id}>{k('paymentOption', { amount: formatAmount(i18n.language, p.montant, p.devise), date: formatDate(i18n.language, p.le), piece: p.piece ?? '—' })}</option>)}
                </select>
              </label>
              <label>{fieldLabel(`${k('field.sourceEvent')} (${k('optional')})`)}<input maxLength={80} value={f.sourceEventId ?? ''} onChange={(e) => patch('flows', f.id, { sourceEventId: e.target.value.trim() || null })} /></label>
              {f.kind === 'transfer' && (
                <>
                  <label>{fieldLabel(k('field.from'))}<input required maxLength={80} value={f.from ?? ''} onChange={(e) => patch('flows', f.id, { from: e.target.value })} /></label>
                  <label>{fieldLabel(k('field.to'))}<input required maxLength={80} value={f.to ?? ''} onChange={(e) => patch('flows', f.id, { to: e.target.value })} /></label>
                </>
              )}
            </div>
            {canWrite && <Button type="button" variant="ghost" onClick={() => drop('flows', f.id)}>{k('remove')}</Button>}
          </fieldset>
        ))}
        {canWrite && <Button type="button" variant="secondary" onClick={() => setPlan((p) => ({ ...p, flows: [...p.flows, { id: nextId(p.flows, 'F'), kind: 'contribution', amount: 0, currency, date: '' }] }))}>{k('addFlow')}</Button>}
        {canWrite && <Button type="submit">{k('save')}</Button>}
      </form>

      {measures.data && (
        <>
          <h4>{k('measuresTitle')}</h4>
          <p className="inv-muted">{k('measuresNote', { event: measures.data.eventId })}</p>
          <table className="business-table" data-measures>
            <thead>
              <tr>
                <th>{k('col.measure')}</th>
                <th>{k('col.value')}</th>
                <th>{k('col.formula')}</th>
                <th>{k('col.version')}</th>
                <th>{k('col.state')}</th>
              </tr>
            </thead>
            <tbody>
              {measures.data.mesures.map((m) => (
                <tr key={m.code} data-measure={m.code}>
                  {/* SOC-F034: each measure opens the detail it comes from. */}
                  <td><a href={`#${SECTION_ANCHOR[m.detail?.section]?.(project.id) ?? 'project-budget'}`} data-measure-link={m.detail?.section}>{m.label}</a></td>
                  <td>{show(m)}</td>
                  <td>{m.formula}</td>
                  <td data-version={m.version}>
                    {k('versionSince', { version: m.version, date: m.versionDepuis ? formatDate(i18n.language, m.versionDepuis) : '—' })}
                    {m.versions.length > 1 && (
                      <details>
                        <summary>{k('versionHistory', { count: m.versions.length })}</summary>
                        <ul>{m.versions.map((v) => <li key={v.version}>{v.version} · {v.depuis} · {v.changement}</li>)}</ul>
                      </details>
                    )}
                  </td>
                  <td>
                    {m.computable ? k('computable') : k('missing', { items: m.missing.join(', ') || '—' })}
                    {m.freshness && <span className="inv-muted" data-freshness={m.freshness.etat}> · {k(`freshness.${m.freshness.etat}`, { date: m.freshness.dernierFait ? formatDate(i18n.language, m.freshness.dernierFait) : '—', days: m.freshness.ageJours })}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="inv-muted" data-reconciled={measures.data.rapprochement.reconcilie ? 'yes' : 'no'}>
            {measures.data.rapprochement.reconcilie ? k('reconciled', { count: measures.data.rapprochement.lignes.length, total: money(measures.data.rapprochement.totalDetail) }) : k('notReconciled')}
          </p>
          <h4>{k('snapshotsTitle')}</h4>
          <p className="inv-muted">{k('snapshotsIntro')}</p>
          {canWrite && (
            <Button type="button" variant="secondary" onClick={async () => { if (await run(() => api.post(`${base}/mesures/releve`, {}, { idempotencyKey: newIdempotencyKey() }), 'business.projectBudget.snapshotDone')) measures.reload(); }}>
              {k('snapshot')}
            </Button>
          )}
          {measures.data.releves.length === 0 ? (
            <p className="inv-muted" data-snapshots="0">{k('noSnapshot')}</p>
          ) : (
            <ul data-snapshots={measures.data.releves.length}>
              {measures.data.releves.slice(0, 10).map((r) => (
                <li key={`${r.le}-${r.empreinte}`}>
                  {k('snapshotLine', { date: formatDate(i18n.language, r.le), by: r.par ?? '—', origin: k(`snapshotOrigin.${r.origine}`), count: r.mesures.length, versions: [...new Set(r.mesures.map((m) => m.version))].join(', ') })}
                  {r.mesures.some((m) => m.formuleChangee) && <strong> · {k('formulaChanged')}</strong>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
