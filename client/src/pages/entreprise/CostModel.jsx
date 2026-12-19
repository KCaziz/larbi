import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatNumber, formatRatio } from '../../lib/format.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';

// test.txt D1 (2026-12-16), SCF manual chapter 09: the full-cost calculation of a year — the auxiliary centres
// distributed to the principal ones (100 %, « aucune charge perdue »), each principal centre charged by its unit of
// work, the cost of purchase, production and revient of each product, the analytic result and its reconciliation
// with the books. A management calculation in currency units: it is never posted.

const KINDS = ['auxiliaire', 'principal'];
const ROLES = ['approvisionnement', 'production', 'distribution', 'administration'];
const BASES = ['usage', 'produced', 'sold', 'revenue'];
const EMPTY = { products: [], centres: [], activities: [], reconciliation: { nonIncorporables: 0, supplementaires: 0, autresDifferences: 0 } };

// The manual's case « PMI, deux produits » (9.2), to start from and to check the method on known figures.
const MANUAL_CASE = {
  products: [
    { id: 'A', name: 'Produit A', produced: 1000, sold: 600, price: 400, openingUnits: 0, openingValue: 0, materials: 120000, labour: 60000, otherDirect: 0 },
    { id: 'B', name: 'Produit B', produced: 500, sold: 300, price: 550, openingUnits: 0, openingValue: 0, materials: 80000, labour: 40000, otherDirect: 0 },
  ],
  centres: [
    { id: 'MAINT', name: 'Maintenance', kind: 'auxiliaire', role: 'production', primary: 30000, unit: null, basis: 'usage', usage: {}, keys: { PROD: 20000, DIST: 10000 } },
    { id: 'PROD', name: 'Production', kind: 'principal', role: 'production', primary: 60000, unit: 'heure', basis: 'usage', usage: { A: 1000, B: 600 }, keys: {} },
    { id: 'DIST', name: 'Distribution', kind: 'principal', role: 'distribution', primary: 20000, unit: 'unité vendue', basis: 'sold', usage: {}, keys: {} },
  ],
  // The ABC case of the manual (9.3), on the same two products: settings and orders.
  activities: [
    { id: 'REG', name: 'Réglages', cost: 24000, driver: 'réglage', volume: null, usage: { A: 8, B: 4 } },
    { id: 'CMD', name: 'Commandes', cost: 36000, driver: 'commande', volume: null, usage: { A: 40, B: 80 } },
  ],
  reconciliation: { nonIncorporables: 0, supplementaires: 0, autresDifferences: 0 },
};

let counter = 0;
const nextId = (prefix) => `${prefix}${Date.now().toString(36).slice(-5)}${(counter += 1)}`.slice(0, 12);
const num = (raw) => (raw === '' || Number.isNaN(Number(raw)) ? 0 : Number(raw));

