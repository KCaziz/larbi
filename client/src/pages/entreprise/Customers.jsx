import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, Download, Users } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import SalesMeasures, { Measure, measureValue } from './SalesMeasures.jsx';

// ECR-0075 (2026-12-07): clients and what they owe — the « carnet de dettes ».
// What a client owes is computed by the server from the issued sale invoices;
// the credit limit is optional, and a sale on credit beyond it needs an approval.

export const CLIENT_CATEGORIES = ['particulier', 'professionnel', 'revendeur', 'administration', 'autre'];
const CHANNELS = ['email', 'telephone', 'sms', 'courrier', 'visite', 'autre'];
const iso = (date) => new Date(`${date}T00:00:00.000Z`).toISOString();
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/**
 * Send a sale; when the server answers that it takes the client beyond its
 * credit limit, a person allowed to approve is asked, and the sale is sent
 * again with the approval. Anyone else sees the refusal.
 */
export async function withCreditApproval(send, { can, t, language, currency }) {
  try {
    return await send(false);
  } catch (err) {
    if (!(err instanceof ApiError) || err.details?.reason !== 'creditLimitExceeded' || !can('customers.credit')) throw err;
    const money = (value) => formatMoney(language, value, currency);
    const question = t('customers.approveConfirm', { limit: money(err.details.plafond), owed: money(err.details.encours), after: money(err.details.apres) });
    if (!(await askConfirm(question))) throw err;
    return send(true);
  }
}

