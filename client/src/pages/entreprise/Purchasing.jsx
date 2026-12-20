import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, ClipboardList, PackageCheck, Plus, ReceiptText, ShieldAlert, ShoppingCart, Trash2, Truck, X } from 'lucide-react';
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
import { EXPENSE_CATEGORIES } from './Pilot.jsx';
import { useOrgProjects } from './useOrgProjects.js';

// Lot Q (2026-12-06, public_cible 05/06/07): the purchasing chain — suppliers and their evaluation
// (ECR-0258), purchase orders (ECR-0259), receptions, refusals and returns (ECR-0260). Every figure is the
// server's; this page lays them out.

const PATH = '/fin/entreprise/achats';
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const iso = (date) => new Date(`${date}T08:00:00.000Z`).toISOString();
const num = (value) => Number(String(value).replace(',', '.'));
const optionalLabel = (t, key) => fieldLabel(`${t(key)} (${t('business.prod.optional')})`);
const OPEN = ['approved', 'partial'];

export function PurchasingSection({ currency, can, showValues, run }) {
  const { t, i18n } = useTranslation();
  const purchasing = useApi(PATH);
  const data = purchasing.data;
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) purchasing.reload();
    return ok;
  };
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  if (purchasing.status === 'loading' && !data) return <LoadingState />;
  if (!data) return null;
  const rights = { canOrder: can('purchase.write'), canApprove: can('purchase.approve'), canReceive: can('purchase.receive'), canInvoice: can('purchase.write') && can('documents.write') };
  const props = { data, showValues, after, money, currency, ...rights };
  const k = data.indicateurs;
  return (
    <>
      <section aria-labelledby="pur-figures">
        <h2 id="pur-figures">
          <ShoppingCart size={18} aria-hidden="true" /> {t('business.pur.title')}
        </h2>
        <p className="business-blocked-intro">{t('business.pur.intro')}</p>
        <ul className="prod-kpis">
          <li>
            <span>{t('business.pur.kpi.drafts')}</span>
            <strong>{k.brouillons}</strong>
          </li>
          <li>
            <span>{t('business.pur.kpi.open')}</span>
            <strong>{k.ouvertes}</strong>
          </li>
          <li className={k.enRetard > 0 ? 'is-alert' : ''}>
            <span>{t('business.pur.kpi.late')}</span>
            <strong>{k.enRetard}</strong>
          </li>
          <li className={k.ecartsReception > 0 ? 'is-alert' : ''}>
            <span>{t('business.pur.kpi.gaps')}</span>
            <strong>{k.ecartsReception}</strong>
          </li>
          {showValues && (
            <>
              <li>
                <span>{t('business.pur.kpi.committed')}</span>
                <strong>{money(k.engage)}</strong>
              </li>
              <li>
                <span>{t('business.pur.kpi.toInvoice')}</span>
                <strong>{money(k.aFacturer)}</strong>
              </li>
            </>
          )}
        </ul>
        {showValues && data.budgets?.length > 0 && <BudgetTable rows={data.budgets} money={money} />}
      </section>
      <OrdersPart {...props} />
      <SuppliersPart {...props} />
    </>
  );
}

