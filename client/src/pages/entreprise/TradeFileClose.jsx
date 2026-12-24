import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate, formatRatio } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// plan.txt lot L3 (2026-12-24): the end of the international-trade file — the five conditions of its closing, its
// incidents (opened by the events that reveal them, regularised with a proof, closed by another person, never erased),
// the repatriation limit of each shipment of an export, and the 17 indicators of the organisation's files.
const CONDITIONS = ['balanceJustified', 'piecesComplete', 'commitmentsFollowed', 'bankDecision', 'auditDone'];
const INCIDENT_KINDS = ['domiciliation_refused', 'shipped_before_visa', 'tax_gap', 'bank_details_changed', 'lc_reserves', 'collection_unpaid', 'transfer_returned', 'customs_missing', 'late_repatriation', 'guarantee_called', 'contract_cancelled', 'overpayment', 'other'];
const day = (v) => (v ? String(v).slice(0, 10) : '');

function Proof({ docs, value, onChange, k }) {
  return (
    <label>{fieldLabel(k('proof'))}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{k('proofNone')}</option>
        {docs.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
      </select>
    </label>
  );
}

function Closing({ file, base, k, run, write, language }) {
  const c = file.cloture;
  const [note, setNote] = useState('');
  return (
    <div data-trade-closing={c.etat}>
      <h5>{k('close.title')}</h5>
      <p role="status">{k(`close.states.${c.etat}`)}{c.dispense && ` · ${k('close.waiver')}`}</p>
      <ul>
        {CONDITIONS.map((key) => (
          <li key={key} data-trade-condition={c.conditions[key] ? 'ok' : 'missing'}>
            {c.conditions[key] ? '✓' : '○'} {k(`close.conditions.${key}`)}
            {!c.conditions[key] && c.blocages[key].length > 0 && ` · ${k('close.blockers', { count: c.blocages[key].length })}`}
          </li>
        ))}
      </ul>
      {c.audit && <p>{k('close.auditedOn', { date: formatDate(language, c.audit.le) })}{c.audit.note && ` · ${c.audit.note}`}</p>}
      {write && !c.audit && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/cloture/audit`, note.trim() ? { note: note.trim() } : {}), () => setNote('')); }}>
          <label>{fieldLabel(k('close.auditNote'))}<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
          <Button type="submit" variant="ghost">{k('close.audit')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('close.hint')}</p>
    </div>
  );
}

function Incident({ incident, base, k, run, write, docs, language }) {
  const [form, setForm] = useState({ decision: '', externalRef: '', docId: '' });
  return (
    <li data-trade-incident={incident.statut}>
      <strong>{incident.code ? `${incident.code} · ` : ''}{k(`close.kinds.${incident.nature}`)}</strong> · {k(`close.severities.${incident.gravite}`)} · {k(`close.incidentStatuses.${incident.statut}`)}
      {incident.description && ` · ${incident.description}`}
      {` · ${k('close.openedOn', { date: formatDate(language, incident.ouvertLe) })}`}
      {incident.decision && <p>{k('close.decision')} : {incident.decision}{incident.reference && ` · ${incident.reference}`}</p>}
      {write && incident.statut === 'open' && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/incidents/${incident.id}/regularisation`, { decision: form.decision.trim(), docId: form.docId, ...(form.externalRef.trim() ? { externalRef: form.externalRef.trim() } : {}) })); }}>
          <label>{fieldLabel(k('close.decision'))}<input required value={form.decision} maxLength={300} onChange={(e) => setForm((p) => ({ ...p, decision: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.externalRef'))}<input value={form.externalRef} maxLength={60} onChange={(e) => setForm((p) => ({ ...p, externalRef: e.target.value }))} /></label>
          <Proof docs={docs} value={form.docId} onChange={(v) => setForm((p) => ({ ...p, docId: v }))} k={k} />
          <Button type="submit" variant="ghost" disabled={!form.docId}>{k('close.regularise')}</Button>
        </form>
      )}
      {write && incident.statut === 'regularised' && <Button type="button" variant="ghost" onClick={() => run(() => api.post(`${base}/incidents/${incident.id}/cloture`, {}))}>{k('close.closeIncident')}</Button>}
    </li>
  );
}

function Incidents({ file, base, k, run, write, docs, language }) {
  const [form, setForm] = useState({ kind: 'other', description: '' });
  return (
    <div data-trade-incidents={file.incidents.filter((i) => i.statut !== 'closed').length}>
      <h5>{k('close.incidents')}</h5>
      {file.incidents.length === 0 && <p className="inv-muted">{k('close.noIncident')}</p>}
      <ul>{file.incidents.map((i) => <Incident key={`${i.id}-${i.statut}`} incident={i} base={base} k={k} run={run} write={write} docs={docs} language={language} />)}</ul>
      {write && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/incidents`, { kind: form.kind, description: form.description.trim() }), () => setForm({ kind: 'other', description: '' })); }}>
          <label>{fieldLabel(k('close.kind'))}
            <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>{INCIDENT_KINDS.map((x) => <option key={x} value={x}>{k(`close.kinds.${x}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('close.description'))}<input required value={form.description} maxLength={300} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} /></label>
          <Button type="submit" variant="ghost">{k('close.addIncident')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('close.incidentsHint')}</p>
    </div>
  );
}