export function CustomersSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const view = useApi('/fin/entreprise/clients');
  const [onlyOwing, setOnlyOwing] = useState(false);
  const [open, setOpen] = useState(null);
  if (view.status === 'loading' && !view.data) return <LoadingState />;
  if (!view.data) return null;
  const { clients, totaux, concentration, sansClient, devise } = view.data;
  const money = (value) => formatMoney(i18n.language, value, devise);
  const percent = (value) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);
  const shown = onlyOwing ? clients.filter((c) => c.encours > 0) : clients;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) view.reload();
    return done;
  };

  return (
    <section aria-labelledby="customers-title">
      <div className="inv-heading">
        <h2 id="customers-title">
          <Users size={18} aria-hidden="true" /> {t('customers.title')}
        </h2>
        <Button type="button" variant="ghost" onClick={() => downloadCsv('/fin/entreprise/clients/export', `encours-clients-${today()}.csv`)}>
          <Download size={16} aria-hidden="true" />
          {t('customers.export')}
        </Button>
      </div>
      <p className="business-blocked-intro">{t('customers.intro')}</p>
      {clients.length === 0 ? (
        <p className="business-empty">{t('customers.empty')}</p>
      ) : (
        <>
          <ul className="customers-figures">
            <li>
              <span>{t('customers.totalOwed')}</span>
              <strong>{money(totaux.encours)}</strong>
            </li>
            <li>
              <span>{t('customers.totalLate')}</span>
              <strong>{money(totaux.retard)}</strong>
            </li>
            <li>
              <span>{t('customers.concentration')}</span>
              <strong>{concentration.premier ? t('customers.topShare', { name: concentration.premier.nom, share: percent(concentration.premier.part) }) : '—'}</strong>
              {concentration.troisPremiers !== null && <small>{t('customers.top3Share', { share: percent(concentration.troisPremiers) })}</small>}
            </li>
            <li>
              <span>{t('customers.toFollow')}</span>
              <strong>{t('customers.clientsCount', { count: totaux.aRelancer })}</strong>
              {totaux.depassements > 0 && <small className="customers-over">{t('customers.overCount', { count: totaux.depassements })}</small>}
            </li>
            {/* R61-1 (MES-0034, MES-0037): the portfolio's invoices that fell due, unpaid and recovered. */}
            <Measure id="tauxImpayeEchu" label={t('salesMeasures.labels.tauxImpayeEchu')} answer={view.data.mesures?.tauxImpayeEchu} />
            <Measure id="tauxRecouvrement" label={t('salesMeasures.labels.tauxRecouvrement')} answer={view.data.mesures?.tauxRecouvrement} />
          </ul>
          {sansClient.factures > 0 && <p className="watch-ref">{t('customers.anonymous', { count: sansClient.factures, amount: money(sansClient.encours) })}</p>}
          <label className="pilot-check">
            <input type="checkbox" checked={onlyOwing} onChange={(e) => setOnlyOwing(e.target.checked)} />
            {t('customers.onlyOwing')}
          </label>
          <div className="pilot-table-wrap">
            <table className="pilot-table customers-table">
              <thead>
                <tr>
                  <th scope="col">{t('customers.client')}</th>
                  <th scope="col" className="num">
                    {t('customers.owed')}
                  </th>
                  <th scope="col" className="num">
                    {t('customers.late')}
                  </th>
                  <th scope="col" className="num">
                    {t('customers.limit')}
                  </th>
                  <th scope="col">{t('customers.lastReminder')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('customers.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      {c.nom}
                      {c.categorie && <small className="inv-muted"> · {t(`customers.categories.${c.categorie}`)}</small>}
                    </th>
                    <td className="num">
                      {money(c.encours)}
                      {c.facturesOuvertes > 0 && <small className="inv-muted">{t('customers.invoicesCount', { count: c.facturesOuvertes })}</small>}
                    </td>
                    <td className="num">
                      {c.retard > 0 ? `${money(c.retard)} · ${t('customers.daysLate', { count: c.retardMaxJours })}` : '—'}
                      {measureValue(t, i18n.language, c.tauxRecouvrement) !== null && (
                        <small className="inv-muted" data-measure="tauxRecouvrement">{t('salesMeasures.invoiceRecovered', { rate: measureValue(t, i18n.language, c.tauxRecouvrement) })}</small>
                      )}
                    </td>
                    <td className="num">
                      {c.plafond === null ? t('customers.noLimit') : money(c.plafond)}
                      {c.etatPlafond !== 'sansPlafond' && <span className={`academy-tag customers-state-${c.etatPlafond}`}>{t(`customers.states.${c.etatPlafond}`, { usage: percent(c.utilisation) })}</span>}
                    </td>
                    <td>
                      {c.dernierRappel ? formatDate(i18n.language, c.dernierRappel) : '—'}
                      {c.prochaineAction && <small className="inv-muted">{t('customers.nextAction', { date: formatDate(i18n.language, c.prochaineAction) })}</small>}
                      {c.aRelancer && <span className="academy-tag vault-tag-late">{t('customers.toRemind')}</span>}
                    </td>
                    <td>
                      <Button type="button" variant="ghost" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                        {open === c.id ? t('customers.close') : t('customers.open')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {open && <CustomerSheet key={open} id={open} can={can} act={act} />}
        </>
      )}
    </section>
  );
}

function CustomerSheet({ id, can, act }) {
  const { t, i18n } = useTranslation();
  const sheet = useApi(`/fin/entreprise/clients/${id}`);
  const [reminding, setReminding] = useState(false);
  if (sheet.status === 'loading' && !sheet.data) return <LoadingState />;
  if (!sheet.data) return null;
  const { client, encours, disponible, facturesOuvertes, paiements, rappels, devise } = sheet.data;
  const money = (value) => formatMoney(i18n.language, value, devise);
  const date = (value) => (value ? formatDate(i18n.language, value) : '—');
  const done = async (action, okKey) => {
    const ok = await act(action, okKey);
    if (ok) sheet.reload();
    return ok;
  };

  return (
    <div className="business-form customers-sheet" aria-labelledby="customer-sheet-title">
      <h3 id="customer-sheet-title">{t('customers.sheetTitle', { name: client.nom })}</h3>
      <p>
        {t('customers.sheetOwed', { amount: money(encours) })}
        {disponible !== null && ` · ${t('customers.available', { amount: money(disponible) })}`}
        {client.email && ` · ${client.email}`}
        {client.telephone && ` · ${client.telephone}`}
      </p>
      {/* R61-1 (MES-0038, MES-0042): this client's receivables and recovery once due. */}
      <SalesMeasures measures={sheet.data.mesures} keys={['creancesOuvertes', 'tauxImpayeEchu', 'tauxRecouvrement', 'retardMax']} withLate={false} />
      {can('contacts.write') && <LimitForm client={client} currency={devise} canCredit={can('customers.credit')} done={done} />}

      <h4>{t('customers.openInvoices')}</h4>
      {facturesOuvertes.length === 0 ? (
        <p className="business-empty">{t('customers.noOpenInvoice')}</p>
      ) : (
        <ul className="business-late">
          {facturesOuvertes.map((f) => (
            <li key={f.id}>
              <span className="business-late-label">
                <strong>{f.numero}</strong> · {t('customers.issuedOn', { date: date(f.emiseLe) })}
                {f.echeance && ` · ${t('customers.dueOn', { date: date(f.echeance) })}`}
                {f.retardJours > 0 && <span className="academy-tag vault-tag-late">{t('customers.daysLate', { count: f.retardJours })}</span>}
              </span>
              <span className="business-late-amount">{money(f.resteDu)}</span>
            </li>
          ))}
        </ul>
      )}

      <h4>{t('customers.payments')}</h4>
      {paiements.length === 0 ? (
        <p className="business-empty">{t('customers.noPayment')}</p>
      ) : (
        <ul className="business-late">
          {paiements.map((p) => (
            <li key={p.id}>
              <span className="business-late-label">
                {date(p.date)} · {t('customers.forInvoice', { number: p.facture })}
              </span>
              <span className="business-late-amount">{formatMoney(i18n.language, p.montant, p.devise)}</span>
            </li>
          ))}
        </ul>
      )}

      <h4>{t('customers.reminders')}</h4>
      {rappels.length === 0 ? (
        <p className="business-empty">{t('customers.noReminder')}</p>
      ) : (
        <ul className="business-late">
          {rappels.map((r) => (
            <li key={`${r.portee}-${r.id}`}>
              <span className="business-late-label">
                {date(r.date)} · {t(`business.inv.channels.${r.canal}`)} · {r.portee === 'client' ? t('customers.wholeAccount', { amount: money(r.montant) }) : t('customers.forInvoice', { number: r.facture })}
                {r.note && ` · ${r.note}`}
                {r.prochaineAction && ` · ${t('customers.nextAction', { date: date(r.prochaineAction) })}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {can('documents.write') && encours > 0 && (
        <div className="inv-actions">
          {!reminding && (
            <Button type="button" variant="secondary" onClick={() => setReminding(true)}>
              <BellRing size={16} aria-hidden="true" />
              {t('customers.recordReminder')}
            </Button>
          )}
        </div>
      )}
      {reminding && <ReminderForm client={client} done={done} onDone={() => setReminding(false)} />}
    </div>
  );
}

function LimitForm({ client, currency, canCredit, done }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState(client.categorie ?? '');
  const [limit, setLimit] = useState(client.plafond === null ? '' : String(client.plafond / 100));
  return (
    <form
      className="business-form-row customers-limit"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { version: client.version, category: category || null };
        if (canCredit) body.creditLimit = limit === '' ? null : toMinorUnits(limit, currency, { allowZero: true });
        await done(() => api.patch(`/fin/entreprise/clients/${client.id}`, body), 'customers.saved');
      }}
    >
      <label>
        {fieldLabel(t('customers.category'))}
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t('customers.noCategory')}</option>
          {CLIENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`customers.categories.${c}`)}
            </option>
          ))}
        </select>
      </label>
      {canCredit ? (
        <AmountField id={`limit-${client.id}`} label={t('customers.limitOptional')} currency={currency} value={limit} onChange={setLimit} />
      ) : (
        <p className="watch-ref">{t('customers.limitByManager')}</p>
      )}
      <Button type="submit" variant="ghost">
        {t('customers.save')}
      </Button>
    </form>
  );
}

function ReminderForm({ client, done, onDone }) {
  const { t } = useTranslation();
  const [channel, setChannel] = useState(client.email ? 'email' : 'telephone');
  const [note, setNote] = useState('');
  const [nextActionAt, setNextActionAt] = useState('');
  const [key] = useState(newIdempotencyKey);
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { channel, ...(note.trim() ? { note: note.trim() } : {}), ...(nextActionAt ? { nextActionAt: iso(nextActionAt) } : {}) };
        if (await done(() => api.post(`/fin/entreprise/clients/${client.id}/rappels`, body, { idempotencyKey: key }), 'customers.reminderRecorded')) onDone();
      }}
    >
      <p className="inv-note">{t('customers.reminderIntro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.inv.channel'))}
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {t(`business.inv.channels.${c}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('business.inv.reminderNote'))}
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </label>
        <label>
          {fieldLabel(t('business.inv.nextActionAt'))}
          <DateInput value={nextActionAt} min={today()} onChange={(e) => setNextActionAt(e.target.value)} />
        </label>
      </div>
      <div className="inv-actions">
        <Button type="submit" variant="secondary">
          <BellRing size={16} aria-hidden="true" />
          {t('customers.recordReminder')}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t('customers.cancel')}
        </Button>
      </div>
    </form>
  );
}