function BudgetTable({ rows, money }) {
  const { t } = useTranslation();
  return (
    <>
      <h3>{t('business.pur.budget.title')}</h3>
      <div className="pilot-table-wrap">
        <table className="pilot-table">
          <caption className="sr-only">{t('business.pur.budget.title')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('business.pilot.family')}</th>
              <th scope="col">{t('business.pur.budget.budget')}</th>
              <th scope="col">{t('business.pur.budget.real')}</th>
              <th scope="col">{t('business.pur.budget.committed')}</th>
              <th scope="col">{t('business.pur.budget.left')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.categorie} className={r.reste < 0 ? 'is-alert' : ''}>
                <th scope="row">{t(`business.pilot.categories.${r.categorie}`)}</th>
                <td>{money(r.budget)}</td>
                <td>{money(r.reel)}</td>
                <td>{money(r.engage)}</td>
                <td>{money(r.reste)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fin-hint">{t('business.pur.budget.hint')}</p>
    </>
  );
}

// ---- ECR-0259: purchase orders -------------------------------------------------------------------

function OrdersPart(props) {
  const { data, canOrder } = props;
  const { t } = useTranslation();
  const [filter, setFilter] = useState('open');
  const shown = data.commandes.filter((o) => (filter === 'all' ? true : filter === 'open' ? OPEN.includes(o.statut) : o.statut === filter));
  return (
    <section aria-labelledby="pur-orders">
      <h2 id="pur-orders">
        <ClipboardList size={18} aria-hidden="true" /> {t('business.pur.orders.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.pur.orders.intro')}</p>
      {canOrder && <OrderForm {...props} />}
      <div className="inv-filters" role="group" aria-label={t('business.pur.orders.filter')}>
        {['open', 'draft', 'received', 'cancelled', 'all'].map((key) => (
          <button key={key} type="button" className={`inv-filter${filter === key ? ' is-on' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {t(`business.pur.orders.filters.${key}`)}
          </button>
        ))}
      </div>
      {data.commandes.length === 0 ? (
        <div className="business-empty">
          <p>{t('business.pur.orders.empty')}</p>
          <ol>
            <li>{t('business.pur.orders.step1')}</li>
            <li>{t('business.pur.orders.step2')}</li>
            <li>{t('business.pur.orders.step3')}</li>
          </ol>
        </div>
      ) : shown.length === 0 ? (
        <p className="business-empty">{t('business.pur.orders.noneHere')}</p>
      ) : (
        <ul className="business-documents">
          {shown.map((order) => (
            <OrderCard key={order.id} order={order} {...props} />
          ))}
        </ul>
      )}
    </section>
  );
}

function OrderForm({ data, after, currency }) {
  const { t } = useTranslation();
  const newLine = () => ({ itemId: '', label: '', quantity: '', unitPrice: '' });
  const empty = { contactId: '', orderedAt: today(), expectedAt: '', paymentTerms: '', category: '', project: '', projectId: '', costCenter: '', lines: [newLine()] };
  const projects = useOrgProjects();
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const setLine = (index, field, value) =>
    setForm((f) => ({
      ...f,
      lines: f.lines.map((l, i) => {
        if (i !== index) return l;
        const next = { ...l, [field]: value };
        // Choosing an article names the line, unless the person already did.
        if (field === 'itemId' && !l.label) next.label = data.articles.find((a) => a.id === value)?.name ?? '';
        return next;
      }),
    }));
  const supplier = data.fournisseurs.find((s) => s.id === form.contactId);
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.pur.orders.add')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = {
            contactId: form.contactId,
            orderedAt: iso(form.orderedAt),
            ...(form.expectedAt ? { expectedAt: iso(form.expectedAt) } : {}),
            ...(form.paymentTerms ? { paymentTerms: form.paymentTerms } : {}),
            ...(form.category ? { category: form.category } : {}),
            ...(form.projectId ? { projectId: form.projectId } : form.project.trim() ? { project: form.project.trim() } : {}),
            ...(form.costCenter.trim() ? { costCenter: form.costCenter.trim() } : {}),
            lines: form.lines.map((l) => ({ ...(l.itemId ? { itemId: l.itemId } : {}), label: l.label.trim(), quantity: num(l.quantity), unitPrice: toMinorUnits(l.unitPrice, currency, { allowZero: true }) })),
          };
          if (await after(() => api.post(`${PATH}/commandes`, body, { idempotencyKey: key }), 'business.pur.orders.created')) {
            setForm(empty);
            setKey(newIdempotencyKey());
          }
        }}
      >
        {data.fournisseurs.length === 0 && <p className="fin-hint">{t('business.pur.orders.needSupplier')}</p>}
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.pur.orders.supplier'))}
            <select id="pur-supplier" value={form.contactId} onChange={set('contactId')} required>
              <option value="">{t('business.prod.choose')}</option>
              {data.fournisseurs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.pur.orders.date'))}
            <DateInput value={form.orderedAt} onChange={set('orderedAt')} required />
          </label>
          <label>
            {optionalLabel(t, 'business.pur.orders.expected')}
            <DateInput value={form.expectedAt} onChange={set('expectedAt')} />
          </label>
        </div>
        {supplier?.delaiHabituel !== null && supplier?.delaiHabituel !== undefined && <p className="fin-hint">{t('business.pur.orders.usualLead', { count: supplier.delaiHabituel })}</p>}
        <div className="business-form-row">
          <label>
            {optionalLabel(t, 'business.pur.orders.terms')}
            <select value={form.paymentTerms} onChange={set('paymentTerms')}>
              <option value="">{supplier?.conditions ? t('business.pur.orders.termsOfSupplier', { terms: t(`business.pur.terms.${supplier.conditions}`) }) : '—'}</option>
              {data.references.conditions.map((c) => (
                <option key={c} value={c}>
                  {t(`business.pur.terms.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {optionalLabel(t, 'business.pilot.family')}
            <select value={form.category} onChange={set('category')}>
              <option value="">{t('business.pilot.categories.unclassified')}</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`business.pilot.categories.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {optionalLabel(t, 'business.pur.orders.project')}
            {projects.length > 0 ? (
              <select id="po-project" value={form.projectId} onChange={set('projectId')}>
                <option value="">—</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `${p.code} · ${p.name}` : p.name}
                  </option>
                ))}
              </select>
            ) : (
              <input type="text" maxLength={120} value={form.project} onChange={set('project')} />
            )}
          </label>
          <label>
            {optionalLabel(t, 'business.pur.orders.costCenter')}
            <input type="text" maxLength={60} value={form.costCenter} onChange={set('costCenter')} />
          </label>
        </div>
        <h3>{t('business.pur.orders.lines')}</h3>
        {form.lines.map((line, index) => (
          <div className="business-form-row" key={index}>
            <label>
              {optionalLabel(t, 'business.pur.orders.article')}
              <select value={line.itemId} onChange={(e) => setLine(index, 'itemId', e.target.value)}>
                <option value="">{t('business.pur.orders.noArticle')}</option>
                {data.articles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.pur.orders.label'))}
              <input id={`pur-line-label-${index}`} type="text" maxLength={200} value={line.label} onChange={(e) => setLine(index, 'label', e.target.value)} required />
            </label>
            <label>
              {fieldLabel(t('business.pur.orders.quantity'))}
              <input id={`pur-line-qty-${index}`} type="number" min="0.001" step="0.001" value={line.quantity} onChange={(e) => setLine(index, 'quantity', e.target.value)} required />
            </label>
            <AmountField id={`pur-line-price-${index}`} label={t('business.pur.orders.unitPrice')} currency={currency} value={line.unitPrice} onChange={(v) => setLine(index, 'unitPrice', v)} required />
            {form.lines.length > 1 && (
              <Button variant="ghost" onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((_, i) => i !== index) }))} aria-label={t('business.pur.orders.removeLine')}>
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        <Button variant="ghost" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}>
          <Plus size={14} aria-hidden="true" /> {t('business.pur.orders.addLine')}
        </Button>
        <p className="fin-hint">{t('business.pur.orders.draftHint')}</p>
        <Button type="submit" variant="secondary">
          {t('business.pur.orders.create')}
        </Button>
      </form>
    </details>
  );
}

function OrderCard({ order, showValues, after, money, currency, canOrder, canApprove, canReceive, canInvoice }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [open, setOpen] = useState(null);
  const n = (v) => new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(v);
  const step = (name, body, okKey) => after(() => api.post(`${PATH}/commandes/${order.id}/${name}`, body, { idempotencyKey: newIdempotencyKey() }), okKey);
  const toggle = (name) => setOpen(open === name ? null : name);
  return (
    <li className="business-document pur-order">
      <div className="pur-order-head">
        <strong>{order.numero}</strong>
        <span>{order.fournisseur}</span>
        <span className={`steer-tag pur-status-${order.statut}`}>{t(`business.pur.statuses.${order.statut}`)}</span>
        {order.enRetard && (
          <span className="steer-tag is-alert">
            <AlertTriangle size={12} aria-hidden="true" /> {t('business.pur.orders.late')}
          </span>
        )}
        {order.ecartReception && <span className="steer-tag is-alert">{t('business.pur.orders.receptionGap')}</span>}
      </div>
      <p className="inv-muted">
        {t('business.pur.orders.orderedOn', { date: formatDate(lang, order.commandeLe) })}
        {order.attendueLe && ` · ${t('business.pur.orders.expectedOn', { date: formatDate(lang, order.attendueLe) })}`}
        {order.conditions && ` · ${t(`business.pur.terms.${order.conditions}`)}`}
        {order.categorie && ` · ${t(`business.pilot.categories.${order.categorie}`)}`}
        {order.projet && ` · ${order.projet}`}
        {order.centreCout && ` · ${order.centreCout}`}
      </p>
      <div className="pilot-table-wrap">
        <table className="pilot-table">
          <caption className="sr-only">{t('business.pur.orders.lines')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('business.pur.orders.label')}</th>
              <th scope="col">{t('business.pur.orders.ordered')}</th>
              <th scope="col">{t('business.pur.orders.accepted')}</th>
              <th scope="col">{t('business.pur.orders.refused')}</th>
              <th scope="col">{t('business.pur.orders.left')}</th>
              {showValues && <th scope="col">{t('business.pur.orders.unitPrice')}</th>}
            </tr>
          </thead>
          <tbody>
            {order.lignes.map((l) => (
              <tr key={l.id}>
                <th scope="row">
                  {l.label}
                  {!l.itemId && <span className="steer-tag">{t('business.pur.orders.notStocked')}</span>}
                </th>
                <td>{n(l.quantite)}</td>
                <td>{n(l.accepte)}</td>
                <td>{n(l.refuse)}</td>
                <td>{n(l.reste)}</td>
                {showValues && <td>{money(l.prixUnitaire)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showValues && (
        <p>
          {t('business.pur.orders.figures', { total: money(order.total), committed: money(order.engage), received: money(order.valeurRecue) })}
          {order.facture !== null && ` · ${t('business.pur.orders.invoiced', { amount: money(order.facture) })}`}
        </p>
      )}
      {showValues && order.ecartFacture !== null && order.ecartFacture !== 0 && <p className="form-error">{t('business.pur.orders.invoiceGap', { gap: money(order.ecartFacture) })}</p>}
      {order.motifAnnulation && <p className="inv-muted">{t(order.statut === 'cancelled' ? 'business.pur.orders.cancelledBecause' : 'business.pur.orders.closedBecause', { reason: order.motifAnnulation })}</p>}
      {order.receptions.length > 0 && (
        <details className="trade-details">
          <summary>{t('business.pur.receptions.list', { count: order.receptions.length })}</summary>
          <ul className="inv-line-list">
            {order.receptions.map((r) => (
              <li key={r.id}>
                <span>
                  {r.numero} · {formatDate(lang, r.date)} · {r.piece}
                </span>
                <span className="inv-muted">
                  {r.lignes.map((x) => `${x.label} ${t('business.pur.receptions.lineOf', { received: n(x.recu), accepted: n(x.accepte) })}${x.defaut ? ` (${x.defaut})` : ''}`).join(' · ')}
                </span>
                <span>{r.conforme ? <CheckCircle2 size={14} aria-label={t('business.pur.receptions.conform')} /> : t('business.pur.receptions.withGap')}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {showValues && order.factures?.length > 0 && (
        <p className="inv-muted">
          {order.factures.map((f) => t('business.pur.orders.invoiceOf', { number: f.numero, date: formatDate(lang, f.date), amount: money(f.montantHT) })).join(' · ')}
        </p>
      )}
      <div className="business-form-actions">
        {canApprove && order.statut === 'draft' && (
          <Button variant="secondary" onClick={() => step('approuver', {}, 'business.pur.orders.approved')}>
            <CheckCircle2 size={14} aria-hidden="true" /> {t('business.pur.orders.approve')}
          </Button>
        )}
        {canReceive && OPEN.includes(order.statut) && (
          <Button variant="secondary" onClick={() => toggle('receive')} aria-expanded={open === 'receive'}>
            <Truck size={14} aria-hidden="true" /> {t('business.pur.receptions.receive')}
          </Button>
        )}
        {canInvoice && showValues && ['approved', 'partial', 'received'].includes(order.statut) && (
          <Button variant="ghost" onClick={() => toggle('invoice')} aria-expanded={open === 'invoice'}>
            <ReceiptText size={14} aria-hidden="true" /> {t('business.pur.invoice.record')}
          </Button>
        )}
        {canOrder && order.statut === 'partial' && (
          <Button variant="ghost" onClick={() => toggle('close')} aria-expanded={open === 'close'}>
            {t('business.pur.orders.close')}
          </Button>
        )}
        {canOrder && ['draft', 'approved'].includes(order.statut) && (
          <Button variant="ghost" onClick={() => toggle('cancel')} aria-expanded={open === 'cancel'}>
            <X size={14} aria-hidden="true" /> {t('business.pur.orders.cancel')}
          </Button>
        )}
      </div>
      {open === 'receive' && <ReceptionForm order={order} after={after} onDone={() => setOpen(null)} />}
      {open === 'invoice' && <InvoiceForm order={order} after={after} currency={currency} money={money} onDone={() => setOpen(null)} />}
      {(open === 'cancel' || open === 'close') && <ReasonForm order={order} kind={open} step={step} onDone={() => setOpen(null)} />}
    </li>
  );
}

function ReasonForm({ order, kind, step, onDone }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  return (
    <form
      className="business-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await step(kind === 'cancel' ? 'annuler' : 'solder', { reason: reason.trim() }, kind === 'cancel' ? 'business.pur.orders.cancelled' : 'business.pur.orders.closed')) onDone();
      }}
    >
      <p className="fin-hint">{t(kind === 'cancel' ? 'business.pur.orders.cancelHint' : 'business.pur.orders.closeHint')}</p>
      <label>
        {fieldLabel(t('business.pur.orders.reason'))}
        <input id={`pur-reason-${order.id}`} type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} required />
      </label>
      <Button type="submit" variant="secondary">
        {t(kind === 'cancel' ? 'business.pur.orders.confirmCancel' : 'business.pur.orders.confirmClose')}
      </Button>
    </form>
  );
}

// ---- ECR-0260: receptions ------------------------------------------------------------------------

function ReceptionForm({ order, after, onDone }) {
  const { t } = useTranslation();
  const waiting = order.lignes.filter((l) => l.reste > 0);
  const [form, setForm] = useState({ receivedAt: today(), proof: '', note: '', lines: waiting.map((l) => ({ orderLineId: l.id, received: String(l.reste), accepted: String(l.reste), lotRef: '', defect: '' })) });
  const [key] = useState(newIdempotencyKey());
  const setLine = (index, field, value) => setForm((f) => ({ ...f, lines: f.lines.map((l, i) => (i === index ? { ...l, [field]: value } : l)) }));
  return (
    <form
      className="business-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          receivedAt: iso(form.receivedAt),
          proof: form.proof.trim(),
          ...(form.note.trim() ? { note: form.note.trim() } : {}),
          lines: form.lines.map((l) => ({ orderLineId: l.orderLineId, received: num(l.received || 0), accepted: num(l.accepted || 0), ...(l.lotRef.trim() ? { lotRef: l.lotRef.trim() } : {}), ...(l.defect.trim() ? { defect: l.defect.trim() } : {}) })),
        };
        if (await after(() => api.post(`${PATH}/commandes/${order.id}/receptions`, body, { idempotencyKey: key }), 'business.pur.receptions.recorded')) onDone();
      }}
    >
      <h3>
        <PackageCheck size={16} aria-hidden="true" /> {t('business.pur.receptions.title', { number: order.numero })}
      </h3>
      <p className="fin-hint">{t('business.pur.receptions.hint')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.pur.receptions.date'))}
          <DateInput value={form.receivedAt} onChange={(e) => setForm((f) => ({ ...f, receivedAt: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('business.pur.receptions.proof'))}
          <input id={`pur-proof-${order.id}`} type="text" maxLength={120} value={form.proof} onChange={(e) => setForm((f) => ({ ...f, proof: e.target.value }))} required />
        </label>
      </div>
      {form.lines.map((line, index) => {
        const ordered = waiting[index];
        const refused = num(line.received || 0) > num(line.accepted || 0);
        return (
          <fieldset key={line.orderLineId} className="pur-reception-line">
            <legend>{t('business.pur.receptions.lineTitle', { label: ordered.label, left: ordered.reste })}</legend>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('business.pur.receptions.received'))}
                <input id={`pur-received-${line.orderLineId}`} type="number" min="0" step="0.001" value={line.received} onChange={(e) => setLine(index, 'received', e.target.value)} required />
              </label>
              <label>
                {fieldLabel(t('business.pur.receptions.accepted'))}
                <input id={`pur-accepted-${line.orderLineId}`} type="number" min="0" step="0.001" value={line.accepted} onChange={(e) => setLine(index, 'accepted', e.target.value)} required />
              </label>
              {ordered.itemId && (
                <label>
                  {optionalLabel(t, 'business.pur.receptions.lot')}
                  <input type="text" maxLength={60} value={line.lotRef} onChange={(e) => setLine(index, 'lotRef', e.target.value)} />
                </label>
              )}
            </div>
            {refused && (
              <label>
                {fieldLabel(t('business.pur.receptions.defect'))}
                <input id={`pur-defect-${line.orderLineId}`} type="text" maxLength={300} value={line.defect} onChange={(e) => setLine(index, 'defect', e.target.value)} required />
              </label>
            )}
          </fieldset>
        );
      })}
      <label>
        {optionalLabel(t, 'business.prod.steer.note')}
        <input type="text" maxLength={300} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
      </label>
      <p className="fin-hint">{t('business.pur.receptions.stockHint')}</p>
      <Button type="submit" variant="secondary">
        {t('business.pur.receptions.save')}
      </Button>
    </form>
  );
}

// The supplier's invoice for the order: it brings nothing into the stock (the receptions did).
function InvoiceForm({ order, after, currency, money, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ number: '', issuedAt: today(), dueAt: '', amountExcl: '', taxAmount: '' });
  const [key] = useState(newIdempotencyKey());
  return (
    <form
      className="business-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          number: form.number.trim(),
          issuedAt: iso(form.issuedAt),
          ...(form.dueAt ? { dueAt: iso(form.dueAt) } : {}),
          amountExcl: toMinorUnits(form.amountExcl, currency, { allowZero: true }),
          ...(form.taxAmount !== '' ? { taxAmount: toMinorUnits(form.taxAmount, currency, { allowZero: true }) } : {}),
        };
        if (await after(() => api.post(`${PATH}/commandes/${order.id}/facture`, body, { idempotencyKey: key }), 'business.pur.invoice.recorded')) onDone();
      }}
    >
      <p className="fin-hint">{t('business.pur.invoice.hint', { received: money(order.valeurRecue) })}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.pur.invoice.number'))}
          <input id={`pur-invoice-number-${order.id}`} type="text" maxLength={40} value={form.number} onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('business.pur.invoice.date'))}
          <DateInput value={form.issuedAt} onChange={(e) => setForm((f) => ({ ...f, issuedAt: e.target.value }))} required />
        </label>
        <label>
          {optionalLabel(t, 'business.pur.invoice.due')}
          <DateInput value={form.dueAt} onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))} />
        </label>
      </div>
      <div className="business-form-row">
        <AmountField id={`pur-invoice-excl-${order.id}`} label={t('business.amountExcl')} currency={currency} value={form.amountExcl} onChange={(v) => setForm((f) => ({ ...f, amountExcl: v }))} required />
        <AmountField id={`pur-invoice-tax-${order.id}`} label={t('business.pur.invoice.tax')} currency={currency} value={form.taxAmount} onChange={(v) => setForm((f) => ({ ...f, taxAmount: v }))} />
      </div>
      <Button type="submit" variant="secondary">
        {t('business.pur.invoice.save')}
      </Button>
    </form>
  );
}

// ---- ECR-0258: suppliers and their evaluation ----------------------------------------------------

function SuppliersPart({ data, showValues, after, money, canOrder }) {
  const { t } = useTranslation();
  const p = (v) => (v === null || v === undefined ? '—' : `${v} %`);
  const d = (v) => (v === null || v === undefined ? '—' : t('business.prod.steer.days', { count: v }));
  const [editing, setEditing] = useState(null);
  return (
    <section aria-labelledby="pur-suppliers">
      <h2 id="pur-suppliers">
        <ShieldAlert size={18} aria-hidden="true" /> {t('business.pur.suppliers.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.pur.suppliers.intro')}</p>
      {data.fournisseurs.length === 0 ? (
        <p className="business-empty">{t('business.pur.suppliers.empty')}</p>
      ) : !showValues ? (
        <ul className="inv-line-list">
          {data.fournisseurs.map((s) => (
            <li key={s.id}>
              <span>{s.nom}</span>
              <span className="inv-muted">{s.delaiHabituel === null || s.delaiHabituel === undefined ? '' : t('business.pur.orders.usualLead', { count: s.delaiHabituel })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <caption className="sr-only">{t('business.pur.suppliers.compare')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('business.pur.orders.supplier')}</th>
                  <th scope="col">{t('business.pur.suppliers.score')}</th>
                  <th scope="col">{t('business.pur.suppliers.conform')}</th>
                  <th scope="col">{t('business.pur.suppliers.onTime')}</th>
                  <th scope="col">{t('business.pur.suppliers.avgLate')}</th>
                  <th scope="col">{t('business.pur.suppliers.avgLead')}</th>
                  <th scope="col">{t('business.pur.suppliers.exposure')}</th>
                </tr>
              </thead>
              <tbody>
                {data.fournisseurs.map((s) => (
                  <tr key={s.id} className={s.risque ? 'is-alert' : ''}>
                    <th scope="row">
                      {s.nom}
                      {s.risque && (
                        <span className="steer-tag is-alert" title={s.risque.note}>
                          <AlertTriangle size={12} aria-hidden="true" /> {t('business.pur.suppliers.risk')}
                        </span>
                      )}
                    </th>
                    <td>{s.evaluation.score ?? '—'}</td>
                    <td>{s.evaluation.receptions === 0 ? '—' : `${p(s.evaluation.tauxConformite)} · ${s.evaluation.conformes}/${s.evaluation.receptions}`}</td>
                    <td>{p(s.evaluation.tauxPonctualite)}</td>
                    <td>{d(s.evaluation.retardMoyenJours)}</td>
                    <td>{d(s.evaluation.delaiMoyenJours)}</td>
                    <td>{money(s.exposition)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fin-hint">{t('business.pur.suppliers.scoreHint')}</p>
          <p className="fin-hint">{t('business.pur.suppliers.exposureHint')}</p>
          {canOrder && (
            <ul className="inv-line-list">
              {data.fournisseurs.map((s) => (
                <li key={s.id} className="pur-supplier-row">
                  <span>{s.nom}</span>
                  <span className="inv-muted">
                    {[s.conditions && t(`business.pur.terms.${s.conditions}`), s.delaiHabituel !== null && t('business.pur.orders.usualLead', { count: s.delaiHabituel }), s.risque && s.risque.note].filter(Boolean).join(' · ')}
                  </span>
                  <Button variant="ghost" onClick={() => setEditing(editing === s.id ? null : s.id)} aria-expanded={editing === s.id}>
                    {t('business.pur.suppliers.edit')}
                  </Button>
                  {editing === s.id && <SupplierEdit supplier={s} references={data.references} after={after} onDone={() => setEditing(null)} />}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function SupplierEdit({ supplier, references, after, onDone }) {
  const { t } = useTranslation();
  const [terms, setTerms] = useState(supplier.conditions ?? '');
  const [lead, setLead] = useState(supplier.delaiHabituel ?? '');
  const [note, setNote] = useState('');
  const url = `${PATH}/fournisseurs/${supplier.id}`;
  return (
    <div className="business-form pur-supplier-edit">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await after(() => api.put(url, { paymentTerms: terms || null, leadTimeDays: lead === '' ? null : Math.round(num(lead)) }), 'business.pur.suppliers.saved')) onDone();
        }}
      >
        <div className="business-form-row">
          <label>
            {optionalLabel(t, 'business.pur.orders.terms')}
            <select value={terms} onChange={(e) => setTerms(e.target.value)}>
              <option value="">—</option>
              {references.conditions.map((c) => (
                <option key={c} value={c}>
                  {t(`business.pur.terms.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {optionalLabel(t, 'business.pur.suppliers.lead')}
            <input type="number" min="0" max="365" step="1" value={lead} onChange={(e) => setLead(e.target.value)} />
          </label>
        </div>
        <Button type="submit" variant="secondary">
          {t('business.prod.steer.save')}
        </Button>
      </form>
      {supplier.risque ? (
        <Button variant="ghost" onClick={async () => (await after(() => api.put(`${url}/risque`, { flagged: false }), 'business.pur.suppliers.riskLifted')) && onDone()}>
          {t('business.pur.suppliers.liftRisk')}
        </Button>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (await after(() => api.put(`${url}/risque`, { flagged: true, note: note.trim() }), 'business.pur.suppliers.riskFlagged')) onDone();
          }}
        >
          <label>
            {fieldLabel(t('business.pur.suppliers.riskWhy'))}
            <input id={`pur-risk-${supplier.id}`} type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} required />
          </label>
          <Button type="submit" variant="danger">
            <AlertTriangle size={14} aria-hidden="true" /> {t('business.pur.suppliers.flagRisk')}
          </Button>
        </form>
      )}
    </div>
  );
}
