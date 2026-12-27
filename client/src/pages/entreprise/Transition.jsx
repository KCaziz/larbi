import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Calculator, Compass, ListChecks, Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey, setPublicWindow } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { fiscalText } from '../outils/regimeGuide.js';
import { CeilingAlert } from './AeActivity.jsx';
import '../outils/FiscalSocial.css';

// ECR-0051 (2026-12-07) « Passage à une structure supérieure » (Auto-entrepreneurs, Micro-importation).
// The situation, the ceiling, the paths compared side by side (CMP-004, without recommendation), a
// simulation that writes nothing, and the sheet of steps and documents of one structure. Every figure is
// the server's, computed only from rules the administrator confirmed; the others stay blocked.

const PATH = '/fin/entreprise/transition';
const EXPLORE = ['ceiling', 'hiring', 'partners', 'assets', 'financing', 'clients'];
const optionalLabel = (t, key) => fieldLabel(`${t(key)} (${t('business.prod.optional')})`);
const pct = (part) => Math.round(part * 100);

export function TransitionSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const view = useApi(PATH);
  const [sim, setSim] = useState(null);
  const v = view.data;
  if (!v) return view.status === 'loading' ? <LoadingState /> : null;
  const currency = business.currency;
  const money = (x) => formatMoney(i18n.language, x, currency);
  const write = v.peutModifier && can('transition.write');
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) view.reload();
    return ok;
  };
  return (
    <>
      <section aria-labelledby="trn-title">
        <h2 id="trn-title">
          <ArrowUpRight size={18} aria-hidden="true" /> {t('business.trn.title')}
        </h2>
        <p className="business-blocked-intro">{t('business.trn.intro')}</p>
        {v.exploration && <Exploration />}
        <States v={v} />
        <Threshold seuil={v.seuil} money={money} />
        {write ? <ProfileForm v={v} currency={currency} after={after} /> : v.profil && <ProfileRead profil={v.profil} money={money} />}
      </section>

      {v.parcours.length > 0 && (
        <section aria-labelledby="trn-paths">
          <h2 id="trn-paths">
            <Compass size={18} aria-hidden="true" /> {t('business.trn.pathsTitle')}
          </h2>
          <p className="business-blocked-intro">{t('business.trn.pathsIntro')}</p>
          <Paths paths={v.parcours} money={money} sheets={v.feuillesOuvertes} onList={write && v.profil ? (target) => after(() => api.post(`${PATH}/demarches`, { target }), 'business.trn.listed') : null} />
          <p className="trn-norec">{t('business.trn.noRecommendation')}</p>
        </section>
      )}

      <section aria-labelledby="trn-sim">
        <h2 id="trn-sim">
          <Calculator size={18} aria-hidden="true" /> {t('business.trn.simTitle')}
        </h2>
        <p className="business-blocked-intro">{t('business.trn.simIntro')}</p>
        <SimulationForm v={v} currency={currency} run={run} onResult={setSim} />
        {sim && (
          <div className="trn-sim-result" role="region" aria-label={t('business.trn.simResult')}>
            <p className="trn-sim-hyp">{t('business.trn.simHypothesis', { revenue: money(sim.hypotheses.chiffreAffaires), status: t(`business.trn.statuses.${sim.hypotheses.statutActuel}`) })}</p>
            <Threshold seuil={sim.seuil} money={money} />
            <Paths paths={sim.parcours} money={money} sheets={[]} onList={null} />
          </div>
        )}
      </section>

      {v.feuille && <Sheet sheet={v.feuille} write={write} money={money} currency={currency} after={after} />}
      {write && v.evolutions?.length > 0 && <Evolution v={v} run={run} />}
    </>
  );
}

const localDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/**
 * AE correctifs T12 (2026-12-20, the user's decision: « la même organisation à qui on va faire évoluer son statut »):
 * once the decision is taken, the owner makes the organisation evolve to its new structure from a date of the current
 * month. The months before are closed (the AE history stays as it was); the open invoices and balances carry on.
 */