function Repatriation({ base, k, run, docs, language }) {
  const empty = { reference: '', realisedAt: '', contractDays: '', insured: false, insuranceDocId: '' };
  const [form, setForm] = useState(empty);
  const [last, setLast] = useState(null);
  const submit = (e) => {
    e.preventDefault();
    const body = { reference: form.reference.trim(), realisedAt: day(form.realisedAt), contractDays: Number(form.contractDays), insured: form.insured, ...(form.insured && form.insuranceDocId ? { insuranceDocId: form.insuranceDocId } : {}) };
    return run(async () => { const res = await api.post(`${base}/rapatriement`, body); setLast(res.echeance); return res; }, () => setForm(empty));
  };
  return (
    <div data-trade-repatriation>
      <h5>{k('close.repatriation')}</h5>
      {last && <p role="status">{k(`close.terms.${last.terme}`)} · {k('close.repatriationDue', { date: formatDate(language, last.echeance), days: last.jours })}{last.simulation && ` · ${k('close.simulation')}`}</p>}
      <form className="inv-line" onSubmit={submit}>
        <label>{fieldLabel(k('close.shipmentRef'))}<input required value={form.reference} maxLength={60} onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))} /></label>
        <label>{fieldLabel(k('close.realisedAt'))}<DateInput required value={form.realisedAt} onChange={(e) => setForm((p) => ({ ...p, realisedAt: e.target.value }))} /></label>
        <label>{fieldLabel(k('close.contractDays'))}<input required inputMode="numeric" value={form.contractDays} onChange={(e) => setForm((p) => ({ ...p, contractDays: e.target.value }))} /></label>
        <label><input type="checkbox" checked={form.insured} onChange={(e) => setForm((p) => ({ ...p, insured: e.target.checked }))} /> {k('close.insured')}</label>
        {form.insured && <Proof docs={docs} value={form.insuranceDocId} onChange={(v) => setForm((p) => ({ ...p, insuranceDocId: v }))} k={k} />}
        <Button type="submit" variant="ghost">{k('close.addRepatriation')}</Button>
      </form>
      <p className="inv-muted">{k('close.repatriationHint')}</p>
    </div>
  );
}

/** The end of a qualified file. */
export default function TradeFileClose({ file, base, k, run, write, docs }) {
  const { i18n } = useTranslation();
  if (!file.cloture) return null;
  const common = { file, base, k, run, write, docs, language: i18n.language };
  return (
    <div data-trade-close>
      <Closing {...common} />
      <Incidents {...common} />
      {write && file.operation.sens === 'export' && <Repatriation {...common} />}
    </div>
  );
}

/** Sheet KPI: the 17 indicators of the organisation's files, per currency, each with the files behind it. */
export function TradeKpis() {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`tradeFile.${key}`, options);
  const res = useApi('/fin/entreprise/dossiers-commerce/indicateurs');
  const [open, setOpen] = useState(null);
  const data = res.data;
  if (!data || data.dossiers === 0) return null;
  const money = (rows) => (rows.length === 0 ? k('kpi.none') : rows.map((r) => `${r.sens ? `${k(`commit.guaranteeDirections.${r.sens}`)} ` : ''}${formatMoney(i18n.language, r.montant, r.devise)}`).join(' · '));
  const rate = (rows) => (rows.length === 0 ? k('kpi.na') : rows.map((r) => `${r.devise ? `${r.devise} ` : ''}${r.taux === null ? k('kpi.na') : formatRatio(i18n.language, r.taux, { digits: 0 })}`).join(' · '));
  const valueOf = (x) => (x.parDevise ? money(x.parDevise) : x.taux ? rate(x.taux) : String(x.valeur));
  return (
    <section aria-labelledby="trade-kpis" data-trade-kpis={data.indicateurs.length}>
      <h3 id="trade-kpis">{k('kpi.title')}</h3>
      <ul>
        {data.indicateurs.map((x) => (
          <li key={x.cle} data-trade-kpi={x.cle}>
            <strong>{k(`kpi.names.${x.cle}`)}</strong> : {valueOf(x)}
            {x.aPart?.dispenses > 0 && ` · ${k('kpi.waivers', { count: x.aPart.dispenses })}`}
            {x.aPart?.surpaiement?.length > 0 && ` · ${k('kpi.overpaid', { amount: money(x.aPart.surpaiement) })}`}
            {x.aPart?.incomplets > 0 && ` · ${k('kpi.missingRates', { count: x.aPart.incomplets })}`}
            {x.dossiers.length > 0 && <Button type="button" variant="ghost" onClick={() => setOpen(open === x.cle ? null : x.cle)}>{k('kpi.files', { count: x.dossiers.length })}</Button>}
            {open === x.cle && <ul>{x.dossiers.map((d, n) => <li key={`${d.id}-${n}`}>{d.reference}</li>)}</ul>}
          </li>
        ))}
      </ul>
      <p className="inv-muted">{k('kpi.hint')}</p>
    </section>
  );
}
