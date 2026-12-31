import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from 'i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// MI-02 to MI-12, MI-28, MI-29 (the client's « correctifs micro-importation », 2026-12-26): the micro-importer's own
// screens. The holder is a person: no capital, no partners, no trade register asked. Each trip is checked against its
// conditions before it is confirmed; the duties and the IFU at customs are estimated, then the official liquidation is
// entered with its receipt. The BEA account, the CASNOS of the year, the board and the year report come from the server.
// Nothing here is a tax return or a payment: the official papers are entered with their reference.

const day = (value) => (value ? String(value).slice(0, 10) : '');
const orNull = (value) => (value === '' || value === undefined ? null : value);
const STATES = ['conforme', 'a_completer', 'bloquant'];

// « facultatif » after the label, as the other forms show it.
const opt = (text, optional) => (optional ? `${text} (${i18n.t('microImport.optional')})` : text);

function useAct(k) {
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const act = async (work, after, message = 'saved') => {
    setError(null);
    setSaved(null);
    try {
      const result = await work();
      after?.(result);
      setSaved(k(message));
      return result;
    } catch (err) {
      setError(k(`error.${err.details?.reason ?? 'generic'}`, { defaultValue: k('error.generic') }));
      return null;
    }
  };
  const feedback = (
    <>
      {error && <p className="form-error" role="alert">{error}</p>}
      {saved && <p className="inv-muted" role="status">{saved}</p>}
    </>
  );
  return { act, feedback };
}

/** The whole micro-import space: board, holder, authorisations, BEA account, CASNOS, year. */
export default function MicroImportSpace({ business, write }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`microImport.${key}`, options);
  return (
    <section aria-labelledby="micro-import-space" data-micro-import-space>
      <h2 id="micro-import-space">{k('title')}</h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <MicroBoard business={business} k={k} />
      <p className="inv-muted">{k('holder.whereToFill')}</p>
      <details className="trade-file" data-micro-authorizations>
        <summary>{k('auth.title')}</summary>
        <Authorizations write={write} k={k} />
      </details>
      <details className="trade-file" data-micro-account>
        <summary>{k('account.title')}</summary>
        <Account business={business} write={write} k={k} />
      </details>
      <details className="trade-file" data-micro-casnos>
        <summary>{k('casnos.title')}</summary>
        <Casnos business={business} write={write} k={k} />
      </details>
      <details className="trade-file" data-micro-lots>
        <summary>{k('lots.title')}</summary>
        <LotsAndPrices business={business} write={write} k={k} />
      </details>
      <details className="trade-file" data-micro-year>
        <summary>{k('year.title')}</summary>
        <YearReport business={business} k={k} />
      </details>
    </section>
  );
}