function Evolution({ v, run }) {
  const { t } = useTranslation();
  const k = (key, values) => t(`business.trn.evolution.${key}`, values);
  const [form, setForm] = useState({ target: v.feuille?.cible && v.evolutions.includes(v.feuille.cible) ? v.feuille.cible : v.evolutions[0], effectiveAt: localDay(), reason: '', confirm: false });
  const [key] = useState(newIdempotencyKey);
  const set = (field) => (event) => setForm((p) => ({ ...p, [field]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const today = localDay();
  return (
    <section aria-labelledby="trn-evolution" id="trn-evolution">
      <h2 id="trn-evolution">
        <ArrowUpRight size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <form
        className="business-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = { target: form.target, effectiveAt: form.effectiveAt, reason: form.reason.trim(), confirm: true };
          let done = null;
          const ok = await run(async () => {
            done = await api.post(`${PATH}/evolution`, body, { idempotencyKey: key });
            return done;
          }, 'business.trn.evolution.done');
          // The organisation now belongs to its new public: the space opens on that window, not on the AE one.
          if (ok) {
            setPublicWindow(done?.changement?.toPublic ?? null);
            window.location.assign('/pro');
          }
        }}
      >
        <label>
          {fieldLabel(k('target'))}
          <select id="trn-evolution-target" value={form.target} onChange={set('target')}>
            {v.evolutions.map((key) => (
              <option key={key} value={key}>
                {t(`business.trn.statuses.${key}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(k('date'))}
          <input type="date" id="trn-evolution-date" value={form.effectiveAt} min={`${today.slice(0, 7)}-01`} max={today} onChange={set('effectiveAt')} required />
        </label>
        <label>
          {fieldLabel(k('reason'))}
          <input id="trn-evolution-reason" value={form.reason} minLength={3} maxLength={300} onChange={set('reason')} required />
        </label>
        {v.espaceApres && (
          <p className="fin-hint" id="trn-evolution-space" data-space={v.espaceApres}>
            {k(`space.${v.espaceApres}`)}
          </p>
        )}
        <p className="fin-hint">{k('effects')}</p>
        <label className="identity-choice">
          <input type="checkbox" id="trn-evolution-confirm" checked={form.confirm} onChange={set('confirm')} /> {fieldLabel(k('confirm', { target: t(`business.trn.statuses.${form.target}`) }))}
        </label>
        <Button type="submit" variant="primary" disabled={!form.confirm}>
          {k('submit')}
        </Button>
      </form>
    </section>
  );
}

function Exploration() {
  const { t } = useTranslation();
  return (
    <div className="trn-explore">
      <h3>{t('business.trn.exploreTitle')}</h3>
      <p>{t('business.trn.exploreIntro')}</p>
      <ul>
        {EXPLORE.map((q) => (
          <li key={q}>{t(`business.trn.explore.${q}`)}</li>
        ))}
      </ul>
    </div>
  );
}

function States({ v }) {
  const { t } = useTranslation();
  const missing = v.manquants.filter((m) => m !== 'profile');
  if (missing.length === 0 && v.nonConfirmes.length === 0) return null;
  return (
    <div className="trn-state" role="note">
      <strong>{t('business.trn.dataState')}</strong>
      <ul>
        {missing.map((m) => (
          <li key={`m-${m}`}>{t(`business.trn.missing.${m}`)}</li>
        ))}
        {v.nonConfirmes.map((m) => (
          <li key={`u-${m}`}>{t(`business.trn.unconfirmed.${m}`)}</li>
        ))}
      </ul>
    </div>
  );
}

function Threshold({ seuil, money }) {
  const { t } = useTranslation();
  if (seuil.statut === 'non_applicable') return <p className="trn-threshold-note">{t('business.trn.threshold.notApplicable')}</p>;
  if (seuil.statut === 'non_publie') return <p className="trn-blocked">{t('business.trn.threshold.notPublished')}</p>;
  if (seuil.statut === 'inconnu') return <p className="trn-threshold-note">{t('business.trn.threshold.unknown', { ceiling: money(seuil.plafond) })}</p>;
  const width = Math.min(100, pct(seuil.part));
  return (
    <div className={`trn-gauge trn-${seuil.statut}`}>
      <p className="trn-gauge-head">
        <strong>{t(`business.trn.threshold.${seuil.statut}`)}</strong> — {t('business.trn.threshold.share', { share: pct(seuil.part), revenue: money(seuil.chiffreAffaires), ceiling: money(seuil.plafond) })}
      </p>
      <div className="trn-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={width} aria-label={t('business.trn.threshold.label')}>
        <span style={{ width: `${width}%` }} />
        <i style={{ insetInlineStart: `${pct(seuil.seuilProche)}%` }} aria-hidden="true" />
      </div>
      <p className="trn-gauge-foot">{seuil.marge >= 0 ? t('business.trn.threshold.margin', { margin: money(seuil.marge) }) : t('business.trn.threshold.over', { over: money(-seuil.marge) })}</p>
      <CeilingAlert seuil={{ part: seuil.part, plafond: seuil.plafond, base: seuil.chiffreAffaires }} money={money} id="transition-ceiling-alert" />
    </div>
  );
}

function ProfileRead({ profil, money }) {
  const { t } = useTranslation();
  return (
    <dl className="trn-profile">
      <dt>{t('business.trn.currentStatus')}</dt>
      <dd>{t(`business.trn.statuses.${profil.statutActuel}`)}</dd>
      <dt>{t('business.trn.revenue')}</dt>
      <dd>{profil.chiffreAffaires === null ? t('business.trn.unknown') : money(profil.chiffreAffaires)}</dd>
      <dt>{t('business.trn.headcount')}</dt>
      <dd>{profil.effectif ?? t('business.trn.unknown')}</dd>
      {profil.projet && (
        <>
          <dt>{t('business.trn.project')}</dt>
          <dd>{profil.projet}</dd>
        </>
      )}
    </dl>
  );
}

function ProfileForm({ v, currency, after }) {
  const { t, i18n } = useTranslation();
  const p = v.profil;
  const initial = () => ({
    revenue: p?.chiffreAffaires != null ? fromMinorUnits(p.chiffreAffaires, currency) : '',
    source: p?.source ?? 'saisi',
    headcount: p?.effectif != null ? String(p.effectif) : '',
    project: p?.projet ?? '',
    status: p?.statutActuel ?? v.prerempli.statutActuel ?? v.statuts.liste[0].cle,
  });
  const [form, setForm] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value, ...(field === 'revenue' ? { source: 'saisi' } : {}) }));
  const invoiced = v.prerempli.chiffreAffairesFactures;
  return (
    <form
      className="business-form trn-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const revenue = form.revenue.trim() === '' ? null : toMinorUnits(form.revenue, currency, { allowZero: true });
        if (form.revenue.trim() !== '' && revenue === null) return setInvalid(true);
        setInvalid(false);
        const body = {
          annualRevenue: revenue,
          revenueSource: form.source,
          headcount: form.headcount.trim() === '' ? null : Number(form.headcount),
          project: form.project.trim() || null,
          currentStatus: form.status,
          ...(p ? { version: p.version } : {}),
        };
        await after(() => api.put(PATH, body), p ? 'business.trn.saved' : 'business.trn.declared');
      }}
    >
      <h3>{t(p ? 'business.trn.situation' : 'business.trn.declare')}</h3>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.trn.currentStatus'))}
          <select id="trn-status" value={form.status} onChange={set('status')} required>
            {v.statuts.liste.map((s) => (
              <option key={s.cle} value={s.cle}>
                {t(`business.trn.statuses.${s.cle}`)}
              </option>
            ))}
          </select>
          <small>{t('business.trn.listVersion', { version: v.statuts.version })}</small>
        </label>
        <label>
          {optionalLabel(t, 'business.trn.revenue')}
          <input id="trn-revenue" inputMode="decimal" value={form.revenue} onChange={set('revenue')} aria-invalid={invalid || undefined} />
          <small>{t('business.trn.revenueHint', { year: v.prerempli.annee })}</small>
        </label>
        <label>
          {optionalLabel(t, 'business.trn.headcount')}
          <input id="trn-headcount" type="number" min={0} step={1} value={form.headcount} onChange={set('headcount')} />
        </label>
      </div>
      {invoiced !== null && (
        <p className="trn-prefill">
          {t('business.trn.invoiced', { amount: formatMoney(i18n.language, invoiced, currency), year: v.prerempli.annee })}{' '}
          <Button type="button" variant="secondary" onClick={() => setForm((f) => ({ ...f, revenue: fromMinorUnits(invoiced, currency), source: 'factures' }))}>
            {t('business.trn.useInvoiced')}
          </Button>
        </p>
      )}
      {invalid && <p className="business-message is-error">{t('business.trn.invalidAmount')}</p>}
      <label>
        {optionalLabel(t, 'business.trn.project')}
        <textarea id="trn-project" rows={2} maxLength={250} value={form.project} onChange={set('project')} placeholder={t('business.trn.projectHint')} />
      </label>
      <Button type="submit">{t(p ? 'business.trn.save' : 'business.trn.doDeclare')}</Button>
    </form>
  );
}

function TaxCell({ tax, money }) {
  const { t, i18n } = useTranslation();
  // R45-E: the real regime taxes the result — the rates of the référentiel, no figure.
  if (tax.statut === 'referentiel') return <span>{fiscalText(t, tax.code)}</span>;
  if (tax.statut === 'estime') return <span>{t('business.trn.tax.estimated', { amount: money(tax.montant), rate: (tax.taux * 100).toLocaleString(i18n.language === 'tzm' ? 'fr' : i18n.language) })}</span>;
  if (tax.statut === 'bloque') return <span className="trn-blocked-cell">{t('business.trn.blocked')}</span>;
  return <span className="trn-blocked-cell">{t(`business.trn.tax.${tax.statut}`)}</span>;
}

const ROWS = ['personne', 'responsabilite', 'regime', 'tax', 'social', 'forms', 'activity', 'costs', 'pending'];

function Paths({ paths, money, sheets, onList }) {
  const { t } = useTranslation();
  const cell = (p, row) => {
    switch (row) {
      case 'personne':
        return t(`business.trn.person.${p.personne}`);
      case 'responsabilite':
        return t(`business.trn.liability.${p.responsabilite}`);
      case 'regime':
        return t(`business.trn.regime.${p.regime}`);
      case 'tax':
        return (
          <>
            <TaxCell tax={p.chargesFiscales} money={money} />
            {/* R45-E: the label Startup — exonerated for 4 years, 2 more if renewed; SPAS is for labelled startups. */}
            {p.referentiel?.labelStartup && <small className="trn-check trn-label"> {t(p.referentiel.labelStartup.requis ? 'business.trn.labelRequired' : 'business.trn.labelOption', { years: p.referentiel.labelStartup.annees, renewal: p.referentiel.labelStartup.renouvellement })}</small>}
          </>
        );
      case 'social':
        // The confirmed rule (PARM-005) speaks of the CASNOS; the CNAS of the employees comes from the référentiel.
        if (p.chargesSociales.statut === 'texte')
          return (
            <>
              {p.chargesSociales.texte}
              {p.chargesSociales.codes?.includes('CNAS') && <p className="trn-check">{t('regimeGuide.social.CNAS')}</p>}
            </>
          );
        if (p.chargesSociales.statut === 'referentiel')
          return (
            <ul className="regime-guide-list">
              {p.chargesSociales.codes.map((code) => (
                <li key={code}>{t(`regimeGuide.social.${code}`)}</li>
              ))}
            </ul>
          );
        return <span className="trn-blocked-cell">{t('business.trn.blocked')}</span>;
      case 'forms':
        return (
          <>
            {p.obligations.formulaires.join(', ') || '—'}
            {p.obligations.aVerifier && <small className="trn-check"> {t('business.trn.toCheck')}</small>}
          </>
        );
      case 'activity':
        return p.activite.effectif === null ? t('business.trn.unknown') : t(p.activite.employeur ? 'business.trn.employer' : 'business.trn.noStaff', { count: p.activite.effectif });
      case 'costs':
        if (!p.coutsAdministratifs) return '—';
        if (p.coutsAdministratifs.renseignes === 0) return <span className="trn-blocked-cell">{t('business.trn.costsNone')}</span>;
        return (
          <>
            {money(p.coutsAdministratifs.total)}
            {p.coutsAdministratifs.aRenseigner > 0 && <small className="trn-check"> {t('business.trn.costsMissing', { count: p.coutsAdministratifs.aRenseigner })}</small>}
          </>
        );
      case 'pending':
        return p.reglesEnAttente.length === 0 ? t('business.trn.allConfirmed') : p.reglesEnAttente.map((k) => t(`business.trn.rules.${k}`)).join(' ; ');
      default:
        return null;
    }
  };
  return (
    <div className="trn-paths-wrap">
      <table className="trn-paths">
        <caption className="sr-only">{t('business.trn.pathsTitle')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('business.trn.criterion')}</th>
            {paths.map((p) => (
              <th scope="col" key={p.statut} className={p.actuel ? 'is-current' : ''}>
                {t(`business.trn.statuses.${p.statut}`)}
                {p.actuel && <small> {t('business.trn.current')}</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row}>
              <th scope="row">{t(`business.trn.rows.${row}`)}</th>
              {paths.map((p) => (
                <td key={p.statut}>{cell(p, row)}</td>
              ))}
            </tr>
          ))}
          {onList && (
            <tr>
              <th scope="row">{t('business.trn.rows.sheet')}</th>
              {paths.map((p) => (
                <td key={p.statut}>
                  {!p.actuel && (
                    <Button type="button" variant="secondary" onClick={() => onList(p.statut)} aria-label={t('business.trn.listFor', { status: t(`business.trn.statuses.${p.statut}`) })}>
                      {t(sheets.includes(p.statut) ? 'business.trn.openSheet' : 'business.trn.list')}
                    </Button>
                  )}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function SimulationForm({ v, currency, run, onResult }) {
  const { t } = useTranslation();
  const [revenue, setRevenue] = useState('');
  const [headcount, setHeadcount] = useState('');
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const amount = toMinorUnits(revenue, currency, { allowZero: true });
        if (amount === null) return;
        await run(async () => {
          const res = await api.post(`${PATH}/simulation`, { annualRevenue: amount, ...(headcount.trim() !== '' ? { headcount: Number(headcount) } : {}), ...(v.profil ? {} : { currentStatus: v.prerempli.statutActuel }) });
          onResult(res);
        }, 'business.trn.simulated');
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.trn.simRevenue'))}
          <input id="trn-sim-revenue" inputMode="decimal" value={revenue} onChange={(e) => setRevenue(e.target.value)} required />
        </label>
        <label>
          {optionalLabel(t, 'business.trn.headcount')}
          <input id="trn-sim-headcount" type="number" min={0} step={1} value={headcount} onChange={(e) => setHeadcount(e.target.value)} />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        {t('business.trn.simulate')}
      </Button>
    </form>
  );
}

function ItemRow({ item, write, money, currency, after }) {
  const { t } = useTranslation();
  const [cost, setCost] = useState(item.cout != null ? fromMinorUnits(item.cout, currency) : '');
  const label = item.personnalise ? item.libelle : t(`business.trn.items.${item.libelle}`);
  const put = (body, okKey) => after(() => api.put(`${PATH}/elements/${item.id}`, body), okKey);
  return (
    <li className={`trn-item is-${item.statut}`}>
      <span className="trn-item-label">
        {label}
        {item.personnalise && <small> {t('business.trn.custom')}</small>}
      </span>
      {write ? (
        <span className="trn-item-tools">
          <select aria-label={t('business.trn.itemStatus', { item: label })} value={item.statut} onChange={(e) => put({ status: e.target.value }, 'business.trn.itemSaved')}>
            {['todo', 'done', 'na'].map((s) => (
              <option key={s} value={s}>
                {t(`business.trn.itemStatuses.${s}`)}
              </option>
            ))}
          </select>
          <input inputMode="decimal" aria-label={t('business.trn.itemCost', { item: label })} placeholder={t('business.trn.costPlaceholder')} value={cost} onChange={(e) => setCost(e.target.value)} />
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const amount = cost.trim() === '' ? null : toMinorUnits(cost, currency, { allowZero: true });
              if (cost.trim() !== '' && amount === null) return;
              put({ cost: amount }, 'business.trn.itemSaved');
            }}
          >
            {t('business.trn.saveCost')}
          </Button>
        </span>
      ) : (
        <span className="trn-item-tools">
          {t(`business.trn.itemStatuses.${item.statut}`)}
          {item.cout != null && ` · ${money(item.cout)}`}
        </span>
      )}
    </li>
  );
}

function Sheet({ sheet, write, money, currency, after }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ kind: 'step', label: '' });
  const [key, setKey] = useState(newIdempotencyKey());
  const target = t(`business.trn.statuses.${sheet.cible}`);
  return (
    <section aria-labelledby="trn-sheet">
      <h2 id="trn-sheet">
        <ListChecks size={18} aria-hidden="true" /> {t('business.trn.sheetTitle', { status: target })}
      </h2>
      <p className="business-blocked-intro">{t('business.trn.sheetIntro')}</p>
      <ul className="prod-kpis">
        <li>
          <span>{t('business.trn.progress')}</span>
          <strong>
            {sheet.avancement.faits} / {sheet.avancement.total}
          </strong>
        </li>
        <li>
          <span>{t('business.trn.costsTotal')}</span>
          <strong>{money(sheet.couts.total)}</strong>
        </li>
        <li className={sheet.couts.aRenseigner > 0 ? 'is-alert' : ''}>
          <span>{t('business.trn.costsToFill')}</span>
          <strong>{sheet.couts.aRenseigner}</strong>
        </li>
      </ul>
      <h3>{t('business.trn.steps')}</h3>
      <ul className="trn-items">
        {sheet.demarches.map((i) => (
          <ItemRow key={`${i.id}-${i.cout}`} item={i} write={write} money={money} currency={currency} after={after} />
        ))}
      </ul>
      <h3>{t('business.trn.documents')}</h3>
      <ul className="trn-items">
        {sheet.documents.map((i) => (
          <ItemRow key={`${i.id}-${i.cout}`} item={i} write={write} money={money} currency={currency} after={after} />
        ))}
      </ul>
      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await after(() => api.post(`${PATH}/elements`, { kind: form.kind, label: form.label.trim() }, { idempotencyKey: key }), 'business.trn.itemAdded')) {
              setForm({ kind: form.kind, label: '' });
              setKey(newIdempotencyKey());
            }
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.trn.itemKind'))}
              <select id="trn-item-kind" value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
                <option value="step">{t('business.trn.kinds.step')}</option>
                <option value="document">{t('business.trn.kinds.document')}</option>
              </select>
            </label>
            <label>
              {fieldLabel(t('business.trn.itemLabel'))}
              <input id="trn-item-label" type="text" minLength={2} maxLength={250} value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} required />
            </label>
          </div>
          <Button type="submit" variant="secondary">
            <Plus size={14} aria-hidden="true" /> {t('business.trn.addItem')}
          </Button>
        </form>
      )}
    </section>
  );
}
