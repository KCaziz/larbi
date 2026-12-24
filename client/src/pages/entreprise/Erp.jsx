import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SupplyPlanPart } from './Supply.jsx';
import { AlertTriangle, ArrowLeftRight, ClipboardCheck, PieChart, Plus, ReceiptText, Truck, Warehouse, X } from 'lucide-react';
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
import { PurchasingSection } from './Purchasing.jsx';
import { CostModelSection } from './CostModel.jsx';

// Lot Q, 2nd part (2026-12-06, public_cible): depots, transfers and counts (ECR-0261), customer orders
// (ECR-0262), cost centres (ECR-0263, ECR-0230). Every figure is the server's; this page lays them out.

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const iso = (date) => new Date(`${date}T08:00:00.000Z`).toISOString();
const num = (value) => Number(String(value).replace(',', '.'));
const optionalLabel = (t, key) => fieldLabel(`${t(key)} (${t('business.prod.optional')})`);
const OPEN = ['confirmed', 'partial'];

function useMoney(currency) {
  const { t, i18n } = useTranslation();
  return (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
}
const useQty = () => {
  const { i18n } = useTranslation();
  return (v) => (v === null || v === undefined ? '—' : new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 }).format(v));
};

// The « Achats et commandes » tab: purchases (lot Q, 1st part), customer orders, depots.
export function ErpTab(props) {
  const { t } = useTranslation();
  const [view, setView] = useState('purchases');
  return (
    <>
      <div className="inv-filters prod-views" role="group" aria-label={t('business.erp.views.label')}>
        {['purchases', 'sales', 'depots', 'supply'].map((key) => (
          <button key={key} type="button" id={`erp-view-${key}`} className={`inv-filter${view === key ? ' is-on' : ''}`} aria-pressed={view === key} onClick={() => setView(key)}>
            {t(`business.erp.views.${key}`)}
          </button>
        ))}
      </div>
      {view === 'purchases' && <PurchasingSection {...props} />}
      {view === 'sales' && <SalesOrdersPart {...props} />}
      {view === 'depots' && <DepotsPart {...props} />}
      {/* ECR-0086 / ECR-0121 (2026-12-07): the replenishment plan. */}
      {view === 'supply' && <SupplyPlanPart {...props} />}
    </>
  );
}

// ---- ECR-0262: customer orders ---------------------------------------------------------------------