export function CostModelSection({ currency, canWrite, run }) {
  const { t, i18n } = useTranslation();
  const [year, setYear] = useState(new Date().getUTCFullYear());
  const view = useApi(`/fin/entreprise/analytique/couts-complets?annee=${year}`, { keep: true });
  const [draft, setDraft] = useState(null);
  const loaded = view.data;
  const stored = draft ?? loaded?.donnees ?? EMPTY;
  const data = { ...stored, activities: stored.activities ?? [] };
  const money = (v) => (v === null || v === undefined ? '—' : formatAmount(i18n.language, Math.round(v * 100), currency));
  const edit = (fn) => setDraft((previous) => fn(structuredClone({ activities: [], ...(previous ?? loaded?.donnees ?? EMPTY) })));
  const save = async () => {
    const ok = await run(async () => {
      const next = await api.put(`/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: loaded?.version ?? 0, data });
      view.setData(next);
      return next;
    }, 'business.erp.costs.saved');
    if (ok) setDraft(null);
  };
  if (!loaded) return null;
  // The figures shown are those of the last saved version; a draft says so.
  const calc = loaded.calcul;
  const principal = data.centres.filter((c) => c.kind === 'principal');
  return (
    <section aria-labelledby="cost-model-title" id="cost-model">
      <h2 id="cost-model-title">
        <Calculator size={18} aria-hidden="true" /> {t('business.erp.costs.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.erp.costs.intro')}</p>
      <label className="steer-month">
        {fieldLabel(t('business.erp.costs.year'))}
        <input type="number" id="cost-model-year" min={2000} max={2100} value={year} onChange={(e) => e.target.value && (setDraft(null), setYear(Number(e.target.value)))} />
      </label>
      {canWrite && data.products.length === 0 && data.centres.length === 0 && (
        <p>
          <Button type="button" variant="secondary" id="cost-model-example" onClick={() => setDraft(structuredClone(MANUAL_CASE))}>
            {t('business.erp.costs.example')}
          </Button>
        </p>
      )}

      <fieldset className="business-fieldset" disabled={!canWrite}>
        <legend>{t('business.erp.costs.products')}</legend>
        <div className="business-table-wrap">
          <table className="doc-table cost-model-input" id="cost-model-products">
            <thead>
              <tr>
                {['name', 'produced', 'sold', 'price', 'openingUnits', 'openingValue', 'materials', 'labour', 'otherDirect'].map((key) => (
                  <th key={key} scope="col">
                    {t(`business.erp.costs.productFields.${key}`)}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">{t('business.erp.costs.remove')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((p, i) => (
                <tr key={p.id}>
                  <td>
                    <input aria-label={t('business.erp.costs.productFields.name')} value={p.name} maxLength={120} onChange={(e) => edit((d) => ((d.products[i].name = e.target.value), d))} />
                  </td>
                  {['produced', 'sold', 'price', 'openingUnits', 'openingValue', 'materials', 'labour', 'otherDirect'].map((key) => (
                    <td key={key}>
                      <input type="number" min={0} step="any" aria-label={`${p.name} — ${t(`business.erp.costs.productFields.${key}`)}`} value={p[key] ?? 0} onChange={(e) => edit((d) => ((d.products[i][key] = Math.max(0, num(e.target.value))), d))} />
                    </td>
                  ))}
                  <td>
                    <button type="button" className="icon-button" aria-label={t('business.erp.costs.remove')} onClick={() => edit((d) => ({ ...d, products: d.products.filter((x) => x.id !== p.id), centres: d.centres.map((c) => ({ ...c, usage: Object.fromEntries(Object.entries(c.usage ?? {}).filter(([k]) => k !== p.id)) })), activities: d.activities.map((a) => ({ ...a, usage: Object.fromEntries(Object.entries(a.usage ?? {}).filter(([k]) => k !== p.id)) })) }))}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.products.length < 20 && (
          <Button type="button" variant="ghost" onClick={() => edit((d) => ({ ...d, products: [...d.products, { id: nextId('P'), name: t('business.erp.costs.newProduct'), produced: 0, sold: 0, price: 0, openingUnits: 0, openingValue: 0, materials: 0, labour: 0, otherDirect: 0 }] }))}>
            <Plus size={14} aria-hidden="true" /> {t('business.erp.costs.addProduct')}
          </Button>
        )}
      </fieldset>

      <fieldset className="business-fieldset" disabled={!canWrite}>
        <legend>{t('business.erp.costs.centres')}</legend>
        <p className="inv-muted">{t('business.erp.costs.centresHint')}</p>
        {data.centres.map((c, i) => (
          <div key={c.id} className="cost-centre-row" data-centre={c.id}>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('business.erp.costs.centreFields.name'))}
                <input value={c.name} maxLength={120} onChange={(e) => edit((d) => ((d.centres[i].name = e.target.value), d))} />
              </label>
              <label>
                {fieldLabel(t('business.erp.costs.centreFields.kind'))}
                <select value={c.kind} onChange={(e) => edit((d) => ((d.centres[i].kind = e.target.value), d))}>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`business.erp.costs.kinds.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {fieldLabel(t('business.erp.costs.centreFields.role'))}
                <select value={c.role} onChange={(e) => edit((d) => ((d.centres[i].role = e.target.value), d))}>
                  {ROLES.map((k) => (
                    <option key={k} value={k}>
                      {t(`business.erp.costs.roles.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {fieldLabel(t('business.erp.costs.centreFields.primary'))}
                <input type="number" min={0} step="any" value={c.primary} onChange={(e) => edit((d) => ((d.centres[i].primary = Math.max(0, num(e.target.value))), d))} />
              </label>
              {c.kind === 'principal' && (
                <>
                  <label>
                    {fieldLabel(t('business.erp.costs.centreFields.unit'))}
                    <input value={c.unit ?? ''} maxLength={60} onChange={(e) => edit((d) => ((d.centres[i].unit = e.target.value || null), d))} />
                  </label>
                  <label>
                    {fieldLabel(t('business.erp.costs.centreFields.basis'))}
                    <select value={c.basis} onChange={(e) => edit((d) => ((d.centres[i].basis = e.target.value), d))}>
                      {BASES.map((k) => (
                        <option key={k} value={k}>
                          {t(`business.erp.costs.bases.${k}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button type="button" className="icon-button" aria-label={t('business.erp.costs.remove')} onClick={() => edit((d) => ({ ...d, centres: d.centres.filter((x) => x.id !== c.id).map((x) => ({ ...x, keys: Object.fromEntries(Object.entries(x.keys ?? {}).filter(([k]) => k !== c.id)) })) }))}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
            {c.kind === 'principal' && c.basis === 'usage' && data.products.length > 0 && (
              <div className="business-form-row">
                {data.products.map((p) => (
                  <label key={p.id}>
                    {fieldLabel(t('business.erp.costs.usageOf', { product: p.name }))}
                    <input type="number" min={0} step="any" value={c.usage?.[p.id] ?? 0} onChange={(e) => edit((d) => ((d.centres[i].usage = { ...(d.centres[i].usage ?? {}), [p.id]: Math.max(0, num(e.target.value)) }), d))} />
                  </label>
                ))}
              </div>
            )}
            {c.kind === 'auxiliaire' && (
              <div className="business-form-row">
                {principal.length === 0 ? (
                  <p className="inv-muted">{t('business.erp.costs.noPrincipal')}</p>
                ) : (
                  principal.map((to) => (
                    <label key={to.id}>
                      {fieldLabel(t('business.erp.costs.keyTo', { centre: to.name }))}
                      <input type="number" min={0} step="any" value={c.keys?.[to.id] ?? 0} onChange={(e) => edit((d) => ((d.centres[i].keys = { ...(d.centres[i].keys ?? {}), [to.id]: Math.max(0, num(e.target.value)) }), d))} />
                    </label>
                  ))
                )}
              </div>
            )}
          </div>
        ))}
        {data.centres.length < 20 && (
          <Button type="button" variant="ghost" onClick={() => edit((d) => ({ ...d, centres: [...d.centres, { id: nextId('C'), name: t('business.erp.costs.newCentre'), kind: 'principal', role: 'production', primary: 0, unit: null, basis: 'usage', usage: {}, keys: {} }] }))}>
            <Plus size={14} aria-hidden="true" /> {t('business.erp.costs.addCentre')}
          </Button>
        )}
      </fieldset>

      {/* test.txt I.9: the ABC method (SCF manual 9.3) — activities, cost drivers and the use of each product. */}
      <fieldset className="business-fieldset" disabled={!canWrite} id="cost-model-activities">
        <legend>{t('business.erp.costs.abc.title')}</legend>
        <p className="inv-muted">{t('business.erp.costs.abc.hint')}</p>
        {data.activities.map((a, i) => (
          <div key={a.id} className="cost-centre-row" data-activity={a.id}>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('business.erp.costs.abc.fields.name'))}
                <input value={a.name} maxLength={120} onChange={(e) => edit((d) => ((d.activities[i].name = e.target.value), d))} />
              </label>
              <label>
                {fieldLabel(t('business.erp.costs.abc.fields.cost'))}
                <input type="number" min={0} step="any" value={a.cost} onChange={(e) => edit((d) => ((d.activities[i].cost = Math.max(0, num(e.target.value))), d))} />
              </label>
              <label>
                {fieldLabel(t('business.erp.costs.abc.fields.driver'))}
                <input value={a.driver ?? ''} maxLength={60} onChange={(e) => edit((d) => ((d.activities[i].driver = e.target.value || null), d))} />
              </label>
              <label>
                {fieldLabel(t('business.erp.costs.abc.fields.volume'))}
                <input type="number" min={0} step="any" value={a.volume ?? ''} onChange={(e) => edit((d) => ((d.activities[i].volume = e.target.value === '' ? null : Math.max(0, num(e.target.value))), d))} />
              </label>
              <button type="button" className="icon-button" aria-label={t('business.erp.costs.remove')} onClick={() => edit((d) => ({ ...d, activities: d.activities.filter((x) => x.id !== a.id) }))}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
            {data.products.length > 0 && (
              <div className="business-form-row">
                {data.products.map((p) => (
                  <label key={p.id}>
                    {fieldLabel(t('business.erp.costs.abc.usageOf', { product: p.name }))}
                    <input type="number" min={0} step="any" value={a.usage?.[p.id] ?? 0} onChange={(e) => edit((d) => ((d.activities[i].usage = { ...(d.activities[i].usage ?? {}), [p.id]: Math.max(0, num(e.target.value)) }), d))} />
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
        {data.activities.length < 20 && (
          <Button type="button" variant="ghost" onClick={() => edit((d) => ({ ...d, activities: [...d.activities, { id: nextId('A'), name: t('business.erp.costs.abc.newActivity'), cost: 0, driver: null, volume: null, usage: {} }] }))}>
            <Plus size={14} aria-hidden="true" /> {t('business.erp.costs.abc.add')}
          </Button>
        )}
      </fieldset>

      <fieldset className="business-fieldset" disabled={!canWrite}>
        <legend>{t('business.erp.costs.reconciliationInputs')}</legend>
        <div className="business-form-row">
          {['nonIncorporables', 'supplementaires', 'autresDifferences'].map((key) => (
            <label key={key}>
              {fieldLabel(t(`business.erp.costs.rec.${key}`))}
              <input type="number" step="any" min={key === 'autresDifferences' ? undefined : 0} value={data.reconciliation[key]} onChange={(e) => edit((d) => ((d.reconciliation[key] = key === 'autresDifferences' ? num(e.target.value) : Math.max(0, num(e.target.value))), d))} />
            </label>
          ))}
        </div>
      </fieldset>

      {canWrite && (
        <div className="business-form-actions">
          <Button type="button" variant={draft ? 'primary' : 'secondary'} id="cost-model-save" disabled={!draft} onClick={save}>
            {t('business.erp.costs.save')}
          </Button>
          {draft && <span className="business-document-warning">{t('business.erp.costs.unsaved')}</span>}
        </div>
      )}

      {calc.centres.length > 0 && (
        <div className="business-table-wrap">
          <table className="doc-table" id="cost-model-centres">
            <caption>{t('business.erp.costs.distribution')}</caption>
            <thead>
              <tr>
                {['centre', 'primary', 'secondary', 'total', 'units', 'unitCost'].map((key) => (
                  <th key={key} scope="col">
                    {t(`business.erp.costs.cols.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {calc.centres.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    {c.name} <span className="inv-muted">({t(`business.erp.costs.kinds.${c.kind}`)})</span>
                  </th>
                  <td>{money(c.primary)}</td>
                  <td>{money(c.secondary)}</td>
                  <td>{money(c.total)}</td>
                  <td>{c.units === null ? '—' : `${formatNumber(i18n.language, c.units, { digits: 3 })}${c.unit ? ` ${c.unit}` : ''}`}</td>
                  <td>{money(c.unitCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {calc.products.length > 0 && (
        <div className="business-table-wrap">
          <table className="doc-table" id="cost-model-results">
            <caption>{t('business.erp.costs.results')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('business.erp.costs.cols.line')}</th>
                {calc.products.map((p) => (
                  <th key={p.id} scope="col">
                    {p.name}
                  </th>
                ))}
                <th scope="col">{t('business.erp.costs.cols.total')}</th>
              </tr>
            </thead>
            <tbody>
              {['materials', 'labour', 'otherDirect', 'indirectPurchase', 'purchaseCost', 'indirectProduction', 'productionCost', 'unitProductionCost', 'soldProductionCost', 'finalStock', 'distribution', 'revient', 'revenue', 'result', 'marginRate'].map((key) => (
                <tr key={key} data-cost={key} className={key === 'result' ? 'is-total' : undefined}>
                  <th scope="row">{t(`business.erp.costs.rows.${key}`)}</th>
                  {calc.products.map((p) => (
                    <td key={p.id}>{key === 'marginRate' ? (p.marginRate === null ? '—' : formatRatio(i18n.language, p.marginRate, { digits: 2 })) : money(p[key])}</td>
                  ))}
                  <td>{key === 'unitProductionCost' ? '—' : key === 'marginRate' ? (calc.totals.marginRate === null ? '—' : formatRatio(i18n.language, calc.totals.marginRate, { digits: 2 })) : money(calc.totals[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(calc.centres.length > 0 || calc.products.length > 0) && (
        <>
          <Notice variant={calc.controls.noChargeLost && calc.controls.consistent ? 'info' : 'warning'}>
            <span id="cost-model-controls">
              {calc.controls.noChargeLost ? t('business.erp.costs.noChargeLost', { amount: money(calc.controls.centresTotal) }) : t('business.erp.costs.chargeLost', { centres: calc.controls.notCharged.map((id) => calc.centres.find((c) => c.id === id)?.name ?? id).join(', ') })}{' '}
              {t('business.erp.costs.accountsCheck', { revenue: money(calc.totals.revenue), stock: money(calc.controls.stockVariation), charges: money(calc.controls.incorporated), result: money(calc.controls.analyticFromAccounts) })}
            </span>
          </Notice>
          {calc.warnings.some((w) => w.code === 'soldMoreThanAvailable') && <p className="form-error">{t('business.erp.costs.soldMore')}</p>}
          <table className="doc-table" id="cost-model-reconciliation">
            <caption>{t('business.erp.costs.reconciliation')}</caption>
            <tbody>
              <tr>
                <th scope="row">{t('business.erp.costs.rec.analytic')}</th>
                <td>{money(calc.reconciliation.analytic)}</td>
              </tr>
              <tr>
                <th scope="row">{t('business.erp.costs.rec.minusNonIncorporables')}</th>
                <td>{money(-calc.reconciliation.nonIncorporables)}</td>
              </tr>
              <tr>
                <th scope="row">{t('business.erp.costs.rec.plusSupplementaires')}</th>
                <td>{money(calc.reconciliation.supplementaires)}</td>
              </tr>
              <tr>
                <th scope="row">{t('business.erp.costs.rec.autresDifferences')}</th>
                <td>{money(calc.reconciliation.autresDifferences)}</td>
              </tr>
              <tr className="is-total">
                <th scope="row">{t('business.erp.costs.rec.accounting')}</th>
                <td id="cost-model-accounting">{money(calc.reconciliation.accounting)}</td>
              </tr>
              <tr>
                <th scope="row">{t('business.erp.costs.rec.books')}</th>
                <td>{loaded.livres ? money(loaded.livres.resultat) : t('business.erp.costs.rec.noBooks')}</td>
              </tr>
              {loaded.livres && (
                <tr>
                  <th scope="row">{t('business.erp.costs.rec.gap')}</th>
                  <td className={Math.abs(loaded.ecartLivres) >= 0.05 ? 'is-negative' : undefined}>{money(loaded.ecartLivres)}</td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="inv-muted">{t('business.erp.costs.convention')}</p>
        </>
      )}

      {calc.abc?.activities.length > 0 && <AbcResults abc={calc.abc} products={calc.products} money={money} />}
    </section>
  );
}

/** test.txt I.9: the ABC calculation — each activity's cost per driver, each product's share, compared with the centres. */
function AbcResults({ abc, products, money }) {
  const { t, i18n } = useTranslation();
  const centreIndirect = (id) => {
    const p = products.find((x) => x.id === id);
    return p ? p.indirectPurchase + p.indirectProduction + p.distribution : null;
  };
  return (
    <>
      <div className="business-table-wrap">
        <table className="doc-table" id="cost-model-abc">
          <caption>{t('business.erp.costs.abc.results')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('business.erp.costs.abc.cols.activity')}</th>
              <th scope="col">{t('business.erp.costs.abc.cols.cost')}</th>
              <th scope="col">{t('business.erp.costs.abc.cols.volume')}</th>
              <th scope="col">{t('business.erp.costs.abc.cols.unitCost')}</th>
              {abc.products.map((p) => (
                <th key={p.id} scope="col">
                  {p.name}
                </th>
              ))}
              <th scope="col">{t('business.erp.costs.abc.cols.unused')}</th>
            </tr>
          </thead>
          <tbody>
            {abc.activities.map((a) => (
              <tr key={a.id} data-activity={a.id}>
                <th scope="row">{a.name}</th>
                <td>{money(a.cost)}</td>
                <td>{`${formatNumber(i18n.language, a.volume, { digits: 3 })}${a.driver ? ` ${a.driver}` : ''}`}</td>
                <td>{money(a.unitCost)}</td>
                {abc.products.map((p) => (
                  <td key={p.id}>{money(a.byProduct[p.id])}</td>
                ))}
                <td>{money(a.unused)}</td>
              </tr>
            ))}
            <tr className="is-total" data-activity="total">
              <th scope="row">{t('business.erp.costs.abc.total')}</th>
              <td>{money(abc.total)}</td>
              <td>—</td>
              <td>—</td>
              {abc.products.map((p) => (
                <td key={p.id}>{money(p.abc)}</td>
              ))}
              <td>{money(abc.unused)}</td>
            </tr>
            <tr data-activity="direct">
              <th scope="row">{t('business.erp.costs.abc.direct')}</th>
              <td colSpan={3} />
              {abc.products.map((p) => (
                <td key={p.id}>{money(p.direct)}</td>
              ))}
              <td />
            </tr>
            <tr data-activity="full">
              <th scope="row">{t('business.erp.costs.abc.full')}</th>
              <td colSpan={3} />
              {abc.products.map((p) => (
                <td key={p.id}>
                  {money(p.total)}
                  {p.unitCost !== null && <span className="inv-muted"> ({t('business.erp.costs.abc.perUnit', { amount: money(p.unitCost) })})</span>}
                </td>
              ))}
              <td />
            </tr>
            <tr data-activity="centres">
              <th scope="row">{t('business.erp.costs.abc.centres')}</th>
              <td colSpan={3} />
              {abc.products.map((p) => (
                <td key={p.id}>{money(centreIndirect(p.id))}</td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <Notice variant={abc.noChargeLost ? 'info' : 'warning'}>
        <span id="cost-model-abc-control">
          {abc.noChargeLost ? t('business.erp.costs.abc.control', { charged: money(abc.charged), unused: money(abc.unused), total: money(abc.total) }) : t('business.erp.costs.abc.notUsed', { activities: abc.warnings.map((w) => abc.activities.find((a) => a.id === w.activity)?.name ?? w.activity).join(', ') })}
        </span>
      </Notice>
      <p className="inv-muted">{t('business.erp.costs.abc.convention')}</p>
    </>
  );
}
