import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Factory, GitCompare, ListTree, Play, Plus, Trash2, Undo2, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { SteeringPart } from './ProductionSteer.jsx';
import ProductionMeasure from './ProductionMeasures.jsx';

// Lot P (2026-12-06, public_cible 07_PMI): the PMI's production — sites > ateliers > lignes (ECR-0110),
// versioned bills of materials (ECR-0111/0235), manufacturing orders (ECR-0112/0234), consumptions by lot
// (ECR-0113) and quality (ECR-0115/0239). Every figure is the server's; this page lays them out.

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const iso = (date) => new Date(`${date}T08:00:00.000Z`).toISOString();
const num = (value) => Number(String(value).replace(',', '.'));
const fmtQty = (lang, n) => (n === null || n === undefined ? '—' : new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(n));
// The référentiel's optional fields say so on their label (R30: as a tag, no brackets on screen).
const optionalLabel = (t, key, isOptional = true) => fieldLabel(isOptional ? `${t(key)} (${t('business.prod.optional')})` : t(key));
const fmtPct = (lang, n) => (n === null || n === undefined ? null : `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(n)} %`);

export function ProductionSection(props) {
  const { t } = useTranslation();
  // Lot P, 2nd part: « Exécution » (the orders, day by day) or « Pilotage » (the month of the plant).
  const [view, setView] = useState('execution');
  return (
    <>
      <div className="inv-filters prod-views" role="group" aria-label={t('business.prod.views.label')}>
        {['execution', 'pilotage'].map((key) => (
          <button key={key} type="button" className={`inv-filter${view === key ? ' is-on' : ''}`} aria-pressed={view === key} onClick={() => setView(key)}>
            {t(`business.prod.views.${key}`)}
          </button>
        ))}
      </div>
      {view === 'execution' ? <ExecutionPart {...props} /> : <SteeringPart {...props} />}
    </>
  );
}

function ExecutionPart({ currency, canWrite, showValues, run }) {
  const { t, i18n } = useTranslation();
  const production = useApi('/fin/entreprise/production');
  const data = production.data;
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) production.reload();
    return ok;
  };
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  const props = { data, canWrite, showValues, after, money, currency };

  if (production.status === 'loading' && !data) return <LoadingState />;
  if (!data) return null;
  return (
    <>
      <section aria-labelledby="prod-figures">
        <h2 id="prod-figures">
          <Factory size={18} aria-hidden="true" /> {t('business.prod.title')}
        </h2>
        <p className="business-blocked-intro">{t('business.prod.intro')}</p>
        <ul className="prod-kpis">
          <li>
            <span>{t('business.prod.kpi.open')}</span>
            <strong>{data.indicateurs.ordresOuverts}</strong>
          </li>
          <li className={data.indicateurs.enRetard > 0 ? 'is-alert' : ''}>
            <span>{t('business.prod.kpi.late')}</span>
            <strong>{data.indicateurs.enRetard}</strong>
          </li>
          <li className={data.indicateurs.avecManque > 0 ? 'is-alert' : ''}>
            <span>{t('business.prod.kpi.shortage')}</span>
            <strong>{data.indicateurs.avecManque}</strong>
          </li>
          <li>
            <span>{t('business.prod.kpi.scrap')}</span>
            <strong>{fmtPct(i18n.language, data.indicateurs.tauxRebut) ?? t('fincludia.notComputed')}</strong>
          </li>
        </ul>
      </section>
      <OrdersPart {...props} />
      <BomsPart {...props} />
      <SitesPart {...props} />
      <QualityPart {...props} />
    </>
  );
}

// ---- ECR-0110: sites > ateliers > lignes ---------------------------------------------------------

const PARENT_KIND = { site: null, workshop: 'site', line: 'workshop' };