export function SalesOrdersPart({ currency, can, showValues, run }) {
  const { t } = useTranslation();
  const orders = useApi('/fin/entreprise/commandes-clients');
  const depots = useApi('/fin/entreprise/depots');
  const money = useMoney(currency);
  const [filter, setFilter] = useState('open');
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) {
      orders.reload();
      depots.reload();
    }
    return ok;
  };
  const data = orders.data;
  if (!data) return orders.status === 'loading' ? <LoadingState /> : null;
  const k = data.indicateurs;
  const shown = data.commandes.filter((o) => (filter === 'all' ? true : filter === 'open' ? OPEN.includes(o.statut) : o.statut === filter));
  const props = { after, money, currency, showValues, canWrite: can('salesorder.write'), canDeliver: can('salesorder.deliver'), canInvoice: can('salesorder.write') && can('documents.write'), depots: depots.data?.depots ?? [] };
  return (
    <section aria-labelledby="so-title">
      <h2 id="so-title">
        <Truck size={18} aria-hidden="true" /> {t('business.erp.so.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.erp.so.intro')}</p>
      <ul className="prod-kpis">
        <li>
          <span>{t('business.erp.so.kpi.open')}</span>
          <strong>{k.ouvertes}</strong>
        </li>
        <li>
          <span>{t('business.erp.so.kpi.toDeliver')}</span>
          <strong>{k.aLivrer}</strong>
        </li>
        <li>
          <span>{t('business.erp.so.kpi.toInvoice')}</span>
          <strong>{k.aFacturer}</strong>
        </li>
        <li className={k.enRetard > 0 ? 'is-alert' : ''}>
          <span>{t('business.erp.so.kpi.late')}</span>
          <strong>{k.enRetard}</strong>
        </li>
        {showValues && (
          <>
            <li>
              <span>{t('business.erp.so.kpi.ordered')}</span>
              <strong>{money(k.caCommandes)}</strong>
            </li>
            <li>
              <span>{t('business.erp.so.kpi.margin')}</span>
              <strong>{money(k.margeAttendue)}</strong>
            </li>
          </>
        )}
      </ul>
      {showValues && <p className="fin-hint">{t('business.erp.so.orderedHint')}</p>}
      {props.canWrite && <SalesOrderForm clients={data.clients} articles={depots.data?.articles ?? []} {...props} />}
      <div className="inv-filters" role="group" aria-label={t('business.pur.orders.filter')}>
        {['open', 'draft', 'delivered', 'cancelled', 'all'].map((key) => (
          <button key={key} type="button" className={`inv-filter${filter === key ? ' is-on' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {t(`business.erp.so.filters.${key}`)}
          </button>
        ))}
      </div>
      {data.commandes.length === 0 ? (
        <p className="business-empty">{t('business.erp.so.empty')}</p>
      ) : shown.length === 0 ? (
        <p className="business-empty">{t('business.pur.orders.noneHere')}</p>
      ) : (
        <ul className="business-documents">
          {shown.map((o) => (
            <SalesOrderCard key={o.id} order={o} {...props} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SalesOrderForm({ clients, articles, after, currency }) {
  const { t } = useTranslation();
  const newLine = () => ({ itemId: '', label: '', quantity: '', unitPrice: '', discountRate: '' });
  const empty = { contactId: '', orderedAt: today(), wantedAt: '', carrier: '', project: '', lines: [newLine()] };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const setLine = (i, field, value) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j !== i ? l : { ...l, [field]: value, ...(field === 'itemId' && !l.label ? { label: articles.find((a) => a.id === value)?.nom ?? '' } : {}) })) }));
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.erp.so.add')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = {
            contactId: form.contactId,
            orderedAt: iso(form.orderedAt),
            ...(form.wantedAt ? { wantedAt: iso(form.wantedAt) } : {}),
            ...(form.carrier.trim() ? { carrier: form.carrier.trim() } : {}),
            ...(form.project.trim() ? { project: form.project.trim() } : {}),
            lines: form.lines.map((l) => ({ ...(l.itemId ? { itemId: l.itemId } : {}), label: l.label.trim(), quantity: num(l.quantity), unitPrice: toMinorUnits(l.unitPrice, currency, { allowZero: true }), ...(l.discountRate !== '' ? { discountRate: num(l.discountRate) } : {}) })),
          };
          if (await after(() => api.post('/fin/entreprise/commandes-clients', body, { idempotencyKey: key }), 'business.erp.so.created')) {
            setForm(empty);
            setKey(newIdempotencyKey());
          }
        }}
      >
        {clients.length === 0 && <p className="fin-hint">{t('business.erp.so.needClient')}</p>}
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.erp.so.client'))}
            <select id="so-client" value={form.contactId} onChange={set('contactId')} required>
              <option value="">{t('business.prod.choose')}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.pur.orders.date'))}
            <DateInput value={form.orderedAt} onChange={set('orderedAt')} required />
          </label>
          <label>
            {optionalLabel(t, 'business.erp.so.wanted')}
            <DateInput value={form.wantedAt} onChange={set('wantedAt')} />
          </label>
          <label>
            {optionalLabel(t, 'business.erp.so.carrier')}
            <input type="text" maxLength={120} value={form.carrier} onChange={set('carrier')} />
          </label>
          <label>
            {optionalLabel(t, 'business.pur.orders.project')}
            <input type="text" maxLength={120} value={form.project} onChange={set('project')} />
          </label>
        </div>
        <h3>{t('business.pur.orders.lines')}</h3>
        {form.lines.map((line, i) => (
          <div className="business-form-row" key={i}>
            <label>
              {optionalLabel(t, 'business.pur.orders.article')}
              <select value={line.itemId} onChange={(e) => setLine(i, 'itemId', e.target.value)}>
                <option value="">{t('business.pur.orders.noArticle')}</option>
                {articles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nom}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.pur.orders.label'))}
              <input id={`so-line-label-${i}`} type="text" maxLength={200} value={line.label} onChange={(e) => setLine(i, 'label', e.target.value)} required />
            </label>
            <label>
              {fieldLabel(t('business.pur.orders.quantity'))}
              <input id={`so-line-qty-${i}`} type="number" min="0.001" step="0.001" value={line.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value)} required />
            </label>
            <AmountField id={`so-line-price-${i}`} label={t('business.pur.orders.unitPrice')} currency={currency} value={line.unitPrice} onChange={(v) => setLine(i, 'unitPrice', v)} required />
            <label>
              {optionalLabel(t, 'business.erp.so.discount')}
              <input type="number" min="0" max="100" step="0.5" value={line.discountRate} onChange={(e) => setLine(i, 'discountRate', e.target.value)} />
            </label>
            {form.lines.length > 1 && (
              <Button variant="ghost" onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((_, j) => j !== i) }))} aria-label={t('business.pur.orders.removeLine')}>
                <X size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        <Button variant="ghost" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}>
          <Plus size={14} aria-hidden="true" /> {t('business.pur.orders.addLine')}
        </Button>
        <p className="fin-hint">{t('business.erp.so.draftHint')}</p>
        <Button type="submit" variant="secondary">
          {t('business.pur.orders.create')}
        </Button>
      </form>
    </details>
  );
}

function SalesOrderCard({ order, after, money, currency, showValues, canWrite, canDeliver, canInvoice, depots }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const q = useQty();
  const [open, setOpen] = useState(null);
  const base = `/fin/entreprise/commandes-clients/${order.id}`;
  const toggle = (name) => setOpen(open === name ? null : name);
  const toInvoice = order.lignes.some((l) => l.aFacturer > 0);
  return (
    <li className="business-document pur-order">
      <div className="pur-order-head">
        <strong>{order.numero}</strong>
        <span>{order.client}</span>
        <span className="steer-tag">{t(`business.erp.so.statuses.${order.statut}`)}</span>
        {order.enRetard && (
          <span className="steer-tag is-alert">
            <AlertTriangle size={12} aria-hidden="true" /> {t('business.pur.orders.late')}
          </span>
        )}
      </div>
      <p className="inv-muted">
        {t('business.pur.orders.orderedOn', { date: formatDate(lang, order.commandeLe) })}
        {order.souhaiteLe && ` · ${t('business.erp.so.wantedOn', { date: formatDate(lang, order.souhaiteLe) })}`}
        {order.transporteur && ` · ${order.transporteur}`}
        {order.projet && ` · ${order.projet}`}
      </p>
      <div className="pilot-table-wrap">
        <table className="pilot-table">
          <caption className="sr-only">{t('business.pur.orders.lines')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('business.pur.orders.label')}</th>
              <th scope="col">{t('business.pur.orders.ordered')}</th>
              <th scope="col">{t('business.erp.so.delivered')}</th>
              <th scope="col">{t('business.erp.so.invoiced')}</th>
              {showValues && <th scope="col">{t('business.erp.so.net')}</th>}
              {showValues && <th scope="col">{t('business.erp.so.expectedMargin')}</th>}
            </tr>
          </thead>
          <tbody>
            {order.lignes.map((l) => (
              <tr key={l.id}>
                <th scope="row">
                  {l.label}
                  {l.remise > 0 && <span className="steer-tag">{t('business.erp.so.discountOf', { rate: l.remise })}</span>}
                </th>
                <td>{q(l.quantite)}</td>
                <td>{q(l.livre)}</td>
                <td>{q(l.facture)}</td>
                {showValues && <td>{money(l.montantNet)}</td>}
                {showValues && <td>{l.itemId ? money(l.margeAttendue) : '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showValues && <p>{t('business.erp.so.figures', { ordered: money(order.montantNet), invoiced: money(order.factureHT), margin: money(order.margeAttendue) })}</p>}
      {order.cycleJours !== null && <p className="inv-muted">{t('business.erp.so.cycle', { count: order.cycleJours, n: q(order.cycleJours) })}</p>}
      {order.livraisons.length > 0 && <p className="inv-muted">{order.livraisons.map((d) => `${d.numero} · ${formatDate(lang, d.date)}`).join(' — ')}</p>}
      {order.motifAnnulation && <p className="inv-muted">{t('business.pur.orders.cancelledBecause', { reason: order.motifAnnulation })}</p>}
      <div className="business-form-actions">
        {canWrite && order.statut === 'draft' && (
          <Button variant="secondary" onClick={() => after(() => api.post(`${base}/confirmer`, {}, { idempotencyKey: newIdempotencyKey() }), 'business.erp.so.confirmed')}>
            {t('business.erp.so.confirm')}
          </Button>
        )}
        {canDeliver && OPEN.includes(order.statut) && (
          <Button variant="secondary" onClick={() => toggle('deliver')} aria-expanded={open === 'deliver'}>
            <Truck size={14} aria-hidden="true" /> {t('business.erp.so.deliver')}
          </Button>
        )}
        {canInvoice && toInvoice && (
          <Button variant="ghost" onClick={() => toggle('invoice')} aria-expanded={open === 'invoice'}>
            <ReceiptText size={14} aria-hidden="true" /> {t('business.erp.so.invoice')}
          </Button>
        )}
        {canWrite && ['draft', 'confirmed'].includes(order.statut) && (
          <Button variant="ghost" onClick={() => toggle('cancel')} aria-expanded={open === 'cancel'}>
            <X size={14} aria-hidden="true" /> {t('business.pur.orders.cancel')}
          </Button>
        )}
      </div>
      {open === 'deliver' && <DeliveryForm order={order} depots={depots} after={after} onDone={() => setOpen(null)} />}
      {open === 'invoice' && <SalesInvoiceForm order={order} currency={currency} after={after} onDone={() => setOpen(null)} />}
      {open === 'cancel' && <CancelForm url={`${base}/annuler`} after={after} onDone={() => setOpen(null)} />}
    </li>
  );
}

function CancelForm({ url, after, onDone }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await after(() => api.post(url, { reason: reason.trim() }, { idempotencyKey: newIdempotencyKey() }), 'business.pur.orders.cancelled')) onDone();
      }}
    >
      <label>
        {fieldLabel(t('business.pur.orders.reason'))}
        <input type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} required />
      </label>
      <Button type="submit" variant="secondary">
        {t('business.pur.orders.confirmCancel')}
      </Button>
    </form>
  );
}

function DeliveryForm({ order, depots, after, onDone }) {
  const { t } = useTranslation();
  const waiting = order.lignes.filter((l) => l.aLivrer > 0);
  const [form, setForm] = useState({ deliveredAt: today(), depotId: '', carrier: order.transporteur ?? '', lines: waiting.map((l) => ({ lineId: l.id, quantity: String(l.aLivrer) })) });
  const [key] = useState(newIdempotencyKey());
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { deliveredAt: iso(form.deliveredAt), ...(form.depotId ? { depotId: form.depotId } : {}), ...(form.carrier.trim() ? { carrier: form.carrier.trim() } : {}), lines: form.lines.map((l) => ({ lineId: l.lineId, quantity: num(l.quantity || 0) })) };
        if (await after(() => api.post(`/fin/entreprise/commandes-clients/${order.id}/livraisons`, body, { idempotencyKey: key }), 'business.erp.so.deliveredOk')) onDone();
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.erp.so.deliveryDate'))}
          <DateInput value={form.deliveredAt} onChange={(e) => setForm((f) => ({ ...f, deliveredAt: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('business.erp.depots.from'))}
          <select value={form.depotId} onChange={(e) => setForm((f) => ({ ...f, depotId: e.target.value }))}>
            {depots.map((d) => (
              <option key={d.id ?? 'main'} value={d.id ?? ''}>
                {d.id ? d.nom : t('business.erp.depots.main')}
              </option>
            ))}
          </select>
        </label>
        <label>
          {optionalLabel(t, 'business.erp.so.carrier')}
          <input type="text" maxLength={120} value={form.carrier} onChange={(e) => setForm((f) => ({ ...f, carrier: e.target.value }))} />
        </label>
      </div>
      {form.lines.map((l, i) => (
        <label key={l.lineId}>
          {fieldLabel(t('business.erp.so.deliverLine', { label: waiting[i].label, left: waiting[i].aLivrer }))}
          <input id={`so-deliver-${l.lineId}`} type="number" min="0" step="0.001" value={l.quantity} onChange={(e) => setForm((f) => ({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)) }))} required />
        </label>
      ))}
      <p className="fin-hint">{t('business.erp.so.deliverHint')}</p>
      <Button type="submit" variant="secondary">
        {t('business.erp.so.saveDelivery')}
      </Button>
    </form>
  );
}

function SalesInvoiceForm({ order, currency, after, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ issuedAt: today(), dueAt: '', taxAmount: '' });
  const [key] = useState(newIdempotencyKey());
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { issuedAt: iso(form.issuedAt), ...(form.dueAt ? { dueAt: iso(form.dueAt) } : {}), ...(form.taxAmount !== '' ? { taxAmount: toMinorUnits(form.taxAmount, currency, { allowZero: true }) } : {}) };
        if (await after(() => api.post(`/fin/entreprise/commandes-clients/${order.id}/facture`, body, { idempotencyKey: key }), 'business.erp.so.invoicedOk')) onDone();
      }}
    >
      <p className="fin-hint">{t('business.erp.so.invoiceHint')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.pur.invoice.date'))}
          <DateInput value={form.issuedAt} onChange={(e) => setForm((f) => ({ ...f, issuedAt: e.target.value }))} required />
        </label>
        <label>
          {optionalLabel(t, 'business.pur.invoice.due')}
          <DateInput value={form.dueAt} onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))} />
        </label>
        <AmountField id={`so-tax-${order.id}`} label={t('business.pur.invoice.tax')} currency={currency} value={form.taxAmount} onChange={(v) => setForm((f) => ({ ...f, taxAmount: v }))} />
      </div>
      <Button type="submit" variant="secondary">
        {t('business.erp.so.issueInvoice')}
      </Button>
    </form>
  );
}

// ---- ECR-0261: depots, transfers, counts -----------------------------------------------------------

export function DepotsPart({ currency, can, showValues, run }) {
  const { t } = useTranslation();
  const depots = useApi('/fin/entreprise/depots');
  const money = useMoney(currency);
  const q = useQty();
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) depots.reload();
    return ok;
  };
  const data = depots.data;
  if (!data) return depots.status === 'loading' ? <LoadingState /> : null;
  const canWrite = can('depot.write');
  const placeName = (id) => (id ? (data.depots.find((d) => d.id === id)?.nom ?? '—') : t('business.erp.depots.main'));
  return (
    <section aria-labelledby="dep-title">
      <h2 id="dep-title">
        <Warehouse size={18} aria-hidden="true" /> {t('business.erp.depots.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.erp.depots.intro')}</p>
      <ul className="prod-kpis">
        {data.depots.map((d) => (
          <li key={d.id ?? 'main'}>
            <span>{placeName(d.id)}</span>
            <strong>{showValues ? money(d.valeur) : t('business.erp.depots.itemsOf', { count: d.articles })}</strong>
          </li>
        ))}
        <li className={data.alertes.sousMinimum.length > 0 ? 'is-alert' : ''}>
          <span>{t('business.erp.depots.shortageRate')}</span>
          <strong>{data.alertes.tauxRupture === null ? t('fincludia.notComputed') : `${data.alertes.tauxRupture} %`}</strong>
        </li>
      </ul>
      {data.alertes.sousMinimum.length > 0 && (
        <p className="form-error">
          <AlertTriangle size={14} aria-hidden="true" /> {t('business.erp.depots.belowMin', { items: data.alertes.sousMinimum.map((a) => a.nom).join(', ') })}
        </p>
      )}
      {data.articles.length === 0 ? (
        <p className="business-empty">{t('business.erp.depots.empty')}</p>
      ) : (
        <div className="pilot-table-wrap">
          <table className="pilot-table">
            <caption className="sr-only">{t('business.erp.depots.title')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('business.pur.orders.article')}</th>
                <th scope="col">{t('business.erp.depots.qty')}</th>
                <th scope="col">{t('business.erp.depots.reserved')}</th>
                <th scope="col">{t('business.erp.depots.available')}</th>
                <th scope="col">{t('business.erp.depots.where')}</th>
                <th scope="col">{t('business.erp.depots.min')}</th>
                <th scope="col">{t('business.erp.depots.coverage')}</th>
                {showValues && <th scope="col">{t('business.erp.depots.avgCost')}</th>}
                {showValues && <th scope="col">{t('business.erp.depots.value')}</th>}
              </tr>
            </thead>
            <tbody>
              {data.articles.map((a) => (
                <tr key={a.id} className={a.sousMinimum || a.rupture ? 'is-alert' : ''}>
                  <th scope="row">
                    {a.nom}
                    {a.rupture && <span className="steer-tag is-alert">{t('business.erp.depots.out')}</span>}
                  </th>
                  <td>
                    {q(a.quantite)} {a.unite}
                  </td>
                  <td>{q(a.reserve)}</td>
                  <td>{q(a.disponible)}</td>
                  <td>{a.parDepot.map((p) => `${placeName(p.depotId)} ${q(p.quantite)}`).join(' · ') || '—'}</td>
                  <td>{canWrite ? <MinStockCell item={a} after={after} /> : q(a.stockMinimum)}</td>
                  <td>{a.couvertureMois === null ? '—' : t('business.erp.depots.months', { count: a.couvertureMois, n: q(a.couvertureMois) })}</td>
                  {showValues && <td>{money(a.cump)}</td>}
                  {showValues && <td>{money(a.valeur)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="fin-hint">{t('business.erp.depots.valueHint')}</p>
      {canWrite && (
        <>
          <DepotForm after={after} />
          {data.articles.length > 0 && <TransferForm data={data} after={after} placeName={placeName} />}
          {data.articles.length > 0 && <InventoryForm data={data} after={after} placeName={placeName} />}
          {data.articles.length > 0 && <StockImportForm data={data} after={after} placeName={placeName} currency={currency} />}
        </>
      )}
      <StockControlPanel placeName={placeName} canWrite={canWrite} run={run} />
      {data.inventaires.length > 0 && (
        <details className="trade-details">
          <summary>
            <ClipboardCheck size={14} aria-hidden="true" /> {t('business.erp.depots.counts', { count: data.inventaires.length })}
          </summary>
          <ul className="inv-line-list">
            {data.inventaires.map((inv) => (
              <li key={inv.id}>
                <span>
                  {inv.numero} · {placeName(inv.depotId)}
                </span>
                <span className="inv-muted">
                  {inv.lignes
                    .filter((l) => l.ecart !== 0)
                    .map((l) => `${data.articles.find((a) => a.id === l.itemId)?.nom ?? '—'} ${l.ecart > 0 ? '+' : ''}${q(l.ecart)}`)
                    .join(' · ') || t('business.erp.depots.noGap')}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// TST-00149 (24/12): import an opening stock into a depot, control the outputs, verified snapshots.
// Default rules, to be confirmed.
function parseStockLines(text, currency) {
  const rows = [];
  const errors = [];
  String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line, index) => {
      const [name, qty, cost, lotRef] = line.split(';').map((c) => (c ?? '').trim());
      const quantity = num(qty);
      const totalCost = cost ? toMinorUnits(cost, currency, { allowZero: true }) : null;
      if (!name || !(quantity > 0) || (cost && totalCost === null)) errors.push(index + 1);
      else rows.push({ name, quantity, ...(totalCost !== null ? { totalCost } : {}), ...(lotRef ? { lotRef } : {}) });
    });
  return { rows, errors };
}

function StockImportForm({ data, after, placeName, currency }) {
  const { t } = useTranslation();
  const [depotId, setDepotId] = useState('');
  const [movedAt, setMovedAt] = useState('');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState(null);
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.erp.depots.import.title')}
      </summary>
      <p className="fin-hint">{t('business.erp.depots.import.hint')}</p>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const { rows, errors } = parseStockLines(text, currency);
          if (errors.length > 0 || rows.length === 0) {
            setProblem(t('business.erp.depots.import.badLines', { lines: errors.join(', ') || '—' }));
            return;
          }
          setProblem(null);
          const body = { depotId: depotId || null, movedAt: new Date(`${movedAt}T08:00:00.000Z`).toISOString(), lines: rows };
          if (await after(() => api.post('/fin/entreprise/depots/import', body, { idempotencyKey: newIdempotencyKey() }), 'business.erp.depots.import.done')) setText('');
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.erp.depots.depot'))}
            <select value={depotId} onChange={(e) => setDepotId(e.target.value)}>
              {data.depots.map((d) => (
                <option key={d.id ?? 'main'} value={d.id ?? ''}>
                  {placeName(d.id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.erp.depots.import.date'))}
            <DateInput required value={movedAt} onChange={(e) => setMovedAt(e.target.value)} />
          </label>
        </div>
        <label>
          {fieldLabel(t('business.erp.depots.import.lines'))}
          <textarea required rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('business.erp.depots.import.placeholder')} />
        </label>
        {problem && <p className="form-error">{problem}</p>}
        <Button type="submit">{t('business.erp.depots.import.submit')}</Button>
      </form>
    </details>
  );
}

function StockControlPanel({ placeName, canWrite, run }) {
  const { t, i18n } = useTranslation();
  const controls = useApi('/fin/entreprise/depots/controle');
  const snaps = useApi('/fin/entreprise/depots/instantanes');
  const c = controls.data;
  const issues = c ? [...c.sortiesNonJustifiees.map((m) => ({ ...m, why: 'unjustified' })), ...c.sortiesAvantEntree.map((m) => ({ ...m, why: 'beforeLot' }))] : [];
  return (
    <details className="trade-details" data-stock-control>
      <summary>
        <ClipboardCheck size={14} aria-hidden="true" /> {t('business.erp.depots.control.title')}
      </summary>
      {!c ? (
        controls.status === 'loading' ? <LoadingState /> : null
      ) : (
        <>
          <p className={c.conforme ? 'fin-hint' : 'form-error'}>
            {c.conforme ? t('business.erp.depots.control.ok', { count: c.sortiesControlees, days: c.periodeJours }) : t('business.erp.depots.control.issues', { count: issues.length + c.lotsEnDecouvert.length, days: c.periodeJours })}
          </p>
          {issues.length > 0 && (
            <ul className="inv-line-list">
              {issues.map((m) => (
                <li key={`${m.why}-${m.id}`}>
                  <span>
                    {m.article} · {m.quantity} · {formatDate(i18n.language, m.movedAt)}
                  </span>
                  <span className="inv-muted">{t(`business.erp.depots.control.${m.why}`)}</span>
                </li>
              ))}
            </ul>
          )}
          {c.lotsEnDecouvert.length > 0 && (
            <ul className="inv-line-list">
              {c.lotsEnDecouvert.map((l) => (
                <li key={l.lotId}>
                  <span>
                    {l.article} · {placeName(l.depotId)}
                  </span>
                  <span className="form-error">{t('business.erp.depots.control.overdrawn', { left: l.reste })}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {canWrite && (
        <Button
          type="button"
          variant="ghost"
          onClick={async () => {
            if (await run(() => api.post('/fin/entreprise/depots/instantanes', {}, { idempotencyKey: newIdempotencyKey() }), 'business.erp.depots.control.snapshotTaken')) {
              snaps.reload();
              controls.reload();
            }
          }}
        >
          {t('business.erp.depots.control.snapshot')}
        </Button>
      )}
      {snaps.data?.instantanes?.length > 0 && (
        <ul className="inv-line-list">
          {snaps.data.instantanes.map((sn) => (
            <li key={sn.id}>
              <span>{t('business.erp.depots.control.snapshotLine', { date: formatDate(i18n.language, sn.takenAt), count: sn.figures.depots.length })}</span>
              <span className={sn.verified ? 'inv-muted' : 'form-error'}>
                {sn.verified ? t('business.erp.depots.control.verified') : t('business.erp.depots.control.altered')} <code>{sn.fingerprint.slice(0, 12)}</code>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="fin-hint">{t('business.erp.depots.control.defaultRule')}</p>
    </details>
  );
}

function MinStockCell({ item, after }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(item.stockMinimum ?? '');
  const changed = String(value) !== String(item.stockMinimum ?? '');
  return (
    <form
      className="steer-inline"
      onSubmit={(e) => {
        e.preventDefault();
        after(() => api.put(`/fin/entreprise/depots/articles/${item.id}/minimum`, { minStock: value === '' ? null : num(value) }), 'business.erp.depots.minSaved');
      }}
    >
      <input type="number" min="0" step="0.001" value={value} onChange={(e) => setValue(e.target.value)} aria-label={t('business.erp.depots.minOf', { item: item.nom })} className="erp-min-input" />
      {changed && (
        <Button type="submit" variant="ghost">
          {t('business.prod.steer.save')}
        </Button>
      )}
    </form>
  );
}

function DepotForm({ after }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.erp.depots.add')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await after(() => api.post('/fin/entreprise/depots', { name: name.trim(), ...(code.trim() ? { code: code.trim() } : {}) }, { idempotencyKey: newIdempotencyKey() }), 'business.erp.depots.created')) {
            setName('');
            setCode('');
          }
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.erp.depots.name'))}
            <input id="dep-name" type="text" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            {optionalLabel(t, 'business.erp.depots.code')}
            <input type="text" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        </div>
        <Button type="submit" variant="secondary">
          {t('business.erp.depots.create')}
        </Button>
      </form>
    </details>
  );
}

function TransferForm({ data, after, placeName }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ itemId: '', from: '', to: '', quantity: '', movedAt: today() });
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const item = data.articles.find((a) => a.id === form.itemId);
  const here = item?.parDepot.find((p) => (p.depotId ?? '') === form.from)?.quantite ?? 0;
  return (
    <details className="trade-details">
      <summary>
        <ArrowLeftRight size={14} aria-hidden="true" /> {t('business.erp.depots.transfer')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = { itemId: form.itemId, fromDepotId: form.from || null, toDepotId: form.to || null, quantity: num(form.quantity), movedAt: iso(form.movedAt) };
          if (await after(() => api.post('/fin/entreprise/depots/transferts', body, { idempotencyKey: newIdempotencyKey() }), 'business.erp.depots.transferred')) setForm((f) => ({ ...f, quantity: '' }));
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.pur.orders.article'))}
            <select value={form.itemId} onChange={set('itemId')} required>
              <option value="">{t('business.prod.choose')}</option>
              {data.articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.erp.depots.from'))}
            <select value={form.from} onChange={set('from')}>
              {data.depots.map((d) => (
                <option key={d.id ?? 'main'} value={d.id ?? ''}>
                  {placeName(d.id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.erp.depots.to'))}
            <select value={form.to} onChange={set('to')}>
              {data.depots.map((d) => (
                <option key={d.id ?? 'main'} value={d.id ?? ''}>
                  {placeName(d.id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.pur.orders.quantity'))}
            <input type="number" min="0.001" step="0.001" value={form.quantity} onChange={set('quantity')} required />
          </label>
          <label>
            {fieldLabel(t('business.prod.steer.maintenance.date'))}
            <DateInput value={form.movedAt} onChange={set('movedAt')} required />
          </label>
        </div>
        {item && <p className="fin-hint">{t('business.erp.depots.inThere', { qty: here })}</p>}
        <Button type="submit" variant="secondary">
          {t('business.erp.depots.doTransfer')}
        </Button>
      </form>
    </details>
  );
}

function InventoryForm({ data, after, placeName }) {
  const { t } = useTranslation();
  const [depot, setDepot] = useState('');
  const [countedAt, setCountedAt] = useState(today());
  const [counts, setCounts] = useState({});
  const theoretical = (a) => a.parDepot.find((p) => (p.depotId ?? '') === depot)?.quantite ?? 0;
  return (
    <details className="trade-details">
      <summary>
        <ClipboardCheck size={14} aria-hidden="true" /> {t('business.erp.depots.count')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const lines = Object.entries(counts)
            .filter(([, v]) => v !== '')
            .map(([itemId, v]) => ({ itemId, counted: num(v) }));
          if (await after(() => api.post('/fin/entreprise/depots/inventaires', { depotId: depot || null, countedAt: iso(countedAt), lines }, { idempotencyKey: newIdempotencyKey() }), 'business.erp.depots.counted')) setCounts({});
        }}
      >
        <p className="fin-hint">{t('business.erp.depots.countHint')}</p>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.erp.depots.depot'))}
            <select value={depot} onChange={(e) => setDepot(e.target.value)}>
              {data.depots.map((d) => (
                <option key={d.id ?? 'main'} value={d.id ?? ''}>
                  {placeName(d.id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.erp.depots.countDate'))}
            <DateInput value={countedAt} onChange={(e) => setCountedAt(e.target.value)} required />
          </label>
        </div>
        {data.articles.map((a) => (
          <label key={a.id}>
            {fieldLabel(`${t('business.erp.depots.expected', { item: a.nom, qty: theoretical(a) })} (${t('business.prod.optional')})`)}
            <input type="number" min="0" step="0.001" value={counts[a.id] ?? ''} onChange={(e) => setCounts((c) => ({ ...c, [a.id]: e.target.value }))} />
          </label>
        ))}
        <Button type="submit" variant="secondary">
          {t('business.erp.depots.saveCount')}
        </Button>
      </form>
    </details>
  );
}

// ---- ECR-0263 / ECR-0230: cost centres --------------------------------------------------------------

export function AnalyticsSection({ currency, can, run }) {
  const { t, i18n } = useTranslation();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const view = useApi(`/fin/entreprise/analytique?mois=${month}`, { keep: true });
  const money = useMoney(currency);
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) view.reload();
    return ok;
  };
  const data = view.data;
  if (!data) return view.status === 'loading' ? <LoadingState /> : null;
  const canWrite = can('analytics.write');
  const p = (v) => (v === null || v === undefined ? '—' : `${v} %`);
  return (
    <>
      <section aria-labelledby="ana-title">
        <h2 id="ana-title">
          <PieChart size={18} aria-hidden="true" /> {t('business.erp.ana.title')}
        </h2>
        <p className="business-blocked-intro">{t('business.erp.ana.intro')}</p>
        <label className="steer-month">
          {fieldLabel(t('business.prod.steer.month'))}
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
        <ul className="prod-kpis">
          <li>
            <span>{t('business.erp.ana.sales')}</span>
            <strong>{money(data.resultatGestion.ventes)}</strong>
          </li>
          <li>
            <span>{t('business.erp.ana.charges')}</span>
            <strong>{money(data.resultatGestion.charges)}</strong>
          </li>
          <li className={data.resultatGestion.resultat < 0 ? 'is-alert' : ''}>
            <span>{t('business.erp.ana.result')}</span>
            <strong>{money(data.resultatGestion.resultat)}</strong>
          </li>
          <li>
            <span>{t('business.erp.ana.common')}</span>
            <strong>{money(data.chargesCommunes)}</strong>
          </li>
        </ul>
        <p className="fin-hint">{t('business.erp.ana.resultHint')}</p>
        {!data.cles.valide && data.centres.length > 0 && <p className="form-error">{t('business.erp.ana.noKey')}</p>}
        {data.centres.length === 0 ? (
          <p className="business-empty">{t('business.erp.ana.empty')}</p>
        ) : (
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <caption className="sr-only">{t('business.erp.ana.compare')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('business.erp.ana.center')}</th>
                  <th scope="col">{t('business.erp.ana.sales')}</th>
                  <th scope="col">{t('business.erp.ana.direct')}</th>
                  <th scope="col">{t('business.erp.ana.key')}</th>
                  <th scope="col">{t('business.erp.ana.allocated')}</th>
                  <th scope="col">{t('business.erp.ana.full')}</th>
                  <th scope="col">{t('business.erp.ana.grossMargin')}</th>
                  <th scope="col">{t('business.erp.ana.netMargin')}</th>
                  <th scope="col">{t('business.erp.ana.budgetGap')}</th>
                </tr>
              </thead>
              <tbody>
                {data.centres.map((c) => (
                  <tr key={c.id} className={c.margeNette !== null && c.margeNette < 0 ? 'is-alert' : ''}>
                    <th scope="row">
                      {c.nom} <span className="steer-tag">{t(`business.erp.ana.kinds.${c.nature}`)}</span>
                    </th>
                    <td>{money(c.ventes)}</td>
                    <td>{money(c.coutsDirects)}</td>
                    <td>{p(c.cle)}</td>
                    <td>{money(c.coutsAlloues)}</td>
                    <td>{money(c.coutComplet)}</td>
                    <td>
                      {money(c.margeBrute)} {c.tauxMargeBrute !== null && <span className="inv-muted">· {p(c.tauxMargeBrute)}</span>}
                    </td>
                    <td>{money(c.margeNette)}</td>
                    <td className={c.ecartBudget > 0 ? 'steer-unfavourable' : ''}>{c.budget === null ? '—' : money(c.ecartBudget)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canWrite && <CenterForm data={data} currency={currency} after={after} />}
        {canWrite && data.centres.length > 0 && <KeysForm data={data} month={month} after={after} />}
      </section>
      <section aria-labelledby="ana-docs">
        <h2 id="ana-docs">{t('business.erp.ana.assignTitle')}</h2>
        <p className="business-blocked-intro">{t('business.erp.ana.assignIntro')}</p>
        {data.documents.length === 0 ? (
          <p className="business-empty">{t('business.erp.ana.noDocs')}</p>
        ) : (
          <ul className="inv-line-list">
            {data.documents.map((d) => (
              <li key={d.id}>
                <span>
                  {t(`business.erp.ana.dir.${d.sens}`)} · {d.numero ?? '—'} · {d.libelle}
                </span>
                <span className="inv-muted">
                  {formatDate(i18n.language, d.date)} · {money(d.montantHT)}
                </span>
                {canWrite ? (
                  <select
                    aria-label={t('business.erp.ana.assignOf', { doc: d.numero ?? d.libelle })}
                    value={d.centreId ?? ''}
                    onChange={(e) => after(() => api.put('/fin/entreprise/analytique/affectations', { documentId: d.id, costCenterId: e.target.value || null }), 'business.erp.ana.assigned')}
                  >
                    <option value="">{d.sens === 'purchase' ? t('business.erp.ana.commonCost') : t('business.erp.ana.notAssigned')}</option>
                    {data.centres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>{data.centres.find((c) => c.id === d.centreId)?.nom ?? t('business.erp.ana.notAssigned')}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <CostModelSection currency={currency} canWrite={canWrite} run={run} />
    </>
  );
}

function CenterForm({ data, currency, after }) {
  const { t } = useTranslation();
  const empty = { name: '', kind: 'centre', budget: '' };
  const [form, setForm] = useState(empty);
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.erp.ana.add')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = { name: form.name.trim(), kind: form.kind, ...(form.budget !== '' ? { monthlyBudget: toMinorUnits(form.budget, currency, { allowZero: true }) } : {}) };
          if (await after(() => api.post('/fin/entreprise/analytique/centres', body, { idempotencyKey: newIdempotencyKey() }), 'business.erp.ana.created')) setForm(empty);
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.erp.ana.name'))}
            <input id="ana-name" type="text" maxLength={120} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
          </label>
          <label>
            {fieldLabel(t('business.erp.ana.kind'))}
            <select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
              {data.references.natures.map((k) => (
                <option key={k} value={k}>
                  {t(`business.erp.ana.kinds.${k}`)}
                </option>
              ))}
            </select>
          </label>
          <AmountField id="ana-budget" label={t('business.erp.ana.budget')} currency={currency} value={form.budget} onChange={(v) => setForm((f) => ({ ...f, budget: v }))} />
        </div>
        <Button type="submit" variant="secondary">
          {t('business.erp.ana.create')}
        </Button>
      </form>
    </details>
  );
}

function KeysForm({ data, month, after }) {
  const { t } = useTranslation();
  const [shares, setShares] = useState(Object.fromEntries(data.centres.map((c) => [c.id, c.cle ?? ''])));
  const [basis, setBasis] = useState(data.centres.find((c) => c.baseCle)?.baseCle ?? '');
  const total = Object.values(shares).reduce((s, v) => s + (v === '' ? 0 : num(v)), 0);
  return (
    <details className="trade-details">
      <summary>{t('business.erp.ana.keys', { month })}</summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = { month, ...(basis.trim() ? { basis: basis.trim() } : {}), shares: Object.entries(shares).map(([costCenterId, v]) => ({ costCenterId, share: v === '' ? 0 : num(v) })) };
          await after(() => api.put('/fin/entreprise/analytique/cles', body), 'business.erp.ana.keysSaved');
        }}
      >
        <p className="fin-hint">{t('business.erp.ana.keysHint')}</p>
        <div className="business-form-row">
          {data.centres.map((c) => (
            <label key={c.id}>
              {fieldLabel(t('business.erp.ana.shareOf', { center: c.nom }))}
              <input id={`ana-key-${c.id}`} type="number" min="0" max="100" step="0.01" value={shares[c.id]} onChange={(e) => setShares((s) => ({ ...s, [c.id]: e.target.value }))} />
            </label>
          ))}
        </div>
        <label>
          {optionalLabel(t, 'business.erp.ana.basis')}
          <input type="text" maxLength={120} value={basis} onChange={(e) => setBasis(e.target.value)} />
        </label>
        <p className={Math.abs(total - 100) < 0.01 ? 'fin-hint' : 'form-error'}>{t('business.erp.ana.total', { total: Math.round(total * 100) / 100 })}</p>
        <Button type="submit" variant="secondary">
          {t('business.erp.ana.validateKeys')}
        </Button>
      </form>
    </details>
  );
}
