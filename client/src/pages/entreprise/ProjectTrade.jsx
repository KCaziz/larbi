import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ship } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';
import ProjectMicro from './ProjectMicro.jsx';

// test.txt V2-J, GP11 and GP12 (2026-12-23) — an import or export project: the qualification, the bank file, the
// clearance (import) or the repatriation (export), the operations it follows and the gap against the reference budget.

const TYPES = ['resale', 'inputs', 'equipment', 'services'];
const METHODS = ['transfer', 'documentary_credit', 'remittance', 'other'];
const text = (v) => (v === '' || v === undefined ? null : v);

export default function ProjectTrade({ base, currency = 'DZD' }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tradeProject.${key}`, options);
  const trade = useApi(`${base}/echanges`);
  const operations = useApi('/fin/entreprise/operations');
  const data = trade.data;
  const [file, setFile] = useState({});
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (data?.applicable) setFile(data.dossier ?? {});
  }, [data]);
  if (!data?.applicable) return null;
  const isImport = data.modele === 'GP11';
  const isMicro = data.modele === 'GP02';
  const money = (cents) => (cents === null || cents === undefined ? k('notCalculated') : formatAmount(i18n.language, cents, currency));
  const part = (name, key, value) => setFile((f) => ({ ...f, [name]: { ...(f[name] ?? {}), [key]: value } }));
  const field = (name, key, extra = {}) => (
    <label key={`${name}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input maxLength={300} value={file[name]?.[key] ?? ''} onChange={(e) => part(name, key, text(e.target.value))} {...extra} />
    </label>
  );
  // GP11-F004, GP12-F002, F004, F007: a number typed in units (an amount in its currency is kept in cents).
  const numField = (name, key, cents = false) => (
    <label key={`${name}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input
        type="number"
        step={cents ? '0.01' : '1'}
        value={file[name]?.[key] === null || file[name]?.[key] === undefined ? '' : cents ? file[name][key] / 100 : file[name][key]}
        onChange={(e) => part(name, key, e.target.value === '' ? null : cents ? Math.round(Number(e.target.value) * 100) : Math.round(Number(e.target.value)))}
      />
    </label>
  );
  const choice = (name, key, values) => (
    <label key={`${name}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <select value={file[name]?.[key] ?? ''} onChange={(e) => part(name, key, text(e.target.value))}>
        <option value="">{k('unknown')}</option>
        {values.map((v) => (
          <option key={v} value={v}>{k(`value.${v}`)}</option>
        ))}
      </select>
    </label>
  );
  const fail = (err) => {
    const reason = err instanceof ApiError ? err.details?.reason : null;
    setError(['wrongKind', 'followedElsewhere', 'notLinked', 'operationNotFound', 'projectOver', 'duplicateVoyage', 'notReleased', 'salesExceedStock'].includes(reason) ? k(`errors.${reason}`) : invoicingError(t, err));
  };
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await api.put(`${base}/echanges/dossier`, file, { ifMatch: data.version });
      setSaved(true);
      trade.reload();
    } catch (err) {
      fail(err);
    }
  };
  const link = async (id, on) => {
    setError(null);
    try {
      if (on) await api.put(`${base}/echanges/operations/${id}`, {});
      else await api.delete(`${base}/echanges/operations/${id}`);
      trade.reload();
      operations.reload();
    } catch (err) {
      fail(err);
    }
  };
  const followable = (operations.data?.operations ?? []).filter((o) => !o.projectId && (isMicro ? o.kind === 'micro_import' : isImport ? ['import', 'micro_import'].includes(o.kind) : o.kind === 'export'));
  const gap = data.ecart;
  return (
    <div className="dia-shares" id="project-trade">
      <h3 className="pilot-subtitle">
        <Ship size={16} aria-hidden="true" /> {isMicro ? k('titleMicro') : isImport ? k('titleImport') : k('titleExport')}
      </h3>
      {error && <p role="alert" className="business-error">{error}</p>}
      {saved && <p role="status" className="inv-muted">{k('saved')}</p>}
      {!isMicro && (
      <p className="inv-muted" data-eligibility={data.eligibilite.statut}>
        {data.eligibilite.statut === 'eligible' ? k('eligible') : k('toCheck', { missing: data.eligibilite.manquants.map((m) => k(`field.${m}`)).join(', ') || '—' })}
        {data.eligibilite.bloques.map((b) => ` · ${k(`blocked.${b}`)}`).join('')}
      </p>
      )}
      {data.doublons && (data.doublons.contacts.length > 0 || data.doublons.projets.length > 0) && (
        <p className="business-error" id="trade-prospect-duplicate">
          {k('duplicate', { names: [...data.doublons.contacts.map((c) => c.nom), ...data.doublons.projets.map((p) => p.nom)].join(', ') })}
        </p>
      )}
      <form onSubmit={save} className="business-form">
        {isMicro ? (
          <ProjectMicro file={file} setFile={setFile} data={data} money={money} />
        ) : (
          <>
        <h4>{k('qualification')}</h4>
        <div className="business-form-row">
          {choice('qualification', 'tradeType', TYPES)}
          {field('qualification', 'counterpart')}
          {field('qualification', 'product')}
          {field('qualification', 'destination')}
          {isImport ? field('qualification', 'activity') : field('qualification', 'market')}
          {choice('qualification', 'restrictions', ['none', 'yes', 'unknown'])}
          {choice('qualification', 'authorization', ['none', 'required', 'obtained'])}
          {!isImport && field('qualification', 'certification')}
          {!isImport && field('qualification', 'clientRisk')}
        </div>
        <h4>{k('bank')}</h4>
        <p className="inv-muted">{data.banque.complet ? k('bankComplete') : k('bankMissing', { missing: data.banque.manquants.map((m) => k(`field.${m}`)).join(', ') })}</p>
        <div className="business-form-row">
          {choice('bank', 'method', METHODS)}
          {field('bank', 'agencyRef')}
          {field('bank', 'taxProof')}
          {field('bank', 'exemptionReason')}
        </div>
        {isImport ? (
          <>
            <h4>{k('clearance')}</h4>
            <p className="inv-muted" data-clearance={data.apurement.statut}>{k(`clearanceState.${data.apurement.statut}`)}</p>
            <div className="business-form-row">
              <label>
                {fieldLabel(k('field.required'))}
                <select value={file.clearance?.required === false ? 'no' : 'yes'} onChange={(e) => part('clearance', 'required', e.target.value === 'yes')}>
                  <option value="yes">{k('value.yes')}</option>
                  <option value="no">{k('value.no')}</option>
                </select>
              </label>
              {field('clearance', 'proofRef')}
              {field('clearance', 'closedAt', { type: 'date' })}
            </div>
            <h4>{k('transport')}</h4>
            <p className="inv-muted" data-transport={data.acheminement.statut}>
              {k(`transportState.${data.acheminement.statut}`)}
              {data.acheminement.manquants?.length > 0 && ` — ${k('missing', { missing: data.acheminement.manquants.map((m) => k(`field.${m}`)).join(', ') })}`}
            </p>
            <div className="business-form-row">
              {data.acheminement.mode === 'service' ? (
                field('transport', 'serviceProof')
              ) : (
                <>
                  {field('transport', 'carrier')}
                  {field('transport', 'insurance')}
                  {field('transport', 'documents')}
                  {field('transport', 'declarationRef')}
                  {numField('transport', 'duties', true)}
                  {field('transport', 'receivedAt', { type: 'date' })}
                  {field('transport', 'receptionProof')}
                  {field('transport', 'anomalies')}
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <h4>{k('repatriation')}</h4>
            <p className="inv-muted" data-repatriation={data.rapatriement.statut}>{k(`repatriationState.${data.rapatriement.statut}`)}</p>
            <div className="business-form-row">
              {field('repatriation', 'generatingFact')}
              {field('repatriation', 'factDate', { type: 'date' })}
              {field('repatriation', 'ruleVersion')}
              {field('repatriation', 'dueDate', { type: 'date' })}
              {field('repatriation', 'dueSource')}
              {field('repatriation', 'proofRef')}
            </div>
            <h4>{k('contract')}</h4>
            <p className="inv-muted" data-contract={data.contrat.statut}>
              {k(`contractState.${data.contrat.statut}`)}
              {data.contrat.manquants.length > 0 && ` — ${k('missing', { missing: data.contrat.manquants.map((m) => k(`field.${m}`)).join(', ') })}`}
            </p>
            <div className="business-form-row">
              {field('contract', 'client')}
              {field('contract', 'contractRef')}
              {numField('contract', 'quantity')}
              {numField('contract', 'unitPrice', true)}
              {field('contract', 'currency', { maxLength: 3 })}
              {field('contract', 'incoterm')}
              {field('contract', 'dueDate', { type: 'date' })}
              {field('contract', 'paymentTerms')}
              {field('contract', 'insurance')}
              {field('contract', 'signedAt', { type: 'date' })}
            </div>
            <h4>{k('delivery')}</h4>
            <p className="inv-muted" data-delivery={data.livraison.taux ?? ''}>
              {data.livraison.taux === null ? k('notCalculated') : k('deliveryRate', { rate: Math.round(data.livraison.taux * 1000) / 10, reached: data.livraison.objectifAtteint ? k('value.yes') : k('value.no') })}
            </p>
            <div className="business-form-row">
              {numField('delivery', 'plannedQty')}
              {numField('delivery', 'deliveredQty')}
              {field('delivery', 'invoiceRef')}
              {field('delivery', 'deliveredAt', { type: 'date' })}
              {field('delivery', 'receptionProof')}
            </div>
            <h4>{k('performance')}</h4>
            <p className="inv-muted">
              {data.marge.marge === null
                ? k('notCalculated')
                : k('marginLine', { margin: money(data.marge.marge), rate: Math.round(data.marge.taux * 10000) / 100, costs: money(data.marge.couts), planned: money(data.marge.ecartPrevu), fx: money(data.marge.ecartChange) })}
            </p>
            <div className="business-form-row">
              {['netRevenue', 'transport', 'insurance', 'fees', 'otherCosts', 'plannedMargin', 'fxGap'].map((key) => numField('performance', key, true))}
            </div>
            <h4>{k('closing')}</h4>
            {data.creance && <p className="inv-muted">{k('receivable', { invoiced: money(data.creance.invoiced), paid: money(data.creance.paid), open: money(data.creance.open) })}</p>}
            {data.cloture.suivis.length === 0 ? (
              <p className="inv-muted">{k('closingClear')}</p>
            ) : (
              <ul>
                {data.cloture.suivis.map((x) => (
                  <li key={x.cle} className="business-document-warning">{k(`followUp.${x.cle}`, { amount: money(x.reste ?? null), part: x.part === null || x.part === undefined ? '' : Math.round(x.part * 1000) / 10 })}</li>
                ))}
              </ul>
            )}
          </>
        )}
          </>
        )}
        <Button type="submit">{k('save')}</Button>
      </form>

      <h4>{k('operations')}</h4>
      <p className="inv-muted">
        {k('gap', { reference: money(gap.reference), engaged: money(gap.engage), paid: money(gap.paye), remaining: money(gap.resteEngage), notEngaged: money(gap.nonEngage) })}
      </p>
      {gap.incomplet && gap.engage !== null && <p role="status" className="business-document-warning">{k('incomplete')}</p>}
      <ul className="trade-pieces">
        {data.operations.map((o) => (
          <li key={o.id} data-operation={o.id}>
            {o.reference} · {money(o.coutRendu)} · {o.dossierPret ? '✓' : `✗ ${k('piecesMissing', { count: o.piecesManquantes.length })}`}{' '}
            <Button type="button" variant="ghost" onClick={() => link(o.id, false)}>{k('unfollow')}</Button>
            {Object.keys(o.ventilation ?? {}).length > 0 && (
              <p className="inv-muted" data-split={o.id}>
                {Object.entries(o.ventilation).map(([kind, v]) => `${k(`costKind.${kind}`)} ${money(v)}`).join(' · ')}
                {o.tva !== null && o.tva !== undefined ? ` · ${k('vatDeductible', { amount: money(o.tva) })}` : ` · ${k('vatNone')}`}
              </p>
            )}
            {(o.receptions ?? []).length > 0 && (
              <ul className="inv-muted" data-receptions={o.id}>
                {o.receptions.map((r) => (
                  <li key={r.lot}>{k('lotReception', { lot: r.lot, received: r.recu, losses: r.pertes, net: r.net, out: r.sorti, left: r.reste })}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {followable.length > 0 && (
        <label>
          {k('follow')}
          <select value="" onChange={(e) => e.target.value && link(e.target.value, true)}>
            <option value="">{k('choose')}</option>
            {followable.map((o) => (
              <option key={o.id} value={o.id}>{o.reference} — {o.label}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
