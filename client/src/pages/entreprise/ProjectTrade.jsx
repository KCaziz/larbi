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
