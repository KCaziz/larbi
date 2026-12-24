import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, Download, Landmark, Plus, Target, Trash2, Users } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// Lot S (2026-12-07): proposition de valeur (ECR-0057), modèle économique et prix (ECR-0058, ECR-0209),
// registre des associés (ECR-0069). Amounts typed in the currency, sent in its smallest unit.

const pct = (value) => (value === null || value === undefined ? null : `${(value * 100).toFixed(1).replace('.0', '')} %`);


// ---- ECR-0057 ----------------------------------------------------------------------------------

export function ValuePropositionSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/proposition-valeur');
  const write = can('validation.write');
  const [form, setForm] = useState(null);
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const { actuelle, versions, hypotheses } = data.data;
  const edit = () => setForm({ segment: actuelle?.segment ?? '', probleme: actuelle?.probleme ?? '', benefice: actuelle?.benefice ?? '', preuves: actuelle?.preuves.map((p) => p.id) ?? [] });
  const save = async (e) => {
    e.preventDefault();
    const body = { segment: form.segment.trim(), probleme: form.probleme.trim(), benefice: form.benefice.trim(), preuves: form.preuves, versionAttendue: actuelle?.version ?? 0 };
    if (await run(() => api.post('/fin/entreprise/proposition-valeur', body, { idempotencyKey: newIdempotencyKey() }), 'startupModel.proposition.saved')) {
      setForm(null);
      data.reload();
    }
  };

  return (
    <section className="startup-validation" aria-labelledby="proposition-title">
      <h2 id="proposition-title">
        <Target size={18} aria-hidden="true" /> {t('startupModel.proposition.title')}
      </h2>
      <p className="business-blocked-intro">{t('startupModel.proposition.intro')}</p>
      {!actuelle ? (
        <p className="business-empty">{t('startupModel.proposition.empty')}</p>
      ) : (
        <article className={`watch-card hyp-${actuelle.statut === 'demontree' ? 'validee' : 'a_tester'}`}>
          <div className="watch-card-top">
            <span className="watch-theme">{t('startupModel.proposition.version', { version: actuelle.version, date: formatDate(i18n.language, actuelle.creeLe) })}</span>
            <span className={`watch-state state-${actuelle.statut === 'demontree' ? 'inForce' : 'upcoming'}`}>{t(`startupModel.proposition.statuses.${actuelle.statut}`)}</span>
          </div>
          <dl className="startup-proposition">
            {['segment', 'probleme', 'benefice'].map((part) => (
              <div key={part}>
                <dt>
                  {t(`startupModel.proposition.${part}`)}
                  {actuelle.nonDemontres.includes(part) && <em> — {t('startupModel.proposition.notShown')}</em>}
                </dt>
                <dd>{actuelle[part]}</dd>
              </div>
            ))}
          </dl>
          <p className="watch-ref">{actuelle.preuves.length ? t('startupModel.proposition.proofs', { list: actuelle.preuves.map((p) => `${p.statement} (${t(`startupValidation.statuses.${p.status}`)})`).join(' · ') }) : t('startupModel.proposition.noProof')}</p>
          {actuelle.preuvesSupprimees > 0 && <p className="watch-ref">{t('startupModel.proposition.proofsDeleted', { count: actuelle.preuvesSupprimees })}</p>}
        </article>
      )}
      {write && !form && (
        <Button type="button" variant="secondary" onClick={edit}>
          {actuelle ? t('startupModel.proposition.edit') : t('startupModel.proposition.create')}
        </Button>
      )}
      {form && (
        <form className="business-form" onSubmit={save}>
          {['segment', 'probleme', 'benefice'].map((part) => (
            <label key={part}>
              {fieldLabel(t(`startupModel.proposition.${part}`))}
              <input value={form[part]} onChange={(e) => setForm({ ...form, [part]: e.target.value })} required minLength={2} maxLength={250} placeholder={t(`startupModel.proposition.${part}Placeholder`)} />
            </label>
          ))}
          <fieldset>
            <legend>{t('startupModel.proposition.proofsLegend')}</legend>
            {hypotheses.length === 0 && <p className="business-empty">{t('startupModel.proposition.noHypothesis')}</p>}
            {hypotheses.map((h) => (
              <label key={h.id} className="business-late-label">
                <input type="checkbox" checked={form.preuves.includes(h.id)} onChange={(e) => setForm({ ...form, preuves: e.target.checked ? [...form.preuves, h.id] : form.preuves.filter((id) => id !== h.id) })} /> {h.statement} ({t(`startupValidation.statuses.${h.status}`)})
              </label>
            ))}
          </fieldset>
          <div className="watch-actions">
            <Button type="submit">{t('startupModel.save')}</Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              {t('startupModel.cancel')}
            </Button>
          </div>
        </form>
      )}
      {versions.length > 1 && (
        <details>
          <summary>{t('startupModel.proposition.history', { count: versions.length - 1 })}</summary>
          <ul className="business-late">
            {versions.slice(1).map((v) => (
              <li key={v.id}>
                <span className="business-late-label">
                  v{v.version} — {v.segment} · {v.probleme} · {v.benefice}
                </span>
                <span className="business-late-due">{formatDate(i18n.language, v.creeLe)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// ---- ECR-0058 / ECR-0209 ------------------------------------------------------------------------

const emptyRevenue = { label: '', unit: '', price: '', unitCost: '', volume: '' };
const emptyCost = { label: '', amount: '' };

function toForm(s, currency) {
  return {
    nom: s.nom,
    revenus: s.revenus.map((r) => ({ label: r.label, unit: r.unit ?? '', price: fromMinorUnits(r.price, currency), unitCost: fromMinorUnits(r.unitCost ?? 0, currency), volume: String(r.volume) })),
    couts: s.couts.map((c) => ({ label: c.label, amount: fromMinorUnits(c.amount, currency) })),
    partenaires: s.partenaires.map((p) => ({ name: p.name, critical: Boolean(p.critical) })),
    canaux: s.canaux.join(', '),
    hypothesesCroissance: s.hypothesesCroissance ?? '',
    croissanceMensuelle: s.croissanceMensuelle === null ? '' : String(s.croissanceMensuelle),
    horizonMois: String(s.horizonMois),
    budgetLancement: s.budgetLancement === null ? '' : fromMinorUnits(s.budgetLancement, currency),
    persona: s.persona ?? '',
    tailleMarche: s.tailleMarche ?? '',
  };
}

// The form, read back to what the server takes; null with the faulty field when an amount is not one.
function fromForm(f, currency) {
  const money = (text, allowZero = true) => (String(text).trim() === '' ? 0 : toMinorUnits(text, currency, { allowZero }));
  const revenus = f.revenus.filter((r) => r.label.trim()).map((r) => ({ label: r.label.trim(), unit: r.unit.trim(), price: money(r.price), unitCost: money(r.unitCost), volume: Number(String(r.volume).replace(',', '.')) || 0 }));
  const couts = f.couts.filter((c) => c.label.trim()).map((c) => ({ label: c.label.trim(), amount: money(c.amount) }));
  if (revenus.some((r) => r.price === null || r.unitCost === null) || couts.some((c) => c.amount === null)) return null;
  const budget = String(f.budgetLancement).trim() === '' ? null : toMinorUnits(f.budgetLancement, currency, { allowZero: true });
  if (String(f.budgetLancement).trim() !== '' && budget === null) return null;
  return {
    nom: f.nom.trim(),
    revenus,
    couts,
    partenaires: f.partenaires.filter((p) => p.name.trim()).map((p) => ({ name: p.name.trim(), critical: p.critical })),
    canaux: f.canaux.split(',').map((c) => c.trim()).filter(Boolean),
    hypothesesCroissance: f.hypothesesCroissance.trim() || null,
    croissanceMensuelle: String(f.croissanceMensuelle).trim() === '' ? null : Number(String(f.croissanceMensuelle).replace(',', '.')),
    horizonMois: Number(f.horizonMois) || 12,
    budgetLancement: budget,
    persona: f.persona.trim() || null,
    tailleMarche: f.tailleMarche.trim() || null,
  };
}

function ScenarioEditor({ initial, currency, onSave, onCancel }) {
  const { t } = useTranslation();
  const [f, setF] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const setRow = (list, index, patch) => setF({ ...f, [list]: f[list].map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  const removeRow = (list, index) => setF({ ...f, [list]: f[list].filter((_, i) => i !== index) });
  return (
    <form
      className="business-form"
      onSubmit={(e) => {
        e.preventDefault();
        const body = fromForm(f, currency);
        setInvalid(!body);
        if (body) onSave(body);
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('startupModel.model.name'))}
          <input value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required minLength={2} maxLength={120} />
        </label>
        <label>
          {fieldLabel(t('startupModel.model.horizon'))}
          <input type="number" min={1} max={60} value={f.horizonMois} onChange={(e) => setF({ ...f, horizonMois: e.target.value })} />
        </label>
        <label>
          {fieldLabel(t('startupModel.model.growth'))}
          <input inputMode="decimal" value={f.croissanceMensuelle} onChange={(e) => setF({ ...f, croissanceMensuelle: e.target.value })} placeholder="0" />
        </label>
        <label>
          {fieldLabel(t('startupModel.model.launchBudget'))}
          <input inputMode="decimal" value={f.budgetLancement} onChange={(e) => setF({ ...f, budgetLancement: e.target.value })} />
        </label>
      </div>

      <fieldset>
        <legend>{t('startupModel.model.revenues')}</legend>
        {f.revenus.map((r, i) => (
          <div className="business-form-row" key={i}>
            <label>
              {fieldLabel(t('startupModel.model.offer'))}
              <input value={r.label} onChange={(e) => setRow('revenus', i, { label: e.target.value })} maxLength={120} />
            </label>
            <label>
              {fieldLabel(t('startupModel.model.unit'))}
              <input value={r.unit} onChange={(e) => setRow('revenus', i, { unit: e.target.value })} maxLength={60} placeholder={t('startupModel.model.unitPlaceholder')} />
            </label>
            <label>
              {fieldLabel(t('startupModel.model.price'))}
              <input inputMode="decimal" value={r.price} onChange={(e) => setRow('revenus', i, { price: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('startupModel.model.unitCost'))}
              <input inputMode="decimal" value={r.unitCost} onChange={(e) => setRow('revenus', i, { unitCost: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('startupModel.model.volume'))}
              <input inputMode="decimal" value={r.volume} onChange={(e) => setRow('revenus', i, { volume: e.target.value })} />
            </label>
            <button type="button" className="inv-icon" aria-label={t('startupModel.remove')} onClick={() => removeRow('revenus', i)}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button type="button" variant="ghost" onClick={() => setF({ ...f, revenus: [...f.revenus, { ...emptyRevenue }] })}>
          <Plus size={15} aria-hidden="true" /> {t('startupModel.model.addRevenue')}
        </Button>
      </fieldset>

      <fieldset>
        <legend>{t('startupModel.model.costs')}</legend>
        {f.couts.map((c, i) => (
          <div className="business-form-row" key={i}>
            <label>
              {fieldLabel(t('startupModel.model.costLabel'))}
              <input value={c.label} onChange={(e) => setRow('couts', i, { label: e.target.value })} maxLength={120} />
            </label>
            <label>
              {fieldLabel(t('startupModel.model.costAmount'))}
              <input inputMode="decimal" value={c.amount} onChange={(e) => setRow('couts', i, { amount: e.target.value })} />
            </label>
            <button type="button" className="inv-icon" aria-label={t('startupModel.remove')} onClick={() => removeRow('couts', i)}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button type="button" variant="ghost" onClick={() => setF({ ...f, couts: [...f.couts, { ...emptyCost }] })}>
          <Plus size={15} aria-hidden="true" /> {t('startupModel.model.addCost')}
        </Button>
      </fieldset>

      <fieldset>
        <legend>{t('startupModel.model.partners')}</legend>
        {f.partenaires.map((p, i) => (
          <div className="business-form-row" key={i}>
            <label>
              {fieldLabel(t('startupModel.model.partner'))}
              <input value={p.name} onChange={(e) => setRow('partenaires', i, { name: e.target.value })} maxLength={120} />
            </label>
            <label className="business-late-label">
              <input type="checkbox" checked={p.critical} onChange={(e) => setRow('partenaires', i, { critical: e.target.checked })} /> {t('startupModel.model.critical')}
            </label>
            <button type="button" className="inv-icon" aria-label={t('startupModel.remove')} onClick={() => removeRow('partenaires', i)}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button type="button" variant="ghost" onClick={() => setF({ ...f, partenaires: [...f.partenaires, { name: '', critical: false }] })}>
          <Plus size={15} aria-hidden="true" /> {t('startupModel.model.addPartner')}
        </Button>
      </fieldset>

      <div className="business-form-row">
        <label>
          {fieldLabel(t('startupModel.model.channels'))}
          <input value={f.canaux} onChange={(e) => setF({ ...f, canaux: e.target.value })} placeholder={t('startupModel.model.channelsPlaceholder')} />
        </label>
        <label>
          {fieldLabel(t('startupModel.model.persona'))}
          <input value={f.persona} onChange={(e) => setF({ ...f, persona: e.target.value })} maxLength={250} />
        </label>
        <label>
          {fieldLabel(t('startupModel.model.marketSize'))}
          <input value={f.tailleMarche} onChange={(e) => setF({ ...f, tailleMarche: e.target.value })} maxLength={250} />
        </label>
      </div>
      <label>
        {fieldLabel(t('startupModel.model.growthAssumptions'))}
        <input value={f.hypothesesCroissance} onChange={(e) => setF({ ...f, hypothesesCroissance: e.target.value })} maxLength={250} />
      </label>
      {invalid && <p className="form-error" role="alert">{t('startupModel.model.invalidAmount')}</p>}
      <div className="watch-actions">
        <Button type="submit">{t('startupModel.save')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('startupModel.cancel')}
        </Button>
      </div>
    </form>
  );
}

function Figures({ r, currency }) {
  const { t, i18n } = useTranslation();
  const money = (v) => (v === null || v === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, v, currency));
  if (r.bloque) return <p className="business-empty">{t(`startupModel.model.blocked.${r.raison}`)}</p>;
  return (
    <>
      <ul className="startup-stats">
        {[
          ['result', money(r.totaux.resultat)],
          ['breakEvenRevenue', r.seuils.atteignable ? money(r.seuils.seuilCaMensuel) : t('startupModel.model.unreachable')],
          ['margin', pct(r.seuils.tauxMarge) ?? t('fincludia.notComputed')],
          ['breakEvenMonth', r.seuils.moisPointMort ? t('startupModel.model.monthN', { n: r.seuils.moisPointMort }) : t('startupModel.model.notWithinHorizon')],
          ['cashEnd', money(r.totaux.tresorerieFin)],
        ].map(([key, value]) => (
          <li key={key}>
            <span>{t(`startupModel.model.kpis.${key}`)}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
      <table className="pilot-table">
        <thead>
          <tr>
            <th>{t('startupModel.model.offer')}</th>
            <th>{t('startupModel.model.price')}</th>
            <th>{t('startupModel.model.unitMargin')}</th>
            <th>{t('startupModel.model.breakEvenUnits')}</th>
            <th>{t('startupModel.model.share')}</th>
          </tr>
        </thead>
        <tbody>
          {r.offres.map((o) => (
            <tr key={o.libelle}>
              <td>
                {o.libelle} <small>/ {o.unite}</small>
              </td>
              <td>{money(o.prix)}</td>
              <td>{money(o.margeUnitaire)}</td>
              <td>{o.seuilAtteignable ? t('startupModel.model.unitsPerMonth', { n: o.seuilUnites, unit: o.unite }) : t('startupModel.model.unreachable')}</td>
              <td>{pct(o.partVentes) ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.dependances.length > 0 && (
        <p className="watch-ref">{t('startupModel.model.dependencies', { list: r.dependances.map((d) => `${t(`startupModel.model.dependencyTypes.${d.type}`)} : ${d.libelle}`).join(' · ') })}</p>
      )}
      <details>
        <summary>{t('startupModel.model.monthly')}</summary>
        <table className="pilot-table">
          <thead>
            <tr>
              <th>{t('startupModel.model.month')}</th>
              <th>{t('startupModel.model.sales')}</th>
              <th>{t('startupModel.model.variable')}</th>
              <th>{t('startupModel.model.fixed')}</th>
              <th>{t('startupModel.model.result')}</th>
              <th>{t('startupModel.model.cumulative')}</th>
            </tr>
          </thead>
          <tbody>
            {r.mois.map((m) => (
              <tr key={m.mois}>
                <td>{m.mois}</td>
                <td>{money(m.ventes)}</td>
                <td>{money(m.coutsVariables)}</td>
                <td>{money(m.fixes)}</td>
                <td>{money(m.resultat)}</td>
                <td>{money(m.cumul)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function PriceTest({ scenario, currency }) {
  const { t, i18n } = useTranslation();
  const [ligne, setLigne] = useState(0);
  const [prix, setPrix] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);
  const offers = scenario.revenus;
  if (scenario.resultats.bloque || offers.length === 0) return null;
  const money = (v) => (v === null || v === undefined ? '—' : formatMoney(i18n.language, v, currency));
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const amount = toMinorUnits(prix, currency);
        setError(amount === null);
        if (amount === null) return;
        try {
          setResult(await api.post(`/fin/entreprise/modele-economique/${scenario.id}/tester-prix`, { ligne: Number(ligne), prix: amount }));
        } catch {
          setError(true);
        }
      }}
    >
      <h4>
        <Calculator size={15} aria-hidden="true" /> {t('startupModel.model.testPrice')}
      </h4>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('startupModel.model.offer'))}
          <select value={ligne} onChange={(e) => setLigne(e.target.value)}>
            {offers.map((o, i) => (
              <option key={i} value={i}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('startupModel.model.newPrice'))}
          <input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} required />
        </label>
        <Button type="submit" variant="secondary">
          {t('startupModel.model.simulate')}
        </Button>
      </div>
      {error && <p className="form-error" role="alert">{t('startupModel.model.invalidAmount')}</p>}
      {result && !result.apres.bloque && (
        <p className="watch-summary">
          {t('startupModel.model.priceResult', {
            before: money(result.avant.totaux?.resultat),
            after: money(result.apres.totaux.resultat),
            threshold: result.apres.seuils.atteignable ? money(result.apres.seuils.seuilCaMensuel) : t('startupModel.model.unreachable'),
          })}
        </p>
      )}
    </form>
  );
}

export function BusinessModelSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/modele-economique');
  const write = can('validation.write');
  const [editing, setEditing] = useState(null); // 'new' | scenario id
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const currency = data.data.devise ?? business.currency;
  const { scenarios } = data.data;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) {
      setEditing(null);
      data.reload();
    }
  };
  const money = (v) => (v === null || v === undefined ? '—' : formatMoney(i18n.language, v, currency));
  const blank = { nom: '', revenus: [{ ...emptyRevenue }], couts: [{ ...emptyCost }], partenaires: [], canaux: '', hypothesesCroissance: '', croissanceMensuelle: '', horizonMois: '12', budgetLancement: '', persona: '', tailleMarche: '' };

  return (
    <section className="startup-validation" aria-labelledby="model-title">
      <h2 id="model-title">
        <Calculator size={18} aria-hidden="true" /> {t('startupModel.model.title')}
      </h2>
      <p className="business-blocked-intro">{t('startupModel.model.intro')}</p>
      {scenarios.length === 0 && editing !== 'new' && <p className="business-empty">{t('startupModel.model.empty')}</p>}

      {scenarios.length > 1 && (
        <table className="pilot-table">
          <caption>{t('startupModel.model.compare')}</caption>
          <thead>
            <tr>
              <th>{t('startupModel.model.name')}</th>
              <th>{t('startupModel.model.kpis.result')}</th>
              <th>{t('startupModel.model.kpis.breakEvenRevenue')}</th>
              <th>{t('startupModel.model.kpis.breakEvenMonth')}</th>
              <th>{t('startupModel.model.kpis.cashEnd')}</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.id}>
                <td>{s.nom}</td>
                <td>{s.resultats.bloque ? '—' : money(s.resultats.totaux.resultat)}</td>
                <td>{s.resultats.bloque ? '—' : s.resultats.seuils.atteignable ? money(s.resultats.seuils.seuilCaMensuel) : t('startupModel.model.unreachable')}</td>
                <td>{s.resultats.seuils?.moisPointMort ?? '—'}</td>
                <td>{s.resultats.bloque ? '—' : money(s.resultats.totaux.tresorerieFin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {scenarios.map((s) => (
        <article key={s.id} className="watch-card">
          <div className="watch-card-top">
            <span className="watch-theme">{s.nom}</span>
            <span className="watch-state state-upcoming">{t('startupModel.model.horizonLine', { n: s.horizonMois, growth: s.croissanceMensuelle ?? 0 })}</span>
          </div>
          {/* TST-00120: the manager's validation of this forecast; a later change makes it stale. */}
          <p data-forecast-validation={s.validation?.valide ? 'valid' : s.validation?.aRevalider ? 'stale' : 'none'} className="inv-muted">
            {s.validation?.valide ? t('startupModel.validation.valid', { version: s.validation.versionValidee }) : s.validation?.aRevalider ? t('startupModel.validation.stale', { version: s.validation.versionValidee }) : t('startupModel.validation.none')}
            {can('validation.approve') && !s.validation?.valide && (
              <Button type="button" variant="ghost" onClick={() => act(() => api.post(`/fin/entreprise/modele-economique/${s.id}/valider`, {}), 'startupModel.validation.done')}>
                {t('startupModel.validation.action')}
              </Button>
            )}
          </p>
          {editing === s.id ? (
            <ScenarioEditor initial={toForm(s, currency)} currency={currency} onCancel={() => setEditing(null)} onSave={(body) => act(() => api.put(`/fin/entreprise/modele-economique/${s.id}`, { ...body, version: s.version }), 'startupModel.model.saved')} />
          ) : (
            <>
              <Figures r={s.resultats} currency={currency} />
              <PriceTest scenario={s} currency={currency} />
              <div className="watch-actions">
                {write && (
                  <Button type="button" variant="secondary" onClick={() => setEditing(s.id)}>
                    {t('startupModel.model.edit')}
                  </Button>
                )}
                <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/modele-economique/${s.id}/export`, 'modele-economique.csv')}>
                  <Download size={15} aria-hidden="true" /> {t('startupModel.export')}
                </Button>
                {write && (
                  <button type="button" className="inv-icon" aria-label={t('startupModel.remove')} onClick={() => act(() => api.delete(`/fin/entreprise/modele-economique/${s.id}`), 'startupModel.model.deleted')}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
            </>
          )}
        </article>
      ))}

      {write && editing === 'new' && (
        <ScenarioEditor initial={blank} currency={currency} onCancel={() => setEditing(null)} onSave={(body) => act(() => api.post('/fin/entreprise/modele-economique', body, { idempotencyKey: newIdempotencyKey() }), 'startupModel.model.saved')} />
      )}
      {write && editing === null && (
        <Button type="button" onClick={() => setEditing('new')}>
          <Plus size={15} aria-hidden="true" /> {t('startupModel.model.create')}
        </Button>
      )}
    </section>
  );
}

// ---- ECR-0069 ----------------------------------------------------------------------------------

const CATEGORIES = ['fondateur', 'associe', 'investisseur', 'salarie', 'autre'];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function CapTableSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/associes');
  const write = can('captable.write');
  const [authorized, setAuthorized] = useState('');
  const [holder, setHolder] = useState({ nom: '', categorie: 'fondateur' });
  const [issue, setIssue] = useState({ associeId: '', parts: '', date: today(), prixParPart: '', note: '' });
  const [sim, setSim] = useState({ parts: '', associeId: '', nouveauNom: '', prixParPart: '' });
  const [simResult, setSimResult] = useState(null);
  const [error, setError] = useState(null);
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;
  const currency = business.currency;
  const money = (x) => formatMoney(i18n.language, x, currency);
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };
  const intOf = (text) => (/^\d+$/.test(String(text).trim()) ? Number(text) : null);

  return (
    <section className="startup-validation" aria-labelledby="captable-title">
      <h2 id="captable-title">
        <Users size={18} aria-hidden="true" /> {t('startupModel.cap.title')}
      </h2>
      <p className="business-blocked-intro">{t('startupModel.cap.intro')}</p>

      <ul className="startup-stats">
        {[
          ['authorized', v.capital ? v.capital.partsAutorisees.toLocaleString(i18n.language) : null],
          ['issued', v.partsEmises.toLocaleString(i18n.language)],
          ['available', v.partsDisponibles === null ? null : v.partsDisponibles.toLocaleString(i18n.language)],
          ['holders', String(v.associes.length)],
        ].map(([key, value]) => (
          <li key={key}>
            <span>{t(`startupModel.cap.kpis.${key}`)}</span>
            <strong>{value ?? t('fincludia.notComputed')}</strong>
          </li>
        ))}
      </ul>

      {v.associes.length === 0 ? (
        <p className="business-empty">{t('startupModel.cap.empty')}</p>
      ) : (
        <table className="pilot-table">
          <thead>
            <tr>
              <th>{t('startupModel.cap.holder')}</th>
              <th>{t('startupModel.cap.category')}</th>
              <th>{t('startupModel.cap.shares')}</th>
              <th>{t('startupModel.cap.percent')}</th>
            </tr>
          </thead>
          <tbody>
            {v.associes.map((a) => (
              <tr key={a.id}>
                <td>{a.nom}</td>
                <td>{t(`startupModel.cap.categories.${a.categorie}`)}</td>
                <td>{a.parts.toLocaleString(i18n.language)}</td>
                <td>{pct(a.pourcentage) ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {v.parCategorie.length > 0 && <p className="watch-ref">{v.parCategorie.map((c) => `${t(`startupModel.cap.categories.${c.categorie}`)} : ${pct(c.pourcentage)}`).join(' · ')}</p>}
      <p className="watch-ref">{t('startupModel.cap.statutes')}</p>
      <Button type="button" variant="ghost" onClick={() => downloadCsv('/fin/entreprise/associes/export', 'registre-associes.csv')}>
        <Download size={15} aria-hidden="true" /> {t('startupModel.export')}
      </Button>

      {write && (
        <>
          <form
            className="business-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const n = intOf(authorized);
              setError(n ? null : 'shares');
              if (n) await act(() => api.put('/fin/entreprise/associes/capital', { partsAutorisees: n, ...(v.capital ? { version: v.capital.version } : {}) }), 'startupModel.cap.saved');
            }}
          >
            <h3>
              <Landmark size={16} aria-hidden="true" /> {t('startupModel.cap.capitalTitle')}
            </h3>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('startupModel.cap.kpis.authorized'))}
                <input inputMode="numeric" value={authorized} onChange={(e) => setAuthorized(e.target.value)} placeholder={v.capital ? String(v.capital.partsAutorisees) : ''} required />
              </label>
              <Button type="submit" variant="secondary">
                {t('startupModel.save')}
              </Button>
            </div>
          </form>

          <form
            className="business-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act(() => api.post('/fin/entreprise/associes', { nom: holder.nom.trim(), categorie: holder.categorie }, { idempotencyKey: newIdempotencyKey() }), 'startupModel.cap.holderAdded')) setHolder({ nom: '', categorie: holder.categorie });
            }}
          >
            <h3>{t('startupModel.cap.addHolder')}</h3>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('startupModel.cap.holder'))}
                <input value={holder.nom} onChange={(e) => setHolder({ ...holder, nom: e.target.value })} required minLength={2} maxLength={250} />
              </label>
              <label>
                {fieldLabel(t('startupModel.cap.category'))}
                <select value={holder.categorie} onChange={(e) => setHolder({ ...holder, categorie: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`startupModel.cap.categories.${c}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" variant="secondary">
                {t('startupModel.cap.add')}
              </Button>
            </div>
          </form>

          {v.associes.length > 0 && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const parts = intOf(issue.parts);
                const price = issue.prixParPart.trim() === '' ? null : toMinorUnits(issue.prixParPart, currency);
                const bad = !parts || (issue.prixParPart.trim() !== '' && price === null);
                setError(bad ? 'shares' : null);
                if (bad) return;
                const body = { associeId: issue.associeId || v.associes[0].id, parts, date: issue.date, prixParPart: price, note: issue.note.trim() || null };
                if (await act(() => api.post('/fin/entreprise/associes/emissions', body, { idempotencyKey: newIdempotencyKey() }), 'startupModel.cap.issued')) setIssue({ ...issue, parts: '', prixParPart: '', note: '' });
              }}
            >
              <h3>{t('startupModel.cap.issueTitle')}</h3>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('startupModel.cap.holder'))}
                  <select value={issue.associeId} onChange={(e) => setIssue({ ...issue, associeId: e.target.value })}>
                    {v.associes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nom}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {fieldLabel(t('startupModel.cap.shares'))}
                  <input inputMode="numeric" value={issue.parts} onChange={(e) => setIssue({ ...issue, parts: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('startupModel.cap.date'))}
                  <DateInput value={issue.date} onChange={(e) => setIssue({ ...issue, date: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('startupModel.cap.price'))}
                  <input inputMode="decimal" value={issue.prixParPart} onChange={(e) => setIssue({ ...issue, prixParPart: e.target.value })} />
                </label>
              </div>
              <label>
                {fieldLabel(t('startupModel.cap.note'))}
                <input value={issue.note} onChange={(e) => setIssue({ ...issue, note: e.target.value })} maxLength={300} />
              </label>
              <Button type="submit">{t('startupModel.cap.issue')}</Button>
            </form>
          )}
        </>
      )}
      {error && <p className="form-error" role="alert">{t('startupModel.cap.invalidShares')}</p>}

      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const parts = intOf(sim.parts);
          const price = sim.prixParPart.trim() === '' ? null : toMinorUnits(sim.prixParPart, currency);
          if (!parts || (sim.prixParPart.trim() !== '' && price === null)) return setError('shares');
          setError(null);
          try {
            setSimResult(await api.post('/fin/entreprise/associes/simuler', { parts, ...(sim.associeId ? { associeId: sim.associeId } : { nouveauNom: sim.nouveauNom.trim() || null }), prixParPart: price }));
          } catch {
            setError('shares');
          }
        }}
      >
        <h3>{t('startupModel.cap.simulateTitle')}</h3>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('startupModel.cap.shares'))}
            <input inputMode="numeric" value={sim.parts} onChange={(e) => setSim({ ...sim, parts: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('startupModel.cap.to'))}
            <select value={sim.associeId} onChange={(e) => setSim({ ...sim, associeId: e.target.value })}>
              <option value="">{t('startupModel.cap.newHolder')}</option>
              {v.associes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nom}
                </option>
              ))}
            </select>
          </label>
          {!sim.associeId && (
            <label>
              {fieldLabel(t('startupModel.cap.holder'))}
              <input value={sim.nouveauNom} onChange={(e) => setSim({ ...sim, nouveauNom: e.target.value })} maxLength={250} />
            </label>
          )}
          <label>
            {fieldLabel(t('startupModel.cap.price'))}
            <input inputMode="decimal" value={sim.prixParPart} onChange={(e) => setSim({ ...sim, prixParPart: e.target.value })} />
          </label>
          <Button type="submit" variant="secondary">
            {t('startupModel.model.simulate')}
          </Button>
        </div>
      </form>
      {simResult && (
        <>
          <p className="watch-summary">
            {t('startupModel.cap.simulation', { dilution: pct(simResult.dilution), before: simResult.partsEmisesAvant.toLocaleString(i18n.language), after: simResult.partsEmisesApres.toLocaleString(i18n.language) })}
            {simResult.valorisationPostMoney !== null && ` ${t('startupModel.cap.postMoney', { value: money(simResult.valorisationPostMoney), raised: money(simResult.levee) })}`}
            {simResult.depasseAutorisees && ` ${t('startupModel.cap.overAuthorized')}`}
          </p>
          <table className="pilot-table">
            <thead>
              <tr>
                <th>{t('startupModel.cap.holder')}</th>
                <th>{t('startupModel.cap.before')}</th>
                <th>{t('startupModel.cap.after')}</th>
              </tr>
            </thead>
            <tbody>
              {simResult.lignes.map((l) => (
                <tr key={l.id ?? 'new'}>
                  <td>{l.nom ?? t('startupModel.cap.newHolder')}</td>
                  <td>{pct(l.pourcentageAvant) ?? '—'}</td>
                  <td>{pct(l.pourcentageApres)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {v.emissions.length > 0 && (
        <details>
          <summary>{t('startupModel.cap.history', { count: v.emissions.length })}</summary>
          <ul className="business-late">
            {v.emissions.map((e) => (
              <li key={e.id}>
                <span className="business-late-label">
                  {e.associe} — {t('startupModel.cap.sharesN', { n: e.parts.toLocaleString(i18n.language) })}
                  {e.prixParPart ? ` × ${money(e.prixParPart)}` : ''}
                  {e.note ? ` (${e.note})` : ''}
                </span>
                <span className="business-late-due">{formatDate(i18n.language, e.date)}</span>
                {write && (
                  <button
                    type="button"
                    className="inv-icon"
                    aria-label={t('startupModel.cap.cancelIssue')}
                    onClick={() => {
                      const motif = window.prompt(t('startupModel.cap.cancelReason'));
                      if (motif && motif.trim().length >= 3) act(() => api.post(`/fin/entreprise/associes/emissions/${e.id}/annuler`, { motif: motif.trim() }), 'startupModel.cap.cancelled');
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