// MI-28: the board of the micro-importer. Its filters are in the address, so « back » comes back to them; a margin or
// a unit cost opens its operation, never the personal budget.
function MicroBoard({ business, k }) {
  const { i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const from = params.get('mi_du') ?? '';
  const to = params.get('mi_au') ?? '';
  const query = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  const board = useApi(`/fin/entreprise/micro-importation/tableau?${query}`);
  const money = (v) => (v === null || v === undefined ? k('notComputed') : formatMoney(i18n.language, v, business.currency));
  const setFilter = (key) => (e) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (e.target.value) next.set(key, e.target.value);
        else next.delete(key);
        return next;
      },
      { preventScrollReset: true, replace: true },
    );
  const data = board.data;
  return (
    <div data-micro-board>
      <h3 className="pilot-subtitle">{k('board.title')}</h3>
      <div className="inv-line">
        <label>{fieldLabel(opt(k('board.from'), true))}<DateInput value={from} onChange={setFilter('mi_du')} /></label>
        <label>{fieldLabel(opt(k('board.to'), true))}<DateInput value={to} onChange={setFilter('mi_au')} /></label>
      </div>
      {board.status === 'loading' && !data ? (
        <LoadingState />
      ) : !data ? (
        <p className="form-error">{k('error.generic')}</p>
      ) : (
        <>
          <ul className="business-kpis">
            <li data-micro-kpi="trips">{k('board.trips', { done: data.voyagesDuMois.confirmes, max: data.voyagesDuMois.plafond, left: data.voyagesDuMois.restants })}</li>
            <li data-micro-kpi="authorization">{data.autorisation.importationsOuvertes ? k('board.authorizationOk', { date: formatDate(i18n.language, data.autorisation.active.validUntil) }) : k('board.authorizationNone')}</li>
            <li data-micro-kpi="bea">{k('board.bea')} : {data.soldesBea.filter((b) => b.compte === 'bea').map((b) => formatMoney(i18n.language, b.solde, b.devise)).join(' · ') || '—'}</li>
            <li data-micro-kpi="sales">{k('board.sales')} : {money(data.ventes)}</li>
            <li data-micro-kpi="margin">{k('board.margin')} : {money(data.marge)}</li>
            <li data-micro-kpi="stock">{k('board.stock')} : {money(data.stock)}</li>
            <li data-micro-kpi="collected">{k('board.collected')} : {money(data.encaissements)}</li>
            <li data-micro-kpi="receivables">{k('board.receivables')} : {money(data.creances)}</li>
            <li data-micro-kpi="payables">{k('board.payables')} : {money(data.dettes)}</li>
          </ul>
          {data.autorisation.rappels.filter((r) => r.atteint).map((r) => (
            <p key={r.jalon} className="form-error" data-micro-reminder={r.jalon}>{k('auth.reminder', { step: r.jalon, date: formatDate(i18n.language, r.date) })}</p>
          ))}
          {data.voyages.length === 0 ? (
            <p className="business-empty">{k('board.noTrip')}</p>
          ) : (
            <div className="table-scroll">
              <table className="business-table">
                <thead>
                  <tr>
                    <th scope="col">{k('board.trip')}</th>
                    <th scope="col">{k('board.departure')}</th>
                    <th scope="col">{k('board.quota')}</th>
                    <th scope="col">{k('board.unitCost')}</th>
                    <th scope="col">{k('board.margin')}</th>
                    <th scope="col">{k('board.ifu')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.voyages.map((trip) => (
                    <tr key={trip.id} data-micro-trip-row={trip.reference}>
                      <th scope="row"><Link to={`#operation-${trip.id}`}>{trip.reference}</Link> · {trip.libelle}</th>
                      <td>{trip.depart ? formatDate(i18n.language, trip.depart) : '—'}{trip.rang ? ` · ${k('trip.rank', { rank: trip.rang })}` : ''}</td>
                      <td>{trip.plafond.utilise === null ? k('notComputed') : `${money(trip.plafond.utilise)} / ${money(trip.plafond.plafond)}`}</td>
                      <td><Link to={`#operation-${trip.id}`} data-micro-unit-cost>{money(trip.coutUnitaire)}</Link></td>
                      <td><Link to={`#operation-${trip.id}`} data-micro-margin>{money(trip.marge)}</Link></td>
                      <td>{money(trip.ifu.liquidation?.ifu ?? trip.ifu.estimation?.ifu)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const PROFILE_FIELDS = ['fullName', 'birthDate', 'nationality', 'residence', 'address', 'otherPaidActivity', 'exclusivityDeclaredAt', 'anaeCardRef', 'anaeCardMicroImport', 'anaeCardValidUntil', 'nif', 'casnosRef', 'casnosAffiliatedAt', 'registerRef', 'registerService', 'beaAccountRef', 'beaCurrency'];
const DATE_FIELDS = ['birthDate', 'exclusivityDeclaredAt', 'anaeCardValidUntil', 'casnosAffiliatedAt'];

// MI-02: the « Micro-importateur » file — a person, never a company with capital and partners.
export function MicroImportHolder({ write }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`microImport.${key}`, options);
  return (
    <section aria-labelledby="micro-import-holder" data-micro-holder-page>
      <h2 id="micro-import-holder">{k('holder.title')}</h2>
      <Holder write={write} k={k} />
    </section>
  );
}

function Holder({ write, k }) {
  const profile = useApi(`/fin/entreprise/micro-importation/titulaire${write ? '?reveal=1' : ''}`);
  const { act, feedback } = useAct(k);
  const [form, setForm] = useState(null);
  if (profile.status === 'loading' && !profile.data) return <LoadingState />;
  const holder = profile.data?.titulaire ?? {};
  const current = form ?? Object.fromEntries(PROFILE_FIELDS.map((f) => [f, DATE_FIELDS.includes(f) ? day(holder[f]) : holder[f] ?? '']));
  const set = (field) => (e) => setForm({ ...current, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const choose = (field) => (e) => setForm({ ...current, [field]: e.target.value === '' ? '' : e.target.value === 'true' });
  const submit = (e) => {
    e.preventDefault();
    const body = Object.fromEntries(PROFILE_FIELDS.map((f) => [f, typeof current[f] === 'string' ? orNull(current[f].trim()) : current[f] === '' ? null : current[f]]));
    if (body.beaCurrency) body.beaCurrency = body.beaCurrency.toUpperCase();
    // A masked number shown back is not sent again: the holder types it only to change it.
    if (typeof body.beaAccountRef === 'string' && body.beaAccountRef.includes('•')) delete body.beaAccountRef;
    return act(() => api.put('/fin/entreprise/micro-importation/titulaire', body), () => { setForm(null); profile.reload(); });
  };
  const text = (field, max = 120, optional = false) => (
    <label>{fieldLabel(k(`holder.${field}`), { optional })}<input value={current[field] ?? ''} maxLength={max} onChange={set(field)} disabled={!write} /></label>
  );
  const date = (field, optional = false) => (
    <label>{fieldLabel(k(`holder.${field}`), { optional })}<DateInput value={current[field] ?? ''} onChange={set(field)} disabled={!write} /></label>
  );
  const yesNo = (field) => (
    <label>{fieldLabel(k(`holder.${field}`))}
      <select value={current[field] === '' || current[field] === null || current[field] === undefined ? '' : String(current[field])} onChange={choose(field)} disabled={!write}>
        <option value="">{k('holder.notSaid')}</option>
        <option value="true">{k('yes')}</option>
        <option value="false">{k('no')}</option>
      </select>
    </label>
  );
  return (
    <form onSubmit={submit} className="inv-line" data-micro-holder-form>
      <p className="inv-muted">{k('holder.intro')}</p>
      {text('fullName')}
      {date('birthDate')}
      <label>{fieldLabel(k('holder.nationality'))}
        <select value={current.nationality ?? ''} onChange={set('nationality')} disabled={!write}>
          <option value="">{k('holder.notSaid')}</option>
          <option value="DZ">{k('holder.nationalities.DZ')}</option>
          <option value="autre">{k('holder.nationalities.autre')}</option>
        </select>
      </label>
      <label>{fieldLabel(k('holder.residence'))}
        <select value={current.residence ?? ''} onChange={set('residence')} disabled={!write}>
          <option value="">{k('holder.notSaid')}</option>
          <option value="DZ">{k('holder.residences.DZ')}</option>
          <option value="etranger">{k('holder.residences.etranger')}</option>
        </select>
      </label>
      {text('address', 300, true)}
      {yesNo('otherPaidActivity')}
      {date('exclusivityDeclaredAt')}
      {text('anaeCardRef', 60)}
      {yesNo('anaeCardMicroImport')}
      {date('anaeCardValidUntil')}
      {text('nif', 20, true)}
      {text('casnosRef', 40)}
      {date('casnosAffiliatedAt')}
      {text('registerRef', 60, true)}
      {text('registerService', 120, true)}
      {text('beaAccountRef', 40)}
      {text('beaCurrency', 3)}
      <p className="inv-muted">{k('holder.noCapital')}</p>
      {write && <Button type="submit">{k('save')}</Button>}
      {feedback}
    </form>
  );
}

// MI-04, MI-05: the history of the authorisations — a deposit is never a title; the title runs one year at most.
function Authorizations({ write, k }) {
  const { i18n } = useTranslation();
  const list = useApi('/fin/entreprise/micro-importation/autorisations');
  const { act, feedback } = useAct(k);
  const [deposit, setDeposit] = useState({ depositedAt: '', receiptRef: '' });
  const [decision, setDecision] = useState(null);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  const data = list.data ?? { autorisations: [], rappels: [] };
  const date = (v) => (v ? formatDate(i18n.language, v) : '—');
  const addDeposit = (e) => {
    e.preventDefault();
    return act(() => api.post('/fin/entreprise/micro-importation/autorisations', { depositedAt: deposit.depositedAt, receiptRef: orNull(deposit.receiptRef.trim()) }), () => { setDeposit({ depositedAt: '', receiptRef: '' }); list.reload(); });
  };
  const decide = (e) => {
    e.preventDefault();
    const body = { status: decision.status, decidedAt: decision.decidedAt, titleRef: orNull(decision.titleRef.trim()), ...(decision.status === 'granted' ? { validFrom: orNull(decision.validFrom), validUntil: orNull(decision.validUntil) } : {}) };
    return act(() => api.post(`/fin/entreprise/micro-importation/autorisations/${decision.id}/decision`, body), () => { setDecision(null); list.reload(); });
  };
  return (
    <div>
      <p className={data.importationsOuvertes ? 'inv-muted' : 'form-error'} data-micro-imports-open={String(data.importationsOuvertes)}>
        {data.importationsOuvertes ? k('auth.open', { date: date(data.active.validUntil) }) : k('auth.closed')}
      </p>
      {data.rappels.map((r) => (
        <p key={r.jalon} className={r.atteint ? 'form-error' : 'inv-muted'} data-micro-reminder={r.jalon}>{k('auth.reminder', { step: r.jalon, date: date(r.date) })}</p>
      ))}
      {data.autorisations.length === 0 ? (
        <p className="business-empty">{k('auth.none')}</p>
      ) : (
        <ul className="trade-pieces">
          {data.autorisations.map((a) => (
            <li key={a.id} data-micro-authorization={a.status}>
              <strong>{k(`auth.statuses.${a.status}`)}</strong> · {k('auth.deposited', { date: date(a.depositedAt) })}
              {a.receiptRef && ` · ${a.receiptRef}`}
              {a.delivranceAttendue && ` · ${k('auth.expected', { date: date(a.delivranceAttendue) })}`}
              {a.status === 'granted' && ` · ${k('auth.valid', { from: date(a.validFrom), to: date(a.validUntil) })}`}
              {a.expiree && ` · ${k('auth.expired')}`}
              {write && a.status === 'deposited' && !decision && (
                <Button type="button" variant="ghost" onClick={() => setDecision({ id: a.id, status: 'granted', decidedAt: '', titleRef: '', validFrom: '', validUntil: '' })}>{k('auth.decide')}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {decision && (
        <form onSubmit={decide} className="inv-line" data-micro-decision>
          <label>{fieldLabel(k('auth.decision'))}
            <select value={decision.status} onChange={(e) => setDecision({ ...decision, status: e.target.value })}>
              <option value="granted">{k('auth.statuses.granted')}</option>
              <option value="refused">{k('auth.statuses.refused')}</option>
            </select>
          </label>
          <label>{fieldLabel(k('auth.decidedAt'))}<DateInput required value={decision.decidedAt} onChange={(e) => setDecision({ ...decision, decidedAt: e.target.value })} /></label>
          <label>{fieldLabel(opt(k('auth.titleRef'), decision.status !== 'granted'))}<input value={decision.titleRef} maxLength={60} onChange={(e) => setDecision({ ...decision, titleRef: e.target.value })} /></label>
          {decision.status === 'granted' && (
            <>
              <label>{fieldLabel(k('auth.validFrom'))}<DateInput required value={decision.validFrom} onChange={(e) => setDecision({ ...decision, validFrom: e.target.value })} /></label>
              <label>{fieldLabel(k('auth.validUntil'))}<DateInput required value={decision.validUntil} onChange={(e) => setDecision({ ...decision, validUntil: e.target.value })} /></label>
            </>
          )}
          <Button type="submit">{k('save')}</Button>
          <Button type="button" variant="ghost" onClick={() => setDecision(null)}>{k('cancel')}</Button>
        </form>
      )}
      {write && (
        <form onSubmit={addDeposit} className="inv-line" data-micro-deposit>
          <label>{fieldLabel(k('auth.depositedAt'))}<DateInput required value={deposit.depositedAt} onChange={(e) => setDeposit({ ...deposit, depositedAt: e.target.value })} /></label>
          <label>{fieldLabel(opt(k('auth.receiptRef'), true))}<input value={deposit.receiptRef} maxLength={60} onChange={(e) => setDeposit({ ...deposit, receiptRef: e.target.value })} /></label>
          <Button type="submit">{k('auth.addDeposit')}</Button>
        </form>
      )}
      {feedback}
    </div>
  );
}

// MI-07: the BEA account — a contribution is the holder's own money, never a sale; a withdrawal goes to the cash.
function Account({ business, write, k }) {
  const { i18n } = useTranslation();
  const list = useApi('/fin/entreprise/micro-importation/compte');
  const { act, feedback } = useAct(k);
  const empty = { account: 'bea', kind: 'apport', currency: '', amount: '', rate: '', rateKind: 'achat', rateDate: '', rateSource: '', occurredAt: '', externalRef: '', note: '' };
  const [form, setForm] = useState(empty);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  const data = list.data;
  if (!data) return <p className="form-error">{k('error.generic')}</p>;
  const currency = form.currency || data.compte.devise || business.currency;
  const set = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    const amount = toMinorUnits(form.amount, currency);
    const rate = form.rate.trim() ? Number(form.rate.replace(',', '.')) : null;
    const body = { account: form.account, kind: form.kind, currency: currency.toUpperCase(), amount, occurredAt: form.occurredAt, externalRef: form.externalRef.trim(), ...(rate ? { rate, rateKind: form.rateKind, rateDate: form.rateDate, rateSource: form.rateSource.trim() } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) };
    return act(() => api.post('/fin/entreprise/micro-importation/compte', body), () => { setForm(empty); list.reload(); });
  };
  const balances = (account) => data.soldes.filter((b) => b.compte === account).map((b) => formatMoney(i18n.language, b.solde, b.devise)).join(' · ') || '—';
  return (
    <div>
      <p className="inv-muted">{data.compte.ouvert ? k('account.opened', { ref: data.compte.reference, currency: data.compte.devise ?? '—' }) : k('account.missing')}</p>
      <ul className="business-kpis">
        <li data-micro-balance="bea">{k('account.accounts.bea')} : {balances('bea')}</li>
        <li data-micro-balance="caisse">{k('account.accounts.caisse')} : {balances('caisse')}</li>
      </ul>
      <p className="inv-muted">{k('account.ownMoney')}</p>
      {data.mouvements.length > 0 && (
        <ul className="trade-pieces">
          {data.mouvements.map((m) => (
            <li key={m.id} data-micro-move={m.kind}>
              {formatDate(i18n.language, m.occurredAt)} · {k(`account.accounts.${m.account}`)} · {k(`account.kinds.${m.kind}`)} · {formatMoney(i18n.language, m.amount, m.currency)} · {m.externalRef}
              {m.rate ? ` · ${k('account.rateLine', { rate: m.rate, kind: k(`account.rateKinds.${m.rateKind}`), date: formatDate(i18n.language, m.rateDate), source: m.rateSource })}` : ''}
            </li>
          ))}
        </ul>
      )}
      {write && (
        <form onSubmit={submit} className="inv-line" data-micro-move-form>
          <label>{fieldLabel(k('account.account'))}
            <select value={form.account} onChange={set('account')}>{['bea', 'caisse'].map((a) => <option key={a} value={a}>{k(`account.accounts.${a}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('account.kind'))}
            <select value={form.kind} onChange={set('kind')}>{['apport', 'retrait', 'paiement', 'frais'].map((a) => <option key={a} value={a}>{k(`account.kinds.${a}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('account.currency'))}<input value={form.currency} placeholder={data.compte.devise ?? business.currency} maxLength={3} onChange={set('currency')} /></label>
          <label>{fieldLabel(k('account.amount'))}<input required inputMode="decimal" value={form.amount} onChange={set('amount')} /></label>
          <label>{fieldLabel(k('account.date'))}<DateInput required value={form.occurredAt} onChange={set('occurredAt')} /></label>
          <label>{fieldLabel(k('account.reference'))}<input required value={form.externalRef} maxLength={80} onChange={set('externalRef')} /></label>
          <label>{fieldLabel(opt(k('account.rate'), true))}<input inputMode="decimal" value={form.rate} onChange={set('rate')} /></label>
          {form.rate.trim() && (
            <>
              <label>{fieldLabel(k('account.rateKind'))}
                <select value={form.rateKind} onChange={set('rateKind')}>{['achat', 'controle', 'douane'].map((a) => <option key={a} value={a}>{k(`account.rateKinds.${a}`)}</option>)}</select>
              </label>
              <label>{fieldLabel(k('account.rateDate'))}<DateInput required value={form.rateDate} onChange={set('rateDate')} /></label>
              <label>{fieldLabel(k('account.rateSource'))}<input required value={form.rateSource} maxLength={120} onChange={set('rateSource')} /></label>
            </>
          )}
          <label>{fieldLabel(opt(k('account.note'), true))}<input value={form.note} maxLength={300} onChange={set('note')} /></label>
          <Button type="submit">{k('account.add')}</Button>
        </form>
      )}
      {feedback}
    </div>
  );
}

// 31/12 (the client's sheet « Lots »): the landed cost of each lot = purchase + duties + shared costs + direct costs.
// The duties of a trip and its shared costs are shared across its lots by purchase value (or quantity), the last lot
// taking the rounding difference. The IFU and the indirect costs never enter a lot: they only help price it.
function LotsAndPrices({ business, write, k }) {
  const { i18n } = useTranslation();
  const stock = useApi('/fin/entreprise/stock');
  const { act, feedback } = useAct(k);
  const [detail, setDetail] = useState(null);
  const emptyCost = { lotId: '', kind: 'duty', label: '', amount: '', proofRef: '' };
  const emptyShare = { nature: 'duty', label: '', amount: '', cle: 'valeur', proofRef: '', lotIds: [] };
  const [cost, setCost] = useState(emptyCost);
  const [share, setShare] = useState(emptyShare);
  const [price, setPrice] = useState({ cout: '', taux: '', prix: '' });
  const [priced, setPriced] = useState(null);
  if (stock.status === 'loading' && !stock.data) return <LoadingState />;
  if (!stock.data) return <p className="form-error">{k('error.generic')}</p>;
  const currency = business.currency;
  const money = (v) => (v === null || v === undefined ? k('notComputed') : formatMoney(i18n.language, v, currency));
  const lots = (stock.data.articles ?? []).flatMap((a) => (a.lots ?? []).map((lot) => ({ ...lot, article: a.name, unit: a.unit })));
  const open = (lotId) => act(() => api.get(`/fin/entreprise/stock/lots/${lotId}/historique`), (r) => setDetail(r), 'lots.loaded');
  const after = (lotId) => { stock.reload(); if (detail && (!lotId || detail.lot.id === lotId)) open(detail.lot.id); };
  const addCost = (e) => {
    e.preventDefault();
    const body = { kind: cost.kind, label: cost.label.trim(), amount: toMinorUnits(cost.amount, currency), ...(cost.proofRef.trim() ? { proofRef: cost.proofRef.trim() } : {}) };
    return act(() => api.post(`/fin/entreprise/stock/lots/${cost.lotId}/couts`, body), () => { setCost(emptyCost); after(cost.lotId); });
  };
  const toggle = (id) => setShare((p) => ({ ...p, lotIds: p.lotIds.includes(id) ? p.lotIds.filter((x) => x !== id) : [...p.lotIds, id] }));
  const addShare = (e) => {
    e.preventDefault();
    const body = { nature: share.nature, label: share.label.trim(), amount: toMinorUnits(share.amount, currency), cle: share.cle, lotIds: share.lotIds, ...(share.proofRef.trim() ? { proofRef: share.proofRef.trim() } : {}) };
    return act(() => api.post('/fin/entreprise/stock/frais-communs', body), () => { setShare(emptyShare); after(null); }, 'lots.shared');
  };
  const simulate = (e) => {
    e.preventDefault();
    const prix = price.prix.trim() ? toMinorUnits(price.prix, currency) : null;
    const body = { cout: toMinorUnits(price.cout, currency), taux: Number(String(price.taux).replace(',', '.')) / 100, ...(prix !== null ? { prix } : {}) };
    return act(() => api.post('/fin/entreprise/stock/prix-conseille', body), (r) => setPriced(r), 'lots.priced');
  };
  const c = detail?.coutRendu;
  return (
    <div data-micro-lots-section>
      <p className="inv-muted">{k('lots.intro')}</p>
      {lots.length === 0 ? (
        <p className="inv-muted" data-micro-lots-empty>{k('lots.empty')}</p>
      ) : (
        <div className="table-scroll">
          <table className="business-table" data-micro-lots-table>
            <thead><tr><th>{k('lots.lot')}</th><th>{k('lots.article')}</th><th>{k('lots.received')}</th><th>{k('lots.remaining')}</th><th>{k('lots.total')}</th><th>{k('lots.unitCost')}</th><th /></tr></thead>
            <tbody>
              {lots.map((lot) => (
                <tr key={lot.id} data-micro-lot={lot.id}>
                  <td>{lot.lotRef ?? '—'}</td>
                  <td>{lot.article}</td>
                  <td>{lot.received}</td>
                  <td>{lot.remaining}</td>
                  <td>{money(lot.totalCost)}</td>
                  <td>{money(lot.unitCost)}</td>
                  <td><Button type="button" variant="ghost" onClick={() => open(lot.id)}>{k('lots.open')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {c && (
        <div className="trade-file-detail" data-micro-lot-detail={detail.lot.id}>
          <h4>{k('lots.detailTitle', { lot: detail.lot.reference ?? '—', article: detail.lot.article?.name ?? '' })}</h4>
          <ul className="business-kpis">
            <li data-lot-part="achat">{k('lots.parts.achat')} : {money(c.achat)}</li>
            <li data-lot-part="droits">{k('lots.parts.droits')} : {money(c.droits)}</li>
            <li data-lot-part="communs">{k('lots.parts.communs')} : {money(c.fraisCommuns)}</li>
            <li data-lot-part="directs">{k('lots.parts.directs')} : {money(c.fraisDirects)}</li>
            <li data-lot-part="total"><strong>{k('lots.parts.total')} : {money(c.total)}</strong></li>
            <li data-lot-part="unitaire">{k('lots.parts.unitaire')} : {c.unitaire === null ? k('notComputed') : formatMoney(i18n.language, Math.round(c.unitaire), currency)}</li>
          </ul>
          {c.lignes.length > 0 && (
            <ul className="trade-pieces">
              {c.lignes.map((l) => (
                <li key={l.id}>{k(`lots.kinds.${l.nature}`)} · {l.libelle} · {money(l.montant)}{l.aJustifier ? ` · ${k('lots.toProve')}` : ''}</li>
              ))}
            </ul>
          )}
          <p className="inv-muted">{k('lots.ifuApart')}</p>
        </div>
      )}
      {write && lots.length > 0 && (
        <>
          <h4>{k('lots.addTitle')}</h4>
          <form onSubmit={addCost} className="inv-line" data-micro-lot-cost-form>
            <label>{fieldLabel(k('lots.lot'))}
              <select required value={cost.lotId} onChange={(e) => setCost((p) => ({ ...p, lotId: e.target.value }))}>
                <option value="">{k('lots.choose')}</option>
                {lots.map((lot) => <option key={lot.id} value={lot.id}>{`${lot.lotRef ?? '—'} · ${lot.article}`}</option>)}
              </select>
            </label>
            <label>{fieldLabel(k('lots.kind'))}
              <select value={cost.kind} onChange={(e) => setCost((p) => ({ ...p, kind: e.target.value }))}>{['duty', 'direct'].map((x) => <option key={x} value={x}>{k(`lots.kinds.${x}`)}</option>)}</select>
            </label>
            <label>{fieldLabel(k('lots.label'))}<input required maxLength={160} value={cost.label} onChange={(e) => setCost((p) => ({ ...p, label: e.target.value }))} /></label>
            <label>{fieldLabel(k('lots.amount'))}<input required inputMode="decimal" value={cost.amount} onChange={(e) => setCost((p) => ({ ...p, amount: e.target.value }))} /></label>
            <label>{fieldLabel(opt(k('lots.proof'), true))}<input maxLength={120} value={cost.proofRef} onChange={(e) => setCost((p) => ({ ...p, proofRef: e.target.value }))} /></label>
            <Button type="submit">{k('lots.add')}</Button>
          </form>
          <h4>{k('lots.shareTitle')}</h4>
          <p className="inv-muted">{k('lots.shareIntro')}</p>
          <form onSubmit={addShare} data-micro-share-form>
            <div className="inv-line">
              <label>{fieldLabel(k('lots.nature'))}
                <select value={share.nature} onChange={(e) => setShare((p) => ({ ...p, nature: e.target.value }))}>{['duty', 'common'].map((x) => <option key={x} value={x}>{k(`lots.kinds.${x}`)}</option>)}</select>
              </label>
              <label>{fieldLabel(k('lots.label'))}<input required maxLength={160} value={share.label} onChange={(e) => setShare((p) => ({ ...p, label: e.target.value }))} /></label>
              <label>{fieldLabel(k('lots.amount'))}<input required inputMode="decimal" value={share.amount} onChange={(e) => setShare((p) => ({ ...p, amount: e.target.value }))} /></label>
              <label>{fieldLabel(k('lots.key'))}
                <select value={share.cle} onChange={(e) => setShare((p) => ({ ...p, cle: e.target.value }))}>{['valeur', 'quantite'].map((x) => <option key={x} value={x}>{k(`lots.keys.${x}`)}</option>)}</select>
              </label>
              <label>{fieldLabel(opt(k('lots.proof'), true))}<input maxLength={120} value={share.proofRef} onChange={(e) => setShare((p) => ({ ...p, proofRef: e.target.value }))} /></label>
            </div>
            <fieldset className="trade-pieces">
              <legend>{k('lots.whichLots')}</legend>
              {lots.map((lot) => (
                <label key={lot.id} className="checkbox-row">
                  <input type="checkbox" checked={share.lotIds.includes(lot.id)} onChange={() => toggle(lot.id)} />
                  {`${lot.lotRef ?? '—'} · ${lot.article} · ${money(lot.totalCost)}`}
                </label>
              ))}
            </fieldset>
            <Button type="submit" disabled={share.lotIds.length === 0}>{k('lots.share')}</Button>
          </form>
        </>
      )}
      <h4>{k('lots.priceTitle')}</h4>
      <form onSubmit={simulate} className="inv-line" data-micro-price-form>
        <label>{fieldLabel(k('lots.priceCost'))}<input required inputMode="decimal" value={price.cout} onChange={(e) => setPrice((p) => ({ ...p, cout: e.target.value }))} /></label>
        <label>{fieldLabel(k('lots.priceRate'))}<input required inputMode="decimal" value={price.taux} onChange={(e) => setPrice((p) => ({ ...p, taux: e.target.value }))} /></label>
        <label>{fieldLabel(opt(k('lots.priceReal'), true))}<input inputMode="decimal" value={price.prix} onChange={(e) => setPrice((p) => ({ ...p, prix: e.target.value }))} /></label>
        <Button type="submit">{k('lots.priceRun')}</Button>
      </form>
      {c && c.unitaire !== null && (
        <p className="inv-muted"><Button type="button" variant="ghost" onClick={() => setPrice((p) => ({ ...p, cout: String(fromMinorUnits(Math.round(c.unitaire), currency)) }))}>{k('lots.useUnitCost')}</Button></p>
      )}
      {priced && (
        <ul className="business-kpis" data-micro-price-result>
          <li data-price="conseille">{k('lots.advised')} : {money(priced.prixConseille)}</li>
          {priced.prixReel !== null && <li data-price="marge">{k('lots.realMargin', { amount: money(priced.marge), rate: priced.tauxReel === null ? '—' : `${Math.round(priced.tauxReel * 1000) / 10} %` })}</li>}
          {priced.margeNegative && <li className="business-document-warning">{k('lots.negative')}</li>}
        </ul>
      )}
      {priced && <p className="inv-muted">{k('lots.priceNote')}</p>}
      {feedback}
    </div>
  );
}

// MI-12: the yearly CASNOS — the flat amount or the general rate on the validated base; the notice's amount wins.
function Casnos({ business, write, k }) {
  const { i18n } = useTranslation();
  const list = useApi('/fin/entreprise/micro-importation/casnos');
  const { act, feedback } = useAct(k);
  const [form, setForm] = useState({ year: String(new Date().getFullYear()), option: 'forfait', base: '', noticeRef: '', noticeDue: '' });
  const [pay, setPay] = useState(null);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  const data = list.data;
  if (!data) return <p className="form-error">{k('error.generic')}</p>;
  const money = (v) => (v === null || v === undefined ? k('notComputed') : formatMoney(i18n.language, v, business.currency));
  const set = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  const save = (e) => {
    e.preventDefault();
    const body = { option: form.option, ...(form.base.trim() ? { base: toMinorUnits(form.base, business.currency, { allowZero: true }) } : {}), ...(form.noticeRef.trim() ? { noticeRef: form.noticeRef.trim() } : {}), ...(form.noticeDue.trim() ? { noticeDue: toMinorUnits(form.noticeDue, business.currency, { allowZero: true }) } : {}) };
    return act(() => api.put(`/fin/entreprise/micro-importation/casnos/${form.year}`, body), () => list.reload());
  };
  const addPayment = (e) => {
    e.preventDefault();
    return act(() => api.post(`/fin/entreprise/micro-importation/casnos/${pay.year}/paiements`, { amount: toMinorUnits(pay.amount, business.currency), paidAt: pay.paidAt, reference: pay.reference.trim() }), () => { setPay(null); list.reload(); });
  };
  return (
    <div>
      <p className="inv-muted">{k('casnos.intro', { flat: money(data.forfait), rate: Math.round(data.tauxRegimeGeneral * 100) })}</p>
      {data.annees.length > 0 && (
        <ul className="trade-pieces">
          {data.annees.map((y) => (
            <li key={y.year} data-micro-casnos-year={y.year}>
              <strong>{y.year}</strong> · {k(`casnos.options.${y.option}`)} · {k('casnos.due', { amount: money(y.du) })} ({k(`casnos.sources.${y.sourceDuMontant}`)}) · {k('casnos.paid', { amount: money(y.paye) })} · {k('casnos.left', { amount: money(y.reste) })}
              {write && !pay && <Button type="button" variant="ghost" onClick={() => setPay({ year: y.year, amount: '', paidAt: '', reference: '' })}>{k('casnos.addPayment')}</Button>}
            </li>
          ))}
        </ul>
      )}
      {pay && (
        <form onSubmit={addPayment} className="inv-line" data-micro-casnos-payment>
          <label>{fieldLabel(k('casnos.amount'))}<input required inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></label>
          <label>{fieldLabel(k('casnos.paidAt'))}<DateInput required value={pay.paidAt} onChange={(e) => setPay({ ...pay, paidAt: e.target.value })} /></label>
          <label>{fieldLabel(k('casnos.reference'))}<input required value={pay.reference} maxLength={60} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></label>
          <Button type="submit">{k('save')}</Button>
          <Button type="button" variant="ghost" onClick={() => setPay(null)}>{k('cancel')}</Button>
        </form>
      )}
      {write && (
        <form onSubmit={save} className="inv-line" data-micro-casnos-form>
          <label>{fieldLabel(k('casnos.year'))}<input required inputMode="numeric" pattern="\d{4}" value={form.year} onChange={set('year')} /></label>
          <label>{fieldLabel(k('casnos.option'))}
            <select value={form.option} onChange={set('option')}>{['forfait', 'general'].map((o) => <option key={o} value={o}>{k(`casnos.options.${o}`)}</option>)}</select>
          </label>
          {form.option === 'general' && <label>{fieldLabel(k('casnos.base'))}<input required inputMode="decimal" value={form.base} onChange={set('base')} /></label>}
          <label>{fieldLabel(opt(k('casnos.noticeRef'), true))}<input value={form.noticeRef} maxLength={60} onChange={set('noticeRef')} /></label>
          <label>{fieldLabel(opt(k('casnos.noticeDue'), true))}<input inputMode="decimal" value={form.noticeDue} onChange={set('noticeDue')} /></label>
          <Button type="submit">{k('save')}</Button>
        </form>
      )}
      {feedback}
    </div>
  );
}

// MI-29: the year of the holder — trips, unsold stock, what is owed, the customs paid, the CASNOS.
function YearReport({ business, k }) {
  const { i18n } = useTranslation();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const report = useApi(/^\d{4}$/.test(year) ? `/fin/entreprise/micro-importation/rapport/${year}` : null);
  const money = (v) => (v === null || v === undefined ? k('notComputed') : formatMoney(i18n.language, v, business.currency));
  const data = report.data;
  return (
    <div data-micro-year-report>
      <label>{fieldLabel(k('year.year'))}<input inputMode="numeric" pattern="\d{4}" value={year} onChange={(e) => setYear(e.target.value)} /></label>
      {report.status === 'loading' && !data ? (
        <LoadingState />
      ) : data ? (
        <ul className="business-kpis">
          <li>{k('year.trips', { count: data.voyages.length })}</li>
          <li>{k('board.stock')} : {money(data.invendus)}</li>
          <li>{k('board.receivables')} : {money(data.creances)}</li>
          <li>{k('board.payables')} : {money(data.dettes)}</li>
          <li>{k('year.customs')} : {money(data.douanePayee)}</li>
          <li>{k('casnos.title')} : {data.casnos ? `${money(data.casnos.du)} · ${k('casnos.paid', { amount: money(data.casnos.paye) })}` : k('year.noCasnos')}</li>
          <li>{k('year.carryOver')}</li>
        </ul>
      ) : null}
    </div>
  );
}

// MI-03 to MI-10: one trip — its dates, its goods, its prior declaration, its control rate, its conditions, its quota,
// and the customs: the estimate, then the official liquidation with its receipt.
export function MicroImportTrip({ op, write, currency }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`microImport.${key}`, options);
  const view = useApi(`/fin/entreprise/operations/${op.id}/voyage`);
  const { act, feedback } = useAct(k);
  const [form, setForm] = useState(null);
  const [customs, setCustoms] = useState(null);
  const [month, setMonth] = useState('');
  if (view.status === 'loading' && !view.data) return <LoadingState />;
  const data = view.data;
  if (!data) return <p className="form-error">{k('error.generic')}</p>;
  const trip = data.voyage;
  const money = (v, cur = currency) => (v === null || v === undefined ? k('notComputed') : formatMoney(i18n.language, v, cur));
  const date = (v) => (v ? formatDate(i18n.language, v) : '—');
  const base = `/fin/entreprise/operations/${op.id}`;
  const current = form ?? {
    departAt: day(trip.depart),
    returnAt: day(trip.retour),
    declarationRef: trip.declaration.reference ?? '',
    declarationAt: day(trip.declaration.date),
    controlRate: trip.cours.controle ?? '',
    controlRateDate: day(trip.cours.date),
    controlRateSource: trip.cours.source ?? '',
    goods: trip.marchandises.map(({ controle: _controle, ...g }) => ({ ...g, manufacturedAt: day(g.manufacturedAt), expiresAt: day(g.expiresAt), quantity: g.quantity ?? '' })),
  };
  const set = (field) => (e) => setForm({ ...current, [field]: e.target.value });
  const setGood = (i, field) => (e) => setForm({ ...current, goods: current.goods.map((g, j) => (j === i ? { ...g, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } : g)) });
  const saveTrip = (e) => {
    e.preventDefault();
    const rate = String(current.controlRate).trim() ? Number(String(current.controlRate).replace(',', '.')) : null;
    const body = {
      departAt: orNull(current.departAt),
      returnAt: orNull(current.returnAt),
      declarationRef: orNull(current.declarationRef.trim()),
      declarationAt: orNull(current.declarationAt),
      controlRate: rate,
      controlRateDate: orNull(current.controlRateDate),
      controlRateSource: orNull(current.controlRateSource.trim()),
      goods: current.goods.map((g) => ({
        ...(g.id ? { id: g.id } : {}),
        label: g.label.trim(),
        category: g.category,
        quantity: String(g.quantity).trim() ? Number(String(g.quantity).replace(',', '.')) : null,
        originCountry: g.originCountry ? g.originCountry.toUpperCase() : null,
        manufacturedAt: orNull(g.manufacturedAt),
        expiresAt: orNull(g.expiresAt),
        notPerishable: Boolean(g.notPerishable),
        notPerishableReason: g.notPerishable ? orNull((g.notPerishableReason ?? '').trim()) : null,
      })),
    };
    return act(() => api.put(`${base}/voyage`, body), (result) => { setForm(null); view.reload(); return result; }, 'trip.saved');
  };
  const confirm = () => act(() => api.post(`${base}/voyage/confirmer`, month ? { month } : {}), () => view.reload(), 'trip.confirmed');
  const customsForm = customs ?? {
    customsRef: data.douane.liquidation?.reference ?? '',
    customsValueOfficial: data.douane.liquidation?.valeurEnDouane !== undefined && data.douane.liquidation?.valeurEnDouane !== null ? String(fromMinorUnits(data.douane.liquidation.valeurEnDouane, currency)) : '',
    dutiesOfficial: data.douane.liquidation?.droits !== undefined && data.douane.liquidation?.droits !== null ? String(fromMinorUnits(data.douane.liquidation.droits, currency)) : '',
    ifuOfficial: data.douane.liquidation?.ifu !== undefined && data.douane.liquidation?.ifu !== null ? String(fromMinorUnits(data.douane.liquidation.ifu, currency)) : '',
    customsReceiptRef: data.douane.liquidation?.quittance ?? '',
    clearedAt: day(data.douane.liquidation?.misALaConsommation),
    customsGapReason: data.douane.motifEcart ?? '',
  };
  const setC = (field) => (e) => setCustoms({ ...customsForm, [field]: e.target.value });
  const saveCustoms = (e) => {
    e.preventDefault();
    const amount = (v) => (String(v).trim() ? toMinorUnits(v, currency, { allowZero: true }) : null);
    const body = {
      customsRef: orNull(customsForm.customsRef.trim()),
      customsValueOfficial: amount(customsForm.customsValueOfficial),
      dutiesOfficial: amount(customsForm.dutiesOfficial),
      ifuOfficial: amount(customsForm.ifuOfficial),
      customsReceiptRef: orNull(customsForm.customsReceiptRef.trim()),
      clearedAt: orNull(customsForm.clearedAt),
      customsGapReason: orNull(customsForm.customsGapReason.trim()),
    };
    return act(() => api.put(`${base}/douane`, body), () => { setCustoms(null); view.reload(); }, 'customs.saved');
  };
  const estimate = data.douane.estimation;
  return (
    <div className="trade-file" data-micro-trip={op.reference}>
      <h3 className="pilot-subtitle">{k('trip.title')}</h3>
      <p className="inv-muted" data-micro-trip-state={trip.confirme ? 'confirmed' : 'draft'}>
        {trip.confirme ? k('trip.isConfirmed', { rank: trip.rang, month: trip.mois, date: date(trip.confirmeLe) }) : k('trip.notConfirmed', { rank: trip.rangPrevu ?? '—' })}
      </p>

      <h4>{k('trip.conditions')}</h4>
      <ul className="trade-pieces" data-micro-conditions>
        {data.conditions.map((c) => (
          <li key={c.cle} className={`trade-piece-${c.etat}`} data-micro-condition={c.cle} data-micro-condition-state={c.etat}>
            <span>{k(`conditions.${c.cle}`)}{c.requis ? '' : ` (${k('trip.optional')})`}</span>
            <span className="business-document-state">{STATES.includes(c.etat) ? k(`states.${c.etat}`) : c.etat}{c.motif ? ` · ${k(`motifs.${c.motif}`)}` : ''}</span>
          </li>
        ))}
      </ul>

      <p className="inv-muted" data-micro-quota>
        {data.plafond.utilise === null
          ? k('trip.quotaUnknown', { max: money(data.plafond.plafond) })
          : k(data.plafond.depasse ? 'trip.quotaOver' : 'trip.quota', { used: money(data.plafond.utilise), max: money(data.plafond.plafond), left: money(data.plafond.disponible), over: money(data.plafond.depassement) })}
      </p>

      <form onSubmit={saveTrip} className="inv-line" data-micro-trip-form>
        <label>{fieldLabel(k('trip.departAt'))}<DateInput value={current.departAt} onChange={set('departAt')} disabled={!write} /></label>
        <label>{fieldLabel(k('trip.returnAt'))}<DateInput value={current.returnAt} onChange={set('returnAt')} disabled={!write} /></label>
        <label>{fieldLabel(k('trip.declarationRef'))}<input value={current.declarationRef} maxLength={60} onChange={set('declarationRef')} disabled={!write} /></label>
        <label>{fieldLabel(k('trip.declarationAt'))}<DateInput value={current.declarationAt} onChange={set('declarationAt')} disabled={!write} /></label>
        <label>{fieldLabel(k('trip.controlRate'))}<input inputMode="decimal" value={current.controlRate} onChange={set('controlRate')} disabled={!write} /></label>
        <label>{fieldLabel(opt(k('trip.controlRateDate'), !String(current.controlRate).trim()))}<DateInput value={current.controlRateDate} onChange={set('controlRateDate')} disabled={!write} /></label>
        <label>{fieldLabel(opt(k('trip.controlRateSource'), !String(current.controlRate).trim()))}<input value={current.controlRateSource} maxLength={120} onChange={set('controlRateSource')} disabled={!write} /></label>

        <h4>{k('goods.title')}</h4>
        {current.goods.length === 0 && <p className="business-empty">{k('goods.none')}</p>}
        {current.goods.map((g, i) => (
          <fieldset key={g.id ?? `new-${i}`} className="inv-line" data-micro-good={i}>
            <label>{fieldLabel(k('goods.label'))}<input required value={g.label} maxLength={160} onChange={setGood(i, 'label')} disabled={!write} /></label>
            <label>{fieldLabel(k('goods.category'))}
              <select value={g.category} onChange={setGood(i, 'category')} disabled={!write}>
                {['courant', 'incertain', 'pharmaceutique', 'prohibe', 'sensible', 'equipement_sensible', 'autorisation_speciale', 'ordre_public'].map((c) => <option key={c} value={c}>{k(`goods.categories.${c}`)}</option>)}
              </select>
            </label>
            <label>{fieldLabel(opt(k('goods.quantity'), true))}<input inputMode="decimal" value={g.quantity} onChange={setGood(i, 'quantity')} disabled={!write} /></label>
            <label>{fieldLabel(opt(k('goods.origin'), true))}<input value={g.originCountry ?? ''} maxLength={2} onChange={setGood(i, 'originCountry')} disabled={!write} /></label>
            <label><input type="checkbox" checked={Boolean(g.notPerishable)} onChange={setGood(i, 'notPerishable')} disabled={!write} /> {k('goods.notPerishable')}</label>
            {g.notPerishable ? (
              <label>{fieldLabel(k('goods.notPerishableReason'))}<input required value={g.notPerishableReason ?? ''} maxLength={200} onChange={setGood(i, 'notPerishableReason')} disabled={!write} /></label>
            ) : (
              <>
                <label>{fieldLabel(k('goods.manufacturedAt'))}<DateInput value={g.manufacturedAt} onChange={setGood(i, 'manufacturedAt')} disabled={!write} /></label>
                <label>{fieldLabel(k('goods.expiresAt'))}<DateInput value={g.expiresAt} onChange={setGood(i, 'expiresAt')} disabled={!write} /></label>
              </>
            )}
            {trip.marchandises[i]?.controle && (
              <p className={trip.marchandises[i].controle.etat === 'conforme' ? 'inv-muted' : 'form-error'} data-micro-good-state={trip.marchandises[i].controle.etat}>
                {k(`states.${trip.marchandises[i].controle.etat}`)}{trip.marchandises[i].controle.raison ? ` · ${k(`motifs.${trip.marchandises[i].controle.raison}`)}` : ''}
              </p>
            )}
            {write && <Button type="button" variant="ghost" onClick={() => setForm({ ...current, goods: current.goods.filter((_, j) => j !== i) })}>{k('goods.remove')}</Button>}
          </fieldset>
        ))}
        {write && <Button type="button" variant="ghost" onClick={() => setForm({ ...current, goods: [...current.goods, { label: '', category: 'courant', quantity: '', originCountry: '', manufacturedAt: '', expiresAt: '', notPerishable: false, notPerishableReason: '' }] })}>{k('goods.add')}</Button>}
        {write && <Button type="submit">{k('trip.save')}</Button>}
      </form>

      {write && !trip.confirme && (
        <div className="inv-line" data-micro-confirm>
          {trip.chevauche && (
            <label>{fieldLabel(k('trip.month'))}<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
          )}
          <Button type="button" onClick={confirm} disabled={!data.confirmable}>{k('trip.confirm')}</Button>
          {!data.confirmable && <p className="inv-muted">{k('trip.blocked', { list: data.bloquantes.map((c) => k(`conditions.${c}`)).join(', ') })}</p>}
        </div>
      )}

      <h4>{k('customs.title')}</h4>
      {estimate ? (
        <ul className="business-kpis" data-micro-customs-estimate>
          <li>{k('customs.value')} : {money(estimate.valeurEnDouane)}</li>
          <li>{k('customs.duties')} : {money(estimate.droits)}</li>
          <li>{k('customs.flatMargin')} : {money(estimate.majorationForfaitaire)}</li>
          <li>{k('customs.ifuBase')} : {money(estimate.assietteIfu)}</li>
          <li data-micro-ifu>{k('customs.ifu')} : {money(estimate.ifu)}</li>
          <li>{k('customs.vat')}</li>
          <li>{k('customs.total')} : {money(estimate.totalDouane)}</li>
        </ul>
      ) : (
        <p className="inv-muted">{k('customs.noEstimate', { list: (data.douane.coursManquants ?? []).join(', ') || '—' })}</p>
      )}
      {data.douane.ecart && <p className="form-error" data-micro-customs-gap>{k('customs.gap', { duties: money(data.douane.ecart.droits), ifu: money(data.douane.ecart.ifu) })}</p>}
      <p className="inv-muted">{k('customs.estimateOnly')}</p>
      {write && (
        <form onSubmit={saveCustoms} className="inv-line" data-micro-customs-form>
          <label>{fieldLabel(k('customs.ref'))}<input value={customsForm.customsRef} maxLength={60} onChange={setC('customsRef')} /></label>
          <label>{fieldLabel(k('customs.officialValue'))}<input inputMode="decimal" value={customsForm.customsValueOfficial} onChange={setC('customsValueOfficial')} /></label>
          <label>{fieldLabel(k('customs.officialDuties'))}<input inputMode="decimal" value={customsForm.dutiesOfficial} onChange={setC('dutiesOfficial')} /></label>
          <label>{fieldLabel(k('customs.officialIfu'))}<input inputMode="decimal" value={customsForm.ifuOfficial} onChange={setC('ifuOfficial')} /></label>
          <label>{fieldLabel(k('customs.receipt'))}<input value={customsForm.customsReceiptRef} maxLength={60} onChange={setC('customsReceiptRef')} /></label>
          <label>{fieldLabel(k('customs.clearedAt'))}<DateInput value={customsForm.clearedAt} onChange={setC('clearedAt')} /></label>
          <label>{fieldLabel(opt(k('customs.gapReason'), true))}<input value={customsForm.customsGapReason} maxLength={300} onChange={setC('customsGapReason')} /></label>
          <Button type="submit">{k('customs.save')}</Button>
        </form>
      )}
      {feedback}
    </div>
  );
}
