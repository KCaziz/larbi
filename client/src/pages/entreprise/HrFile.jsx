import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Save } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import AmountField from '../../components/fincludia/AmountField.jsx';
import Button from '../../components/ui/Button.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import Notice from '../../components/ui/Notice.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// complement 3, « Paie et ressources humaines » (2026-12-19): the employer file
// (01), the individual file of an employee (02, 08) and the HR dashboard (08).

const MANAGER_STATUSES = ['a_qualifier', 'cnas', 'casnos'];
const EXIT_REASONS = ['demission', 'fin_cdd', 'licenciement', 'rupture', 'retraite', 'deces', 'autre'];
const textOrNull = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// ---- 08 the dashboard -------------------------------------------------------------------------

export function HrDashboard({ currency }) {
  const { t, i18n } = useTranslation();
  const [site, setSite] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const query = new URLSearchParams({ ...(site ? { site } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  const board = useApi(query ? `/fin/entreprise/rh/tableau-de-bord?${query}` : '/fin/entreprise/rh/tableau-de-bord');
  const d = board.data;
  const money = (v) => (v === null || v === undefined ? t('business.hrFile.notComputed') : formatAmount(i18n.language, v, currency));
  if (!d) return null;
  return (
    <div id="hr-dashboard" className="trade-details">
      <h3 className="pilot-subtitle">{t('business.hrFile.dashTitle')}</h3>
      <div className="business-form-row">
        <label className="pilot-inline">
          {fieldLabel(t('business.hrFile.from'))}
          <DateInput id="hr-dash-from" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="pilot-inline">
          {fieldLabel(t('business.hrFile.to'))}
          <DateInput id="hr-dash-to" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="pilot-inline">
          {fieldLabel(t('business.hrFile.site'))}
          <select id="hr-dash-site" value={site} onChange={(e) => setSite(e.target.value)}>
            <option value="">{t('business.hrFile.allSites')}</option>
            {d.sites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="inv-muted inv-note">{t('business.hrFile.period', { from: formatDate(i18n.language, d.du), to: formatDate(i18n.language, d.au) })}</p>
      <div className="fin-figure-grid">
        <FigureCard label={t('business.g.headcount')} answer={d.effectif} />
        <FigureCard label={t('business.hrFile.turnoverPeriod')} answer={d.rotation} />
        <FigureCard label={t('business.hrFile.absenteeismPeriod')} answer={d.absenteisme} />
      </div>
      <p className="inv-muted inv-note">{t('business.g.movements', { entries: d.entrees ?? 0, exits: d.sorties ?? 0 })}</p>
      <ul className="trade-pieces" id="hr-dash-figures">
        <li data-hr="conges">
          <span>{t('business.hrFile.leave')}</span>
          <span className="business-document-state">{t('business.hrFile.leaveValue', { days: d.conges.soldeJours, n: d.conges.salaries })}</span>
        </li>
        {d.montantsVisibles ? (
          <>
            <li data-hr="masse">
              <span>{t('business.hrFile.payroll')}</span>
              <span className="business-document-state">{money(d.paie?.masseSalariale)}</span>
            </li>
            <li data-hr="cout">
              <span>{t('business.hrFile.employerCost')}</span>
              <span className="business-document-state">{money(d.paie?.coutEmployeur)}</span>
            </li>
            <li data-hr="dettes">
              <span>{t('business.hrFile.debts')}</span>
              <span className="business-document-state">
                {d.dettesSociales ? t('business.hrFile.debtsValue', { social: money(d.dettesSociales.organismesSociaux), irg: money(d.dettesSociales.irgRetenu) }) : t('business.hrFile.noBooks')}
              </span>
            </li>
          </>
        ) : (
          <li>
            <span className="inv-muted">{t('business.hrFile.amountsHidden')}</span>
          </li>
        )}
      </ul>
      {d.paie?.parCentre?.length > 0 && (
        <div className="ledger-scroll">
          <table id="hr-dash-centres" className="ledger-table">
            <caption>{t('business.hrFile.byCentre')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('business.hrFile.centre')}</th>
                <th scope="col">{t('business.hrFile.employerCost')}</th>
              </tr>
            </thead>
            <tbody>
              {d.paie.parCentre.map((c) => (
                <tr key={c.centre ?? '-'}>
                  <th scope="row">{c.centre ?? t('business.hrFile.noCentre')}</th>
                  <td>{money(c.cout)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h4 className="pilot-subtitle">{t('business.hrFile.deadlines')}</h4>
      <ul className="trade-pieces" id="hr-dash-deadlines">
        {d.echeances.map((e) => (
          <li key={`${e.code}-${e.periode}`}>
            <span>{t(`business.hrFile.decl.${e.code}`, { period: e.periode })}</span>
            <span className="business-document-state">{formatDate(i18n.language, e.echeance)}</span>
          </li>
        ))}
      </ul>
      <p className="inv-muted inv-note">{t('business.hrFile.deadlinesNote')}</p>
      {d.alertesDossiers.length > 0 && (
        <Notice variant="action-needed">
          <span id="hr-dash-alerts">{t('business.hrFile.filesToComplete', { n: d.alertesDossiers.length, names: d.alertesDossiers.map((a) => a.nom).join(', ') })}</span>
        </Notice>
      )}
    </div>
  );
}

// ---- 01 the employer file --------------------------------------------------------------------

export function EmployerFile({ manage, run }) {
  const { t } = useTranslation();
  const file = useApi('/fin/entreprise/rh/employeur');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(null);
  const d = file.data;
  if (!d) return null;
  const current = form ?? d.dossier;
  const set = (k) => (e) => setForm({ ...current, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <div id="employer-file" className="trade-details">
      <h3 className="pilot-subtitle">{t('business.hrFile.employerTitle')}</h3>
      <p className="inv-muted inv-note">
        {t('business.hrFile.employerSummary', { n: d.effectif, period: t(`business.hrFile.periodicity.${d.declarationSociale.periodicite}`), days: d.declarationSociale.jours })}
      </p>
      {d.verifierDroitEmployer && <Notice variant="action-needed">{t('business.hrFile.checkRight')}</Notice>}
      {d.complet ? (
        <p className="inv-muted inv-note" id="employer-file-complete">{t('business.hrFile.complete')}</p>
      ) : (
        <p className="business-document-warning" id="employer-file-missing">
          {t('business.hrFile.missing', { list: d.manquants.map((k) => t(`business.hrFile.employer.${k}`)).join(', ') })}
        </p>
      )}
      <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t(open ? 'business.hrFile.hide' : 'business.hrFile.show')}
      </Button>
      {open && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = {
              version: d.version,
              cnasNumber: textOrNull(current.cnasNumber),
              cnasAgency: textOrNull(current.cnasAgency),
              cnasSince: current.cnasSince || null,
              affiliationProof: textOrNull(current.affiliationProof),
              convention: textOrNull(current.convention),
              establishment: textOrNull(current.establishment),
              managerStatus: current.managerStatus || null,
              managerMandate: textOrNull(current.managerMandate),
              ...(d.verifierDroitEmployer ? { rightToEmploy: Boolean(current.rightToEmploy) } : {}),
              nightPremium: current.nightPremium === '' || current.nightPremium == null ? null : Number(current.nightPremium),
              holidayPremium: current.holidayPremium === '' || current.holidayPremium == null ? null : Number(current.holidayPremium),
            };
            if (await run(() => api.put('/fin/entreprise/rh/employeur', body), 'business.hrFile.saved')) {
              setForm(null);
              file.reload();
            }
          }}
        >
          <fieldset disabled={!manage}>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('business.hrFile.employer.cnasNumber'))}
                <input id="employer-cnas-number" value={current.cnasNumber ?? ''} onChange={set('cnasNumber')} maxLength={40} />
              </label>
              <label>
                {fieldLabel(t('business.hrFile.employer.cnasAgency'))}
                <input value={current.cnasAgency ?? ''} onChange={set('cnasAgency')} maxLength={120} />
              </label>
              <label>
                {fieldLabel(t('business.hrFile.employer.cnasSince'))}
                <DateInput value={current.cnasSince ?? ''} onChange={set('cnasSince')} />
              </label>
              <label>
                {fieldLabel(t('business.hrFile.employer.affiliationProof'))}
                <input value={current.affiliationProof ?? ''} onChange={set('affiliationProof')} maxLength={120} />
              </label>
            </div>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('business.hrFile.employer.convention'))}
                <input value={current.convention ?? ''} onChange={set('convention')} maxLength={200} />
              </label>
              <label>
                {fieldLabel(t('business.hrFile.employer.establishment'))}
                <input value={current.establishment ?? ''} onChange={set('establishment')} maxLength={160} />
              </label>
              <label>
                {fieldLabel(t('business.hrFile.employer.managerStatus'))}
                <select id="employer-manager-status" value={current.managerStatus ?? 'a_qualifier'} onChange={set('managerStatus')}>
                  {MANAGER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`business.hrFile.managerStatuses.${s}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('business.hrFile.employer.nightPremium'))}
                <input id="employer-night-premium" type="number" min="0" max="300" step="1" value={current.nightPremium ?? ''} onChange={set('nightPremium')} />
              </label>
              <label>
                {fieldLabel(t('business.hrFile.employer.holidayPremium'))}
                <input id="employer-holiday-premium" type="number" min="0" max="300" step="1" value={current.holidayPremium ?? ''} onChange={set('holidayPremium')} />
              </label>
            </div>
            <p className="inv-muted inv-note">{t('business.hrFile.premiumNote')}</p>
            <label>
              {fieldLabel(t('business.hrFile.employer.managerMandate'))}
              <input value={current.managerMandate ?? ''} onChange={set('managerMandate')} maxLength={300} />
            </label>
            {d.verifierDroitEmployer && (
              <label className="business-check">
                <input id="employer-right" type="checkbox" checked={Boolean(current.rightToEmploy)} onChange={set('rightToEmploy')} />
                {t('business.hrFile.employer.rightToEmploy')}
              </label>
            )}
            <p className="inv-muted inv-note">{t('business.hrFile.managerNote')}</p>
            <Button id="employer-file-save" type="submit" variant="secondary">
              <Save size={16} aria-hidden="true" />
              {t('business.hrFile.save')}
            </Button>
          </fieldset>
        </form>
      )}
      {d.version > 0 && <span className="inv-muted">{t('business.hrFile.version', { n: d.version })}</span>}
    </div>
  );
}

// ---- 02 the individual file ------------------------------------------------------------------

const GROUPS = [
  ['identity', [['birthDate', 'date'], ['address', 'text', 300], ['phone', 'text', 40], ['nationality', 'text', 80]]],
  ['contract', [['cddReason', 'text', 200], ['cddEndsAt', 'date'], ['trialEndsAt', 'date'], ['classification', 'text', 80], ['weeklyHours', 'number']]],
  ['affiliation', [['affiliatedAt', 'date'], ['affiliationProof', 'text', 120]]],
  ['assignment', [['site', 'text', 120], ['service', 'text', 120], ['costCentre', 'text', 60], ['bankName', 'text', 120], ['rib', 'text', 30]]],
  ['integration', [['medicalAt', 'date'], ['safetyTrainingAt', 'date'], ['equipmentAt', 'date'], ['rulesAt', 'date']]],
  ['departure', [['exitReason', 'reason'], ['noticeDays', 'number'], ['finalPayAt', 'date'], ['certificateAt', 'date'], ['socialExitAt', 'date']]],
];

export function EmployeeDossier({ e, manage, canBank, run, currency = 'DZD' }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => ({ ...e.dossier }));
  const groups = GROUPS.filter(([g]) => g !== 'departure' || e.endedAt);
  return (
    <>
    <form
      className="business-form"
      id={`employee-dossier-${e.id}`}
      onSubmit={async (ev) => {
        ev.preventDefault();
        const dossier = {};
        for (const [, fields] of groups)
          for (const [k, kind] of fields) {
            if (k === 'rib' && (!canBank || form.rib === e.dossier.rib)) continue;
            const v = form[k];
            if (kind === 'number') dossier[k] = v === '' || v === null || v === undefined ? null : Number(v);
            else if (kind === 'text') dossier[k] = textOrNull(v);
            else dossier[k] = v || null;
          }
        await run(() => api.put(`/fin/entreprise/personnel/${e.id}`, { dossier }, { ifMatch: e.version }), 'business.hrFile.dossierSaved');
      }}
    >
      {e.alertes?.length > 0 && (
        <ul className="business-document-warning" data-alerts={e.alertes.join(' ')}>
          {e.alertes.map((a) => (
            <li key={a}>{t(`business.hrFile.alerts.${a}`)}</li>
          ))}
        </ul>
      )}
      <fieldset disabled={!manage}>
        {groups.map(([g, fields]) => (
          <fieldset key={g} className="business-form-row">
            <legend>{t(`business.hrFile.groups.${g}`)}</legend>
            {fields.map(([k, kind, max]) => {
              if (k === 'rib' && e.dossier.rib === undefined) return null;
              const value = form[k] ?? '';
              const onChange = (ev) => setForm((p) => ({ ...p, [k]: ev.target.value }));
              return (
                <label key={k}>
                  {fieldLabel(t(`business.hrFile.fields.${k}`))}
                  {kind === 'date' ? (
                    <DateInput value={value} onChange={onChange} />
                  ) : kind === 'reason' ? (
                    <select value={value} onChange={onChange}>
                      <option value="">—</option>
                      {EXIT_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {t(`business.hrFile.exitReasons.${r}`)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input type={kind === 'number' ? 'number' : 'text'} min={kind === 'number' ? 0 : undefined} value={value} onChange={onChange} maxLength={max} disabled={k === 'rib' && !canBank} />
                  )}
                </label>
              );
            })}
          </fieldset>
        ))}
        <Button type="submit" variant="secondary">
          <Save size={16} aria-hidden="true" />
          {t('business.hrFile.saveDossier')}
        </Button>
      </fieldset>
    </form>
    <ContractHistory e={e} currency={currency} />
    {manage && <AmendmentForm e={e} canBank={canBank} run={run} currency={currency} />}
    </>
  );
}

const CONTRACT_KINDS = ['cdi', 'cdd', 'stage', 'apprenti', 'interim', 'autre'];

/** complement 3: the contract history — every change of the contract and every amendment, never rewritten. */
function ContractHistory({ e, currency }) {
  const { t, i18n } = useTranslation();
  const rows = e.dossier.historique ?? [];
  const show = (c, v) => {
    if (v === null || v === undefined) return '—';
    if (c.field === 'baseSalary') return formatAmount(i18n.language, v, currency);
    if (c.field === 'contract') return t(`business.g.contracts.${v}`, { defaultValue: v });
    if (c.field === 'partTime') return v ? t('business.hrFile.history.yes') : t('business.hrFile.history.no');
    if (c.field === 'startedAt' || c.field === 'endedAt') return formatDate(i18n.language, v);
    return String(v);
  };
  return (
    <div className="trade-details" id={`contract-history-${e.id}`}>
      <h4 className="pilot-subtitle">{t('business.hrFile.history.title')}</h4>
      {rows.length === 0 ? (
        <p className="inv-muted">{t('business.hrFile.history.none')}</p>
      ) : (
        <ul className="trade-pieces">
          {[...rows].reverse().map((h, i) => (
            <li key={`${h.at}-${i}`} data-amendment={h.amendment ? 'yes' : 'no'}>
              <span>
                <strong>{formatDate(i18n.language, h.at)}</strong>
                {h.amendment && ` · ${t('business.hrFile.history.amendment', { date: formatDate(i18n.language, h.amendment.signedAt), subject: h.amendment.subject })}`}
                {h.changes.map((c) => (
                  <span key={c.field} className="fin-hint">
                    {' · '}
                    {t(`business.hrFile.history.fields.${c.field}`)}
                    {'before' in c ? ` : ${show(c, c.before)} → ${show(c, c.after)}` : ` : ${t('business.hrFile.history.hidden')}`}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** complement 3: an amendment (« avenant ») — signed on a date, with its subject and the terms it changes. */
function AmendmentForm({ e, canBank, run, currency }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const blank = { signedAt: '', subject: '', position: e.position ?? '', contract: e.contract, partTime: Boolean(e.partTime), baseSalary: '' };
  const [f, setF] = useState(blank);
  if (!open)
    return (
      <Button type="button" variant="ghost" id={`amendment-open-${e.id}`} onClick={() => setOpen(true)}>
        {t('business.hrFile.history.add')}
      </Button>
    );
  return (
    <form
      className="business-form"
      id={`amendment-${e.id}`}
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (!f.signedAt || !f.subject.trim()) return;
        const body = { amendment: { signedAt: f.signedAt, subject: f.subject.trim() } };
        if (f.position.trim() && f.position.trim() !== e.position) body.position = f.position.trim();
        if (f.contract !== e.contract) body.contract = f.contract;
        if (f.partTime !== Boolean(e.partTime)) body.partTime = f.partTime;
        if (canBank && f.baseSalary !== '') body.baseSalary = toMinorUnits(f.baseSalary, currency, { allowZero: true });
        if (await run(() => api.put(`/fin/entreprise/personnel/${e.id}`, body, { ifMatch: e.version }), 'business.hrFile.history.saved')) setOpen(false);
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.hrFile.history.signedAt'))}
          <DateInput id={`amendment-date-${e.id}`} value={f.signedAt} onChange={(ev) => setF((p) => ({ ...p, signedAt: ev.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('business.hrFile.history.subject'))}
          <input id={`amendment-subject-${e.id}`} value={f.subject} maxLength={200} onChange={(ev) => setF((p) => ({ ...p, subject: ev.target.value }))} required />
        </label>
      </div>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.hrFile.history.fields.position'))}
          <input value={f.position} maxLength={120} onChange={(ev) => setF((p) => ({ ...p, position: ev.target.value }))} />
        </label>
        <label>
          {fieldLabel(t('business.hrFile.history.fields.contract'))}
          <select value={f.contract} onChange={(ev) => setF((p) => ({ ...p, contract: ev.target.value }))}>
            {CONTRACT_KINDS.map((c) => (
              <option key={c} value={c}>
                {t(`business.g.contracts.${c}`, { defaultValue: c })}
              </option>
            ))}
          </select>
        </label>
        {canBank && <AmountField id={`amendment-salary-${e.id}`} label={t('business.hrFile.history.newSalary')} currency={currency} value={f.baseSalary} onChange={(v) => setF((p) => ({ ...p, baseSalary: v }))} />}
      </div>
      <label className="business-check">
        <input type="checkbox" checked={f.partTime} onChange={(ev) => setF((p) => ({ ...p, partTime: ev.target.checked }))} />
        {t('business.hrFile.history.fields.partTime')}
      </label>
      <Button type="submit" variant="secondary" id={`amendment-save-${e.id}`}>
        <Save size={16} aria-hidden="true" />
        {t('business.hrFile.history.save')}
      </Button>
    </form>
  );
}