function siteTree(sites) {
  const out = [];
  const walk = (parentId, depth) => {
    for (const site of sites.filter((s) => (s.parentId ?? null) === parentId)) {
      out.push({ ...site, depth });
      walk(site.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

const sitePath = (sites, id) => {
  const byId = new Map(sites.map((s) => [s.id, s]));
  const names = [];
  for (let site = byId.get(id); site; site = byId.get(site.parentId)) names.unshift(site.name);
  return names.join(' › ');
};

function SitesPart({ data, canWrite, after }) {
  const { t } = useTranslation();
  const empty = { kind: 'site', parentId: '', name: '', capacityPerHour: '', calendar: '', manager: '', costCenter: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const [editing, setEditing] = useState(null);
  const tree = siteTree(data.sites);
  const parentKind = PARENT_KIND[form.kind];
  const parents = data.sites.filter((s) => s.kind === parentKind && !s.archive);
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));

  return (
    <section aria-labelledby="prod-sites">
      <h2 id="prod-sites">
        <ListTree size={18} aria-hidden="true" /> {t('business.prod.sites.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.sites.intro')}</p>
      {tree.length === 0 ? (
        <p className="business-empty">{t('business.prod.sites.empty')}</p>
      ) : (
        <ul className="prod-tree">
          {tree.map((site) => (
            <li key={site.id} className={`prod-tree-row depth-${site.depth}${site.archive ? ' is-archived' : ''}`}>
              <div className="prod-tree-head">
                <strong>{site.name}</strong>
                <span className="inv-badge">{t(`business.prod.sites.kinds.${site.kind}`)}</span>
                {site.archive && <span className="inv-badge">{t('business.prod.sites.archived')}</span>}
                <span className="inv-muted">
                  {[
                    site.capaciteHoraire !== null && t('business.prod.sites.capacityOf', { n: site.capaciteHoraire }),
                    site.calendrier && t('business.prod.sites.calendarOf', { calendar: t(`business.prod.calendars.${site.calendrier}`) }),
                    site.responsable && t('business.prod.sites.managerOf', { name: site.responsable }),
                    site.centreCout && t('business.prod.sites.centreOf', { code: site.centreCout }),
                    site.ordresOuverts > 0 && t('business.prod.sites.openOrders', { count: site.ordresOuverts }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {canWrite && (
                  <Button variant="ghost" onClick={() => setEditing(editing === site.id ? null : site.id)} aria-expanded={editing === site.id}>
                    {editing === site.id ? t('business.prod.sites.close') : t('business.prod.sites.edit')}
                  </Button>
                )}
              </div>
              {editing === site.id && <SiteEdit site={site} references={data.references} after={after} onDone={() => setEditing(null)} />}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = {
              kind: form.kind,
              name: form.name.trim(),
              ...(parentKind ? { parentId: form.parentId } : {}),
              ...(form.capacityPerHour !== '' ? { capacityPerHour: Math.round(num(form.capacityPerHour)) } : {}),
              ...(form.calendar ? { calendar: form.calendar } : {}),
              ...(form.manager.trim() ? { manager: form.manager.trim() } : {}),
              ...(form.costCenter.trim() ? { costCenter: form.costCenter.trim() } : {}),
            };
            if (await after(() => api.post('/fin/entreprise/production/sites', body, { idempotencyKey: key }), 'business.prod.sites.created')) {
              setKey(newIdempotencyKey());
              setForm({ ...empty, kind: form.kind, parentId: form.parentId });
            }
          }}
        >
          <h3>{t('business.prod.sites.add')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.sites.kind'))}
              <select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value, parentId: '' }))}>
                {['site', 'workshop', 'line'].map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`business.prod.sites.kinds.${kind}`)}
                  </option>
                ))}
              </select>
            </label>
            {parentKind && (
              <label>
                {fieldLabel(t(`business.prod.sites.parent.${form.kind}`))}
                <select value={form.parentId} onChange={set('parentId')} required>
                  <option value="">{t('business.prod.choose')}</option>
                  {parents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {sitePath(data.sites, s.id)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {fieldLabel(t('business.prod.sites.name'))}
              <input id="prod-site-name" value={form.name} onChange={set('name')} maxLength={250} required />
            </label>
          </div>
          {parentKind && parents.length === 0 && <p className="fin-hint">{t(`business.prod.sites.needParent.${form.kind}`)}</p>}
          <div className="business-form-row">
            {form.kind !== 'site' && (
              <label>
                {optionalLabel(t, 'business.prod.sites.capacity', form.kind !== 'line')}
                <input type="number" min="0" step="1" value={form.capacityPerHour} onChange={set('capacityPerHour')} required={form.kind === 'line'} />
                <span className="fin-hint">{t('business.prod.sites.capacityHint')}</span>
              </label>
            )}
            {form.kind !== 'site' && (
              <label>
                {optionalLabel(t, 'business.prod.sites.calendar', true)}
                <select value={form.calendar} onChange={set('calendar')}>
                  <option value="">{t('business.prod.none')}</option>
                  {data.references.calendriers.map((c) => (
                    <option key={c} value={c}>
                      {t(`business.prod.calendars.${c}`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {optionalLabel(t, 'business.prod.sites.manager', true)}
              <input value={form.manager} onChange={set('manager')} maxLength={160} />
            </label>
            <label>
              {optionalLabel(t, 'business.prod.sites.centre', true)}
              <input value={form.costCenter} onChange={set('costCenter')} maxLength={60} />
            </label>
          </div>
          <p className="fin-hint">{t('business.prod.defaultList')}</p>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('business.prod.sites.create')}
          </Button>
        </form>
      )}
    </section>
  );
}

function SiteEdit({ site, references, after, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ manager: site.responsable ?? '', costCenter: site.centreCout ?? '', capacityPerHour: site.capaciteHoraire ?? '', calendar: site.calendrier ?? '' });
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  const save = (body) => after(() => api.put(`/fin/entreprise/production/sites/${site.id}`, body), 'business.prod.sites.saved');
  return (
    <form
      className="business-form prod-inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          manager: form.manager.trim() || null,
          costCenter: form.costCenter.trim() || null,
          ...(site.kind !== 'site' ? { capacityPerHour: form.capacityPerHour === '' ? null : Math.round(num(form.capacityPerHour)), calendar: form.calendar || null } : {}),
        };
        if (await save(body)) onDone();
      }}
    >
      <div className="business-form-row">
        <label>
          {optionalLabel(t, 'business.prod.sites.manager', true)}
          <input value={form.manager} onChange={set('manager')} maxLength={160} />
        </label>
        <label>
          {optionalLabel(t, 'business.prod.sites.centre', true)}
          <input value={form.costCenter} onChange={set('costCenter')} maxLength={60} />
        </label>
        {site.kind !== 'site' && (
          <>
            <label>
              {optionalLabel(t, 'business.prod.sites.capacity', site.kind !== 'line')}
              <input type="number" min="0" step="1" value={form.capacityPerHour} onChange={set('capacityPerHour')} required={site.kind === 'line'} />
            </label>
            <label>
              {optionalLabel(t, 'business.prod.sites.calendar', true)}
              <select value={form.calendar} onChange={set('calendar')}>
                <option value="">{t('business.prod.none')}</option>
                {references.calendriers.map((c) => (
                  <option key={c} value={c}>
                    {t(`business.prod.calendars.${c}`)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className="prod-actions">
        <Button type="submit" variant="secondary">
          {t('business.prod.sites.save')}
        </Button>
        <Button variant="ghost" onClick={async () => (await save({ archived: !site.archive })) && onDone()}>
          {site.archive ? t('business.prod.sites.restore') : t('business.prod.sites.archive')}
        </Button>
      </div>
    </form>
  );
}

// ---- ECR-0111 / ECR-0235: nomenclatures -----------------------------------------------------------

function BomsPart({ data, canWrite, showValues, after, money, currency }) {
  const { t, i18n } = useTranslation();
  const newLine = () => ({ componentId: '', quantity: '', standardCost: '' });
  const [form, setForm] = useState({ productId: '', version: '', lossRate: '', note: '', lines: [newLine()] });
  const [key, setKey] = useState(newIdempotencyKey());
  const items = data.articles;
  const setLine = (index, field, value) => setForm((f) => ({ ...f, lines: f.lines.map((line, i) => (i === index ? { ...line, [field]: value } : line)) }));
  const byProduct = new Map();
  for (const bom of data.nomenclatures) byProduct.set(bom.productId, [...(byProduct.get(bom.productId) ?? []), bom]);

  return (
    <section aria-labelledby="prod-boms">
      <h2 id="prod-boms">
        <ListTree size={18} aria-hidden="true" /> {t('business.prod.boms.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.boms.intro')}</p>
      {data.nomenclatures.length === 0 ? (
        <p className="business-empty">{t('business.prod.boms.empty')}</p>
      ) : (
        <ul className="business-documents">
          {[...byProduct.entries()].map(([productId, versions]) => (
            <li key={productId} className="business-document">
              <div className="business-document-head">
                <strong>{versions[0].produit}</strong>
                <span className="inv-muted">{t('business.prod.boms.versions', { count: versions.length })}</span>
              </div>
              {[...versions].reverse().map((bom) => (
                <div key={bom.id} className={`prod-bom prod-bom-${bom.statut}`}>
                  <div className="prod-bom-head">
                    <span>
                      {t('business.prod.boms.version', { version: bom.version })} <span className="inv-badge">{t(`business.prod.boms.status.${bom.statut}`)}</span>
                    </span>
                    {bom.tauxPertes !== null && <span className="inv-muted">{t('business.prod.boms.lossOf', { rate: fmtPct(i18n.language, bom.tauxPertes) })}</span>}
                    {showValues && bom.coutStandard && (
                      <span className="business-document-state">
                        {bom.coutStandard.total === null ? t('business.prod.boms.costMissing', { names: bom.coutStandard.manquants.join(', ') }) : t('business.prod.boms.costOf', { total: money(bom.coutStandard.total), unit: bom.unite })}
                      </span>
                    )}
                    {canWrite && bom.statut === 'draft' && (
                      <Button variant="secondary" onClick={() => after(() => api.post(`/fin/entreprise/production/nomenclatures/${bom.id}/valider`, {}, { idempotencyKey: newIdempotencyKey() }), 'business.prod.boms.validated')}>
                        <CheckCircle2 size={14} aria-hidden="true" /> {t('business.prod.boms.validate')}
                      </Button>
                    )}
                  </div>
                  <ul className="inv-line-list">
                    {bom.lignes.map((line) => (
                      <li key={line.componentId}>
                        <span>{line.composant}</span>
                        <span className="inv-muted">{t('business.prod.boms.perUnit', { qty: fmtQty(i18n.language, line.quantite), unit: line.unite, product: bom.unite })}</span>
                        <span>{showValues && line.coutStandard !== null && line.coutStandard !== undefined ? `${money(line.coutStandard)} / ${line.unite}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                  {showValues && bom.coutStandard?.total !== null && bom.coutStandard?.pertes > 0 && (
                    <p className="fin-hint">{t('business.prod.boms.costDetail', { material: money(bom.coutStandard.matiere), losses: money(bom.coutStandard.pertes) })}</p>
                  )}
                  {bom.comparaison && <BomComparison diff={bom.comparaison} showValues={showValues} money={money} />}
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = {
              productId: form.productId,
              version: form.version.trim(),
              ...(form.lossRate !== '' ? { lossRate: num(form.lossRate) } : {}),
              ...(form.note.trim() ? { note: form.note.trim() } : {}),
              lines: form.lines.map((line) => ({
                componentId: line.componentId,
                quantity: num(line.quantity),
                ...(showValues && line.standardCost !== '' ? { standardCost: toMinorUnits(line.standardCost, currency, { allowZero: true }) } : {}),
              })),
            };
            if (await after(() => api.post('/fin/entreprise/production/nomenclatures', body, { idempotencyKey: key }), 'business.prod.boms.created')) {
              setKey(newIdempotencyKey());
              setForm({ productId: '', version: '', lossRate: '', note: '', lines: [newLine()] });
            }
          }}
        >
          <h3>{t('business.prod.boms.add')}</h3>
          {items.length < 2 && <p className="fin-hint">{t('business.prod.boms.needItems')}</p>}
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.boms.product'))}
              <select value={form.productId} onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))} required>
                <option value="">{t('business.prod.choose')}</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.prod.boms.versionLabel'))}
              <input value={form.version} onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))} maxLength={60} placeholder={t('business.prod.boms.versionExample')} required />
            </label>
            <label>
              {optionalLabel(t, 'business.prod.boms.loss', true)}
              <input type="number" min="0" max="100" step="0.01" value={form.lossRate} onChange={(e) => setForm((f) => ({ ...f, lossRate: e.target.value }))} />
            </label>
          </div>
          <fieldset className="prod-lines">
            <legend>{t('business.prod.boms.components')}</legend>
            {form.lines.map((line, index) => (
              <div key={index} className="business-form-row">
                <label>
                  {fieldLabel(t('business.prod.boms.component'))}
                  <select value={line.componentId} onChange={(e) => setLine(index, 'componentId', e.target.value)} required>
                    <option value="">{t('business.prod.choose')}</option>
                    {items
                      .filter((item) => item.id !== form.productId)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.unit})
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {fieldLabel(t('business.prod.boms.qtyPerUnit'))}
                  <input type="number" min="0.001" step="0.001" value={line.quantity} onChange={(e) => setLine(index, 'quantity', e.target.value)} required />
                </label>
                {showValues && <AmountField id={`bom-cost-${index}`} label={t('business.prod.boms.standardCost')} currency={currency} value={line.standardCost} onChange={(v) => setLine(index, 'standardCost', v)} hint={t('business.prod.boms.standardCostHint')} />}
                {form.lines.length > 1 && (
                  <Button variant="ghost" onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((_, i) => i !== index) }))} aria-label={t('business.prod.boms.removeLine')}>
                    <Trash2 size={14} aria-hidden="true" />
                  </Button>
                )}
              </div>
            ))}
            <Button variant="ghost" data-no-reveal onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}>
              <Plus size={14} aria-hidden="true" /> {t('business.prod.boms.addLine')}
            </Button>
          </fieldset>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('business.prod.boms.create')}
          </Button>
        </form>
      )}
    </section>
  );
}

function BomComparison({ diff, showValues, money }) {
  const { t, i18n } = useTranslation();
  const changes = [
    ...diff.ajoutes.map((row) => t('business.prod.boms.added', { name: row.composant, qty: fmtQty(i18n.language, row.quantite) })),
    ...diff.retires.map((row) => t('business.prod.boms.removed', { name: row.composant })),
    ...diff.modifies.map((row) => t('business.prod.boms.changed', { name: row.composant, before: fmtQty(i18n.language, row.quantiteAvant), after: fmtQty(i18n.language, row.quantiteApres) })),
    ...(diff.pertesAvant !== diff.pertesApres ? [t('business.prod.boms.lossChanged', { before: fmtPct(i18n.language, diff.pertesAvant) ?? '—', after: fmtPct(i18n.language, diff.pertesApres) ?? '—' })] : []),
  ];
  return (
    <div className="prod-compare">
      <strong>
        <GitCompare size={14} aria-hidden="true" /> {t('business.prod.boms.compareWith', { version: diff.versionPrecedente })}
      </strong>
      {changes.length === 0 ? <span className="inv-muted">{t('business.prod.boms.noChange')}</span> : <span className="inv-muted">{changes.join(' · ')}</span>}
      {showValues && diff.ecartCout !== null && diff.ecartCout !== undefined && <span>{t('business.prod.boms.costDelta', { delta: `${diff.ecartCout > 0 ? '+' : ''}${money(diff.ecartCout)}` })}</span>}
    </div>
  );
}

// ---- ECR-0112 / ECR-0113 / ECR-0234: ordres de fabrication ------------------------------------------

function OrdersPart({ data, canWrite, showValues, after, money }) {
  const { t, i18n } = useTranslation();
  const empty = { productId: '', workshopId: '', targetQuantity: '', startAt: today(), dueAt: today(), plannedMachineHours: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const [filter, setFilter] = useState('open');
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  const workshops = data.sites.filter((s) => (s.kind === 'workshop' || s.kind === 'line') && !s.archive);
  const activeBom = (productId) => data.nomenclatures.find((bom) => bom.productId === productId && bom.statut === 'active');
  const shown = data.ordres
    .filter((o) => (filter === 'open' ? ['planned', 'running'].includes(o.statut) : filter === 'all' ? true : o.statut === filter))
    .sort((a, b) => new Date(b.debut) - new Date(a.debut));

  return (
    <section aria-labelledby="prod-orders">
      <h2 id="prod-orders">
        <Factory size={18} aria-hidden="true" /> {t('business.prod.orders.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.orders.intro')}</p>

      {canWrite && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = {
              productId: form.productId,
              workshopId: form.workshopId,
              targetQuantity: num(form.targetQuantity),
              startAt: iso(form.startAt),
              dueAt: iso(form.dueAt),
              ...(form.plannedMachineHours !== '' ? { plannedMachineHours: num(form.plannedMachineHours) } : {}),
            };
            if (await after(() => api.post('/fin/entreprise/production/ordres', body, { idempotencyKey: key }), 'business.prod.orders.created')) {
              setKey(newIdempotencyKey());
              setForm(empty);
              setFilter('open');
            }
          }}
        >
          <h3>{t('business.prod.orders.add')}</h3>
          {workshops.length === 0 && <p className="fin-hint">{t('business.prod.orders.needWorkshop')}</p>}
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.orders.product'))}
              <select value={form.productId} onChange={set('productId')} required>
                <option value="">{t('business.prod.choose')}</option>
                {data.articles.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.prod.orders.workshop'))}
              <select value={form.workshopId} onChange={set('workshopId')} required>
                <option value="">{t('business.prod.choose')}</option>
                {workshops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {sitePath(data.sites, s.id)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.prod.orders.target'))}
              <input type="number" min="0.001" step="0.001" value={form.targetQuantity} onChange={set('targetQuantity')} required />
            </label>
          </div>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.orders.start'))}
              <DateInput value={form.startAt} onChange={set('startAt')} required />
            </label>
            <label>
              {fieldLabel(t('business.prod.orders.due'))}
              <DateInput value={form.dueAt} onChange={set('dueAt')} required />
            </label>
            <label>
              {optionalLabel(t, 'business.prod.orders.plannedHours', true)}
              <input type="number" min="0" step="0.1" value={form.plannedMachineHours} onChange={set('plannedMachineHours')} />
            </label>
          </div>
          {form.productId && (activeBom(form.productId) ? <p className="fin-hint">{t('business.prod.orders.withBom', { version: activeBom(form.productId).version })}</p> : <p className="fin-hint">{t('business.prod.orders.noBom')}</p>)}
          <p className="fin-hint">{t('business.prod.orders.shortagePolicy')}</p>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('business.prod.orders.create')}
          </Button>
        </form>
      )}

      <div className="inv-filters" role="group" aria-label={t('business.prod.orders.filter')}>
        {['open', 'done', 'cancelled', 'all'].map((key) => (
          <button key={key} type="button" className={`inv-filter${filter === key ? ' is-on' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {t(`business.prod.orders.filters.${key}`)}
          </button>
        ))}
      </div>

      {data.ordres.length === 0 ? (
        <p className="business-empty">{t('business.prod.orders.empty')}</p>
      ) : shown.length === 0 ? (
        <p className="business-empty">{t('business.prod.orders.noneHere')}</p>
      ) : (
        <ul className="business-documents">
          {shown.map((order) => (
            <OrderCard key={order.id} order={order} data={data} canWrite={canWrite} showValues={showValues} after={after} money={money} lang={i18n.language} />
          ))}
        </ul>
      )}
    </section>
  );
}

function OrderCard({ order, data, canWrite, showValues, after, money, lang }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(null);
  const toggle = (which) => setOpen((current) => (current === which ? null : which));
  const step = (name, okKey) => after(() => api.post(`/fin/entreprise/production/ordres/${order.id}/${name}`, {}, { idempotencyKey: newIdempotencyKey() }), okKey);
  const done = order.statut === 'done';
  const running = order.statut === 'running';

  return (
    <li className={`business-document prod-order prod-order-${order.statut}`}>
      <div className="business-document-head">
        <strong>
          {order.numero} · {order.produit}
        </strong>
        <span className="inv-badge">{t(`business.prod.orders.status.${order.statut}`)}</span>
        {order.enRetard && (
          <span className="inv-badge prod-badge-alert">
            <AlertTriangle size={12} aria-hidden="true" /> {t('business.prod.orders.late')}
          </span>
        )}
        {order.manques > 0 && <span className="inv-badge prod-badge-alert">{t('business.prod.orders.shortages', { count: order.manques })}</span>}
      </div>
      <p className="inv-muted">
        {t('business.prod.orders.summary', {
          qty: fmtQty(lang, order.quantiteCible),
          unit: order.unite,
          workshop: order.atelier,
          start: formatDate(lang, order.debut),
          due: formatDate(lang, order.finPrevue),
        })}
        {' · '}
        {order.nomenclature ? t('business.prod.orders.bomOf', { version: order.nomenclature.version }) : t('business.prod.orders.noBomShort')}
      </p>

      {order.matieres.length > 0 && (
        <div className="pilot-table-wrap">
          <table className="pilot-table">
            <thead>
              <tr>
                <th scope="col">{t('business.prod.orders.cols.component')}</th>
                <th scope="col">{t('business.prod.orders.cols.planned')}</th>
                <th scope="col">{t('business.prod.orders.cols.consumed')}</th>
                {done ? (
                  <>
                    <th scope="col">{t('business.prod.orders.cols.standard')}</th>
                    <th scope="col">{t('business.prod.orders.cols.gap')}</th>
                  </>
                ) : (
                  <>
                    <th scope="col">{t('business.prod.orders.cols.left')}</th>
                    <th scope="col">{t('business.prod.orders.cols.available')}</th>
                    <th scope="col">{t('business.prod.orders.cols.shortage')}</th>
                  </>
                )}
                {showValues && <th scope="col">{t('business.prod.orders.cols.value')}</th>}
                {showValues && done && <th scope="col">{t('business.prod.orders.cols.valueGap')}</th>}
              </tr>
            </thead>
            <tbody>
              {order.matieres.map((row) => (
                <tr key={row.componentId} className={row.manque > 0 ? 'is-over' : ''}>
                  <th scope="row">
                    {row.composant}
                    {row.horsNomenclature && <span className="inv-muted"> · {t('business.prod.orders.outsideBom')}</span>}
                  </th>
                  <td>{row.prevu === null ? '—' : `${fmtQty(lang, row.prevu)} ${row.unite ?? ''}`}</td>
                  <td>{fmtQty(lang, row.consomme)}</td>
                  {done ? (
                    <>
                      <td>{fmtQty(lang, row.standardVolumeReel)}</td>
                      <td>{row.ecart === null ? '—' : `${row.ecart > 0 ? '+' : ''}${fmtQty(lang, row.ecart)}`}</td>
                    </>
                  ) : (
                    <>
                      <td>{fmtQty(lang, row.besoinRestant)}</td>
                      <td>{fmtQty(lang, row.disponible)}</td>
                      <td>{row.manque === undefined ? '—' : fmtQty(lang, row.manque)}</td>
                    </>
                  )}
                  {showValues && <td>{money(row.valeurConsommee)}</td>}
                  {showValues && done && <td>{row.ecartValeur === null ? '—' : `${row.ecartValeur > 0 ? '+' : ''}${money(row.ecartValeur)}`}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {order.qualite.controles > 0 && (
        <p className="inv-muted">
          {t('business.prod.orders.qualityOf', { processed: fmtQty(lang, order.qualite.traites), scrap: fmtQty(lang, order.qualite.rebuts), rework: fmtQty(lang, order.qualite.retouches), rate: fmtPct(lang, order.qualite.tauxRebut) ?? '—' })}
        </p>
      )}

      {done && (
        <div className="prod-closed">
          <p>
            {t('business.prod.orders.closedOf', { good: fmtQty(lang, order.quantiteBonne), scrap: fmtQty(lang, order.quantiteRebut), unit: order.unite, date: formatDate(lang, order.closLe) })}
            {order.heuresMachineReelles !== null && ` · ${t('business.prod.orders.hoursOf', { planned: fmtQty(lang, order.heuresMachinePrevues), actual: fmtQty(lang, order.heuresMachineReelles) })}`}
          </p>
          <p className="inv-muted">{t('business.prod.orders.proofOf', { proof: order.preuve })}</p>
          <ProductionMeasure id="materialYield" label={t('prodMeasures.materialYield')} answer={order.rendementMatiere} />
          {showValues && (
            <p>
              {t('business.prod.orders.materialCost', { total: money(order.coutMatiere), unitCost: money(order.coutMatiereUnitaire), unit: order.unite })}
              <span className="fin-hint"> {t('business.prod.orders.materialOnly')}</span>
            </p>
          )}
          {order.lotProduit && <p className="inv-muted">{t('business.prod.orders.lotIn', { qty: fmtQty(lang, order.lotProduit.quantite), lot: order.lotProduit.lotRef })}</p>}
        </div>
      )}

      {order.consommations.length > 0 && (
        <details className="trade-details">
          <summary>{t('business.prod.orders.moves', { count: order.consommations.length })}</summary>
          <ul className="inv-line-list">
            {order.consommations.map((move) => (
              <li key={move.id}>
                <span>
                  {t(`business.prod.orders.moveKinds.${move.kind}`)} · {move.composant} · {move.lotRef || t('business.pilot.lot')}
                </span>
                <span className="inv-muted">
                  {fmtQty(lang, move.quantite)} {move.unite} · {formatDate(lang, move.movedAt)}
                </span>
                <span>{showValues ? money(move.valeur) : ''}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {canWrite && ['planned', 'running'].includes(order.statut) && (
        <div className="prod-actions">
          {order.statut === 'planned' && (
            <Button variant="secondary" onClick={() => step('lancer', 'business.prod.orders.launched')}>
              <Play size={14} aria-hidden="true" /> {t('business.prod.orders.launch')}
            </Button>
          )}
          {running && (
            <>
              <Button variant="secondary" onClick={() => toggle('consume')} aria-expanded={open === 'consume'}>
                <Plus size={14} aria-hidden="true" /> {t('business.prod.orders.consume')}
              </Button>
              <Button variant="secondary" onClick={() => toggle('quality')} aria-expanded={open === 'quality'}>
                <ClipboardCheck size={14} aria-hidden="true" /> {t('business.prod.orders.check')}
              </Button>
              <Button variant="secondary" onClick={() => toggle('close')} aria-expanded={open === 'close'}>
                <CheckCircle2 size={14} aria-hidden="true" /> {t('business.prod.orders.close')}
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={() => step('annuler', 'business.prod.orders.cancelled')}>
            <X size={14} aria-hidden="true" /> {t('business.prod.orders.cancel')}
          </Button>
        </div>
      )}
      {canWrite && order.statut === 'done' && (
        <div className="prod-actions">
          <Button variant="secondary" onClick={() => toggle('quality')} aria-expanded={open === 'quality'}>
            <ClipboardCheck size={14} aria-hidden="true" /> {t('business.prod.orders.check')}
          </Button>
        </div>
      )}
      {open === 'consume' && <ConsumeForm order={order} data={data} after={after} onDone={() => setOpen(null)} />}
      {open === 'quality' && <QualityForm order={order} causes={data.references.causes} after={after} onDone={() => setOpen(null)} />}
      {open === 'close' && <CloseForm order={order} after={after} onDone={() => setOpen(null)} />}
    </li>
  );
}

function ConsumeForm({ order, after, onDone }) {
  const { t, i18n } = useTranslation();
  const stock = useApi('/fin/entreprise/stock');
  const [form, setForm] = useState({ lotId: '', quantity: '', movedAt: today(), retour: false, note: '' });
  const [key] = useState(newIdempotencyKey());
  const items = (stock.data?.articles ?? []).filter((item) => item.id !== order.productId);
  // A return goes back to a lot this order drew from; a consumption, to a lot that still has some.
  const drawnLots = new Set(order.consommations.filter((m) => m.kind === 'out').map((m) => m.lotId));
  const lots = items.flatMap((item) => item.lots.filter((lot) => (form.retour ? drawnLots.has(lot.id) : lot.remaining > 0)).map((lot) => ({ ...lot, item })));
  return (
    <form
      className="business-form prod-inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = { lotId: form.lotId, quantity: num(form.quantity), movedAt: iso(form.movedAt), ...(form.retour ? { retour: true } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) };
        if (await after(() => api.post(`/fin/entreprise/production/ordres/${order.id}/consommations`, body, { idempotencyKey: key }), form.retour ? 'business.prod.orders.returned' : 'business.prod.orders.consumed')) onDone();
      }}
    >
      <h3>{t('business.prod.orders.consumeTitle', { number: order.numero })}</h3>
      <label className="prod-check">
        <input type="checkbox" checked={form.retour} onChange={(e) => setForm((f) => ({ ...f, retour: e.target.checked, lotId: '' }))} />
        <Undo2 size={14} aria-hidden="true" /> {t('business.prod.orders.isReturn')}
      </label>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.prod.orders.lot'))}
          <select value={form.lotId} onChange={(e) => setForm((f) => ({ ...f, lotId: e.target.value }))} required>
            <option value="">{t('business.prod.choose')}</option>
            {lots.map((lot) => (
              <option key={lot.id} value={lot.id}>
                {`${lot.item.name} · ${lot.lotRef || t('business.pilot.lot')} · ${formatDate(i18n.language, lot.movedAt)} · ${t('business.pilot.left', { n: lot.remaining })}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('business.inv.quantity'))}
          <input type="number" min="0.001" step="0.001" value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('business.pilot.date'))}
          <DateInput value={form.movedAt} onChange={(e) => setForm((f) => ({ ...f, movedAt: e.target.value }))} required />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        {form.retour ? t('business.prod.orders.saveReturn') : t('business.prod.orders.saveConsume')}
      </Button>
    </form>
  );
}

function QualityForm({ order, causes, after, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ processed: '', scrap: '0', rework: '0', cause: '', checkedAt: today(), note: '' });
  const [key] = useState(newIdempotencyKey());
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  const defects = num(form.scrap || 0) + num(form.rework || 0) > 0;
  return (
    <form
      className="business-form prod-inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = { checkedAt: iso(form.checkedAt), processed: num(form.processed), scrap: num(form.scrap || 0), rework: num(form.rework || 0), ...(form.cause ? { cause: form.cause } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) };
        if (await after(() => api.post(`/fin/entreprise/production/ordres/${order.id}/controles`, body, { idempotencyKey: key }), 'business.prod.quality.recorded')) onDone();
      }}
    >
      <h3>{t('business.prod.quality.formTitle', { number: order.numero })}</h3>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.prod.quality.processed'))}
          <input type="number" min="0.001" step="0.001" value={form.processed} onChange={set('processed')} required />
        </label>
        <label>
          {fieldLabel(t('business.prod.quality.scrap'))}
          <input type="number" min="0" step="0.001" value={form.scrap} onChange={set('scrap')} required />
        </label>
        <label>
          {optionalLabel(t, 'business.prod.quality.rework', true)}
          <input type="number" min="0" step="0.001" value={form.rework} onChange={set('rework')} />
        </label>
      </div>
      <div className="business-form-row">
        <label>
          {optionalLabel(t, 'business.prod.quality.cause', !defects)}
          <select value={form.cause} onChange={set('cause')} required={defects}>
            <option value="">{t('business.prod.choose')}</option>
            {causes.map((cause) => (
              <option key={cause} value={cause}>
                {t(`business.prod.causes.${cause}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('business.pilot.date'))}
          <DateInput value={form.checkedAt} onChange={set('checkedAt')} required />
        </label>
        <label>
          {optionalLabel(t, 'business.prod.quality.note', true)}
          <input value={form.note} onChange={set('note')} maxLength={300} />
        </label>
      </div>
      <p className="fin-hint">{t('business.prod.defaultList')}</p>
      <Button type="submit" variant="secondary">
        {t('business.prod.quality.save')}
      </Button>
    </form>
  );
}

function CloseForm({ order, after, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ goodQuantity: '', scrapQuantity: String(order.qualite.rebuts || 0), actualMachineHours: '', proof: '', closedAt: today(), lotRef: '' });
  const [key] = useState(newIdempotencyKey());
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  return (
    <form
      className="business-form prod-inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          goodQuantity: num(form.goodQuantity),
          scrapQuantity: num(form.scrapQuantity || 0),
          proof: form.proof.trim(),
          closedAt: iso(form.closedAt),
          ...(form.actualMachineHours !== '' ? { actualMachineHours: num(form.actualMachineHours) } : {}),
          ...(form.lotRef.trim() ? { lotRef: form.lotRef.trim() } : {}),
        };
        if (await after(() => api.post(`/fin/entreprise/production/ordres/${order.id}/clore`, body, { idempotencyKey: key }), 'business.prod.orders.closed')) onDone();
      }}
    >
      <h3>{t('business.prod.orders.closeTitle', { number: order.numero })}</h3>
      <p className="fin-hint">{t('business.prod.orders.closeIntro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.prod.orders.good'))}
          <input id={`prod-close-good-${order.id}`} type="number" min="0" step="0.001" value={form.goodQuantity} onChange={set('goodQuantity')} required />
        </label>
        <label>
          {fieldLabel(t('business.prod.orders.scrap'))}
          <input type="number" min="0" step="0.001" value={form.scrapQuantity} onChange={set('scrapQuantity')} />
        </label>
        <label>
          {optionalLabel(t, 'business.prod.orders.actualHours', true)}
          <input type="number" min="0" step="0.1" value={form.actualMachineHours} onChange={set('actualMachineHours')} />
        </label>
      </div>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.prod.orders.proof'))}
          <input id={`prod-close-proof-${order.id}`} value={form.proof} onChange={set('proof')} maxLength={300} placeholder={t('business.prod.orders.proofExample')} required />
        </label>
        <label>
          {fieldLabel(t('business.prod.orders.closeDate'))}
          <DateInput value={form.closedAt} onChange={set('closedAt')} required />
        </label>
        <label>
          {optionalLabel(t, 'business.pilot.lotRef', true)}
          <input value={form.lotRef} onChange={set('lotRef')} maxLength={60} placeholder={order.numero} />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        <CheckCircle2 size={16} aria-hidden="true" /> {t('business.prod.orders.saveClose')}
      </Button>
    </form>
  );
}

// ---- ECR-0115 / ECR-0239: qualité --------------------------------------------------------------------

function QualityPart({ data }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { total, parCause, controles } = data.qualite;
  return (
    <section aria-labelledby="prod-quality">
      <h2 id="prod-quality">
        <ClipboardCheck size={18} aria-hidden="true" /> {t('business.prod.quality.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.quality.intro')}</p>
      {total.controles === 0 ? (
        <p className="business-empty">{t('business.prod.quality.empty')}</p>
      ) : (
        <>
          <p>{t('business.prod.quality.totalOf', { count: total.controles, processed: fmtQty(lang, total.traites), scrap: fmtQty(lang, total.rebuts), rework: fmtQty(lang, total.retouches), rate: fmtPct(lang, total.tauxRebut) ?? '—' })}</p>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <caption className="sr-only">{t('business.prod.quality.byCause')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('business.prod.quality.cause')}</th>
                  <th scope="col">{t('business.prod.quality.checks')}</th>
                  <th scope="col">{t('business.prod.quality.scrap')}</th>
                  <th scope="col">{t('business.prod.quality.rework')}</th>
                  <th scope="col">{t('business.prod.quality.rate')}</th>
                </tr>
              </thead>
              <tbody>
                {parCause.map((row) => (
                  <tr key={row.cause}>
                    <th scope="row">{t(`business.prod.causes.${row.cause}`)}</th>
                    <td>{row.controles}</td>
                    <td>{fmtQty(lang, row.rebuts)}</td>
                    <td>{fmtQty(lang, row.retouches)}</td>
                    <td>{fmtPct(lang, row.tauxRebut) ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="trade-details">
            <summary>{t('business.prod.quality.latest', { count: controles.length })}</summary>
            <ul className="inv-line-list">
              {controles.map((c) => (
                <li key={c.id}>
                  <span>
                    {c.numero} · {formatDate(lang, c.date)}
                  </span>
                  <span className="inv-muted">{t('business.prod.quality.lineOf', { processed: fmtQty(lang, c.traites), scrap: fmtQty(lang, c.rebuts), rework: fmtQty(lang, c.retouches) })}</span>
                  <span>{c.cause ? t(`business.prod.causes.${c.cause}`) : ''}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
