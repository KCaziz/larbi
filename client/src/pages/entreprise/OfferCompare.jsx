import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import { CurrencySelect } from '../../components/fincludia/BusinessFields.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt E2 (2026-12-22) — the comparators of the annex « CMP » that had no trace: the offers the person documents herself
// (payment solutions, financing, trainings, software, brokers, rates, pricing, channels, logistics) and FIFO against CMUP.
// Nothing comes from the application: the arithmetic is on what is typed; an offer with no dated source is not ranked; no advice.

const KINDS = ['payment', 'financing', 'training', 'invoicing', 'software', 'erp', 'crowdfunding', 'brokers', 'rates', 'pricing', 'acquisition', 'logistics'];
const today = () => new Date().toISOString().slice(0, 10);
const decimal = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')));
const whole = (raw) => (raw === undefined || raw === '' ? null : Math.round(Number(String(raw).replace(',', '.'))));

function Text({ id, label, value, onChange, required = false, type = 'text', hint }) {
  const { t } = useTranslation();
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)}
        {!required && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type={type} min={type === 'number' ? '0' : undefined} step={type === 'number' ? 'any' : undefined} value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required} />
      {hint && <small className="inv-muted">{hint}</small>}
    </label>
  );
}

export function OfferCompare({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.offers.${key}`, options);
  const [shared, setShared] = useState({ kind: 'payment', currency: business.currency, horizonMonths: '12' });
  const [offers, setOffers] = useState([{ label: '', sourceDate: today() }, { label: '', sourceDate: today() }]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const currency = shared.currency;
  const setShare = (key) => (value) => setShared((p) => ({ ...p, [key]: value }));
  const setOffer = (index, key) => (value) => setOffers((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const money = (v) => (v === null || v === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, v, currency));
  const minor = (raw) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, currency, { allowZero: true }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/offres', {
          kind: shared.kind,
          currency,
          horizonMonths: whole(shared.horizonMonths),
          units: decimal(shared.units),
          volumeAmount: minor(shared.volumeAmount),
          constraints: { maxPerMonth: minor(shared.maxPerMonth), maxSetup: minor(shared.maxSetup), maxCommitmentMonths: whole(shared.maxCommitmentMonths) },
          offers: offers.map((o) => ({
            label: o.label.trim(),
            setupCost: minor(o.setupCost),
            monthlyCost: minor(o.monthlyCost),
            unitCost: minor(o.unitCost),
            commissionRate: o.commissionRate === undefined || o.commissionRate === '' ? null : decimal(o.commissionRate) / 100,
            commitmentMonths: whole(o.commitmentMonths),
            source: o.source?.trim() || null,
            sourceDate: o.sourceDate || null,
          })),
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };

  const tag = (criterion, index) => (result?.meilleurs?.[criterion] ?? []).includes(index) && <span className="label-tag">{k(`best.${criterion}`)}</span>;
  return (
    <>
      <p className="business-blocked-intro">{k('intro')}</p>
      <form className="business-form" onSubmit={submit}>
        <div className="business-form-row">
          <label>
            {fieldLabel(k('kind'))}
            <select id="offer-kind" value={shared.kind} onChange={(e) => setShare('kind')(e.target.value)}>
              {KINDS.map((x) => (
                <option key={x} value={x}>
                  {k(`kinds.${x}`)}
                </option>
              ))}
            </select>
          </label>
          <CurrencySelect id="offer-currency" value={currency} onChange={setShare('currency')} />
          <Text id="offer-horizon" type="number" required label={k('horizon')} value={shared.horizonMonths} onChange={setShare('horizonMonths')} />
        </div>
        <div className="business-form-row">
          <Text id="offer-units" type="number" label={k('units')} value={shared.units} onChange={setShare('units')} hint={k('unitsHint')} />
          <Text id="offer-volume" type="number" label={k('volume', { currency })} value={shared.volumeAmount} onChange={setShare('volumeAmount')} hint={k('volumeHint')} />
        </div>
        {/* MES-0605: the person's own limits; each offer is checked against them. */}
        <div className="business-form-row">
          <Text id="offer-max-month" type="number" label={k('constraints.maxPerMonth', { currency })} value={shared.maxPerMonth} onChange={setShare('maxPerMonth')} hint={k('constraints.hint')} />
          <Text id="offer-max-setup" type="number" label={k('constraints.maxSetup', { currency })} value={shared.maxSetup} onChange={setShare('maxSetup')} />
          <Text id="offer-max-commitment" type="number" label={k('constraints.maxCommitmentMonths')} value={shared.maxCommitmentMonths} onChange={setShare('maxCommitmentMonths')} />
        </div>
        {offers.map((o, i) => (
          <fieldset key={i} className="trade-details">
            <legend>{k('offerN', { n: i + 1 })}</legend>
            <div className="business-form-row">
              <Text id={`offer-label-${i}`} required label={k('label')} value={o.label} onChange={setOffer(i, 'label')} />
              <Text id={`offer-setup-${i}`} type="number" label={k('setup', { currency })} value={o.setupCost} onChange={setOffer(i, 'setupCost')} />
              <Text id={`offer-monthly-${i}`} type="number" label={k('monthly', { currency })} value={o.monthlyCost} onChange={setOffer(i, 'monthlyCost')} />
            </div>
            <div className="business-form-row">
              <Text id={`offer-unit-${i}`} type="number" label={k('unit', { currency })} value={o.unitCost} onChange={setOffer(i, 'unitCost')} />
              <Text id={`offer-commission-${i}`} type="number" label={k('commission')} value={o.commissionRate} onChange={setOffer(i, 'commissionRate')} />
              <Text id={`offer-commitment-${i}`} type="number" label={k('commitment')} value={o.commitmentMonths} onChange={setOffer(i, 'commitmentMonths')} />
            </div>
            <div className="business-form-row">
              <Text id={`offer-source-${i}`} label={k('source')} value={o.source} onChange={setOffer(i, 'source')} hint={k('sourceHint')} />
              <Text id={`offer-date-${i}`} type="date" label={k('sourceDate')} value={o.sourceDate} onChange={setOffer(i, 'sourceDate')} />
            </div>
            {offers.length > 2 && (
              <Button type="button" variant="secondary" onClick={() => setOffers((rows) => rows.filter((_, j) => j !== i))}>
                <Trash2 size={14} aria-hidden="true" /> {k('remove')}
              </Button>
            )}
          </fieldset>
        ))}
        {offers.length < 4 && (
          <Button type="button" variant="secondary" onClick={() => setOffers((rows) => [...rows, { label: '', sourceDate: today() }])}>
            <Plus size={14} aria-hidden="true" /> {k('add')}
          </Button>
        )}
        <Button type="submit">{k('run')}</Button>
      </form>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {result && (
        <div id="offer-result" className="business-document-list">
          <table className="business-table">
            <thead>
              <tr>
                <th scope="col">{k('row.item')}</th>
                {result.offres.map((o) => (
                  <th scope="col" key={o.index}>
                    {o.libelle}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {['setup', 'recurring', 'units', 'commission', 'total', 'perMonth'].map((row) => (
                <tr key={row}>
                  <th scope="row">{k(`row.${row}`)}</th>
                  {result.offres.map((o) => (
                    <td key={o.index}>
                      {money(row === 'perMonth' ? o.cout.parMois : o.cout[row])}
                      {row === 'total' && tag('total', o.index)}
                      {row === 'setup' && tag('setup', o.index)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">{k('row.commitment')}</th>
                {result.offres.map((o) => (
                  <td key={o.index}>
                    {o.engagementMois === null ? t('fincludia.notComputed') : k('months', { count: o.engagementMois })}
                    {tag('engagement', o.index)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">{k('row.source')}</th>
                {result.offres.map((o) => (
                  <td key={o.index}>{o.source ? `${o.source} (${o.dateSource})` : k('noSource')}</td>
                ))}
              </tr>
              {result.compatibles !== null && (
                <tr id="offer-compatibility">
                  <th scope="row">{k('row.compatibility')}</th>
                  {result.offres.map((o) => (
                    <td key={o.index} data-compatibility={o.compatibilite?.etat}>
                      <strong>{k(`constraints.states.${o.compatibilite.etat}`)}</strong>
                      {o.compatibilite.controles
                        .filter((c) => c.etat !== 'respectee')
                        .map((c) => (
                          <small key={c.cle} className="inv-muted">
                            {' '}
                            · {k(`constraints.check.${c.etat}`, { item: k(`constraints.short.${c.cle}`) })}
                          </small>
                        ))}
                    </td>
                  ))}
                </tr>
              )}
              <tr>
                <th scope="row">{k('row.warnings')}</th>
                {result.offres.map((o) => (
                  <td key={o.index}>{o.avertissements.length === 0 ? '—' : o.avertissements.map((w) => k(`warnings.${w}`)).join(' · ')}</td>
                ))}
              </tr>
            </tbody>
          </table>
          <h3>{k('toCheck')}</h3>
          <ul>
            {result.aVerifier.map((c) => (
              <li key={c}>{k(`checks.${c}`)}</li>
            ))}
          </ul>
          <p className="business-muted">{k('notAnOffer')}</p>
        </div>
      )}
    </>
  );
}

const blankMove = () => ({ type: 'in', quantity: '', unitCost: '' });

export function StockMethods({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.stockm.${key}`, options);
  const [currency, setCurrency] = useState(business.currency);
  const [opening, setOpening] = useState({ qty: '', cost: '' });
  const [moves, setMoves] = useState([blankMove(), { type: 'out', quantity: '', unitCost: '' }]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const money = (v) => (v === null || v === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, v, currency));
  const setMove = (index, key) => (value) => setMoves((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/methodes-stock', {
          currency,
          openingQty: decimal(opening.qty),
          openingUnitCost: opening.cost === '' ? null : toMinorUnits(opening.cost, currency, { allowZero: true }),
          movements: moves.map((m) => ({ type: m.type, quantity: decimal(m.quantity), ...(m.type === 'in' ? { unitCost: toMinorUnits(m.unitCost, currency, { allowZero: true }) } : {}) })),
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };
  return (
    <>
      <p className="business-blocked-intro">{k('intro')}</p>
      <form className="business-form" onSubmit={submit}>
        <div className="business-form-row">
          <CurrencySelect id="stockm-currency" value={currency} onChange={setCurrency} />
          <Text id="stockm-open-qty" type="number" label={k('openingQty')} value={opening.qty} onChange={(v) => setOpening((o) => ({ ...o, qty: v }))} />
          <Text id="stockm-open-cost" type="number" label={k('openingCost', { currency })} value={opening.cost} onChange={(v) => setOpening((o) => ({ ...o, cost: v }))} />
        </div>
        {moves.map((m, i) => (
          <div key={i} className="business-form-row">
            <label>
              {fieldLabel(k('moveType'))}
              <select id={`stockm-type-${i}`} value={m.type} onChange={(e) => setMove(i, 'type')(e.target.value)}>
                <option value="in">{k('in')}</option>
                <option value="out">{k('out')}</option>
              </select>
            </label>
            <Text id={`stockm-qty-${i}`} type="number" required label={k('quantity')} value={m.quantity} onChange={setMove(i, 'quantity')} />
            {m.type === 'in' && <Text id={`stockm-cost-${i}`} type="number" required label={k('unitCost', { currency })} value={m.unitCost} onChange={setMove(i, 'unitCost')} />}
            {moves.length > 1 && (
              <Button type="button" variant="secondary" aria-label={k('remove')} onClick={() => setMoves((rows) => rows.filter((_, j) => j !== i))}>
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        {moves.length < 40 && (
          <Button type="button" variant="secondary" onClick={() => setMoves((rows) => [...rows, blankMove()])}>
            <Plus size={14} aria-hidden="true" /> {k('add')}
          </Button>
        )}
        <Button type="submit">{k('run')}</Button>
      </form>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {result && (
        <div id="stockm-result" className="business-document-list">
          <table className="business-table">
            <thead>
              <tr>
                <th scope="col">{k('row.item')}</th>
                <th scope="col">FIFO</th>
                <th scope="col">CMUP</th>
                <th scope="col">{k('row.gap')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{k('row.average')}</th>
                <td>—</td>
                <td>{money(result.cmup.coutUnitaireMoyen)}</td>
                <td />
              </tr>
              <tr>
                <th scope="row">{k('row.cogs')}</th>
                <td>{money(result.fifo.coutVentes)}</td>
                <td>{money(result.cmup.coutVentes)}</td>
                <td>{money(result.ecart?.coutVentes)}</td>
              </tr>
              <tr>
                <th scope="row">{k('row.closingValue')}</th>
                <td>{money(result.fifo.stockFinalValeur)}</td>
                <td>{money(result.cmup.stockFinalValeur)}</td>
                <td>{money(result.ecart?.stockFinal)}</td>
              </tr>
              <tr>
                <th scope="row">{k('row.closingQty')}</th>
                <td>{result.fifo.stockFinalQuantite}</td>
                <td>{result.cmup.stockFinalQuantite}</td>
                <td />
              </tr>
            </tbody>
          </table>
          <p className="business-muted">{k('note')}</p>
        </div>
      )}
    </>
  );
}

// test.txt CMP-055 (2026-12-22) — « Stocks centralisés »: ways of holding the same stock, side by side, on what the person
// documents. A missing figure is « non calculé », never 0; nothing is stored; nothing is advice.
const LAYOUTS = ['central', 'perSite', 'supplierHeld', 'other'];
const blankLayout = (layout) => ({ label: '', layout, sites: layout === 'perSite' ? '3' : '1', sourceDate: today() });

export function StockLayouts({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.stocklay.${key}`, options);
  const [currency, setCurrency] = useState(business.currency);
  const [demand, setDemand] = useState('');
  const [rows, setRows] = useState([blankLayout('central'), blankLayout('perSite')]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const money = (v) => (v === null || v === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, v, currency));
  const setRow = (index, key) => (value) => setRows((list) => list.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const minor = (raw) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, currency, { allowZero: true }));
  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/stocks-centralises', {
          currency,
          annualDemand: decimal(demand),
          scenarios: rows.map((r) => ({
            label: r.label,
            layout: r.layout,
            sites: whole(r.sites),
            stockLevel: decimal(r.stockLevel),
            unitCost: minor(r.unitCost),
            holdingRate: r.holdingRate === undefined || r.holdingRate === '' ? null : decimal(r.holdingRate) / 100,
            leadTimeDays: decimal(r.leadTimeDays),
            suppliers: whole(r.suppliers),
            orderQuantity: decimal(r.orderQuantity),
            orderCost: minor(r.orderCost),
            transportPerOrder: minor(r.transportPerOrder),
            fixedAnnualCost: minor(r.fixedAnnualCost),
            source: r.source || null,
            sourceDate: r.source ? r.sourceDate || null : null,
          })),
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };
  const best = (criterion, index) => result?.meilleurs?.[criterion] === index && <span className="label-tag">{k(`best.${criterion}`)}</span>;
  return (
    <>
      <p className="business-blocked-intro">{k('intro')}</p>
      <form className="business-form" onSubmit={submit}>
        <div className="business-form-row">
          <CurrencySelect id="stocklay-currency" value={currency} onChange={setCurrency} />
          <Text id="stocklay-demand" type="number" required label={k('demand')} value={demand} onChange={setDemand} hint={k('demandHint')} />
        </div>
        {rows.map((r, i) => (
          <fieldset key={i} className="trade-details">
            <legend>{k('scenarioN', { n: i + 1 })}</legend>
            <div className="business-form-row">
              <Text id={`stocklay-label-${i}`} required label={k('label')} value={r.label} onChange={setRow(i, 'label')} />
              <label>
                {fieldLabel(k('layout'))}
                <select id={`stocklay-layout-${i}`} value={r.layout} onChange={(e) => setRow(i, 'layout')(e.target.value)}>
                  {LAYOUTS.map((x) => (
                    <option key={x} value={x}>
                      {k(`layouts.${x}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Text id={`stocklay-sites-${i}`} type="number" label={k('sites')} value={r.sites} onChange={setRow(i, 'sites')} />
            </div>
            <div className="business-form-row">
              <Text id={`stocklay-level-${i}`} type="number" required label={k('level')} value={r.stockLevel} onChange={setRow(i, 'stockLevel')} hint={k('levelHint')} />
              <Text id={`stocklay-unit-${i}`} type="number" required label={k('unitCost', { currency })} value={r.unitCost} onChange={setRow(i, 'unitCost')} />
              <Text id={`stocklay-holding-${i}`} type="number" label={k('holding')} value={r.holdingRate} onChange={setRow(i, 'holdingRate')} />
            </div>
            <div className="business-form-row">
              <Text id={`stocklay-lead-${i}`} type="number" required label={k('lead')} value={r.leadTimeDays} onChange={setRow(i, 'leadTimeDays')} />
              <Text id={`stocklay-suppliers-${i}`} type="number" label={k('suppliers')} value={r.suppliers} onChange={setRow(i, 'suppliers')} />
              <Text id={`stocklay-orderqty-${i}`} type="number" label={k('orderQty')} value={r.orderQuantity} onChange={setRow(i, 'orderQuantity')} />
            </div>
            <div className="business-form-row">
              <Text id={`stocklay-ordercost-${i}`} type="number" label={k('orderCost', { currency })} value={r.orderCost} onChange={setRow(i, 'orderCost')} />
              <Text id={`stocklay-transport-${i}`} type="number" label={k('transport', { currency })} value={r.transportPerOrder} onChange={setRow(i, 'transportPerOrder')} />
              <Text id={`stocklay-fixed-${i}`} type="number" label={k('fixed', { currency })} value={r.fixedAnnualCost} onChange={setRow(i, 'fixedAnnualCost')} />
            </div>
            <div className="business-form-row">
              <Text id={`stocklay-source-${i}`} label={k('source')} value={r.source} onChange={setRow(i, 'source')} hint={k('sourceHint')} />
              <Text id={`stocklay-date-${i}`} type="date" label={k('sourceDate')} value={r.sourceDate} onChange={setRow(i, 'sourceDate')} />
            </div>
            {rows.length > 2 && (
              <Button type="button" variant="secondary" onClick={() => setRows((list) => list.filter((_, j) => j !== i))}>
                <Trash2 size={14} aria-hidden="true" /> {k('remove')}
              </Button>
            )}
          </fieldset>
        ))}
        {rows.length < 4 && (
          <Button type="button" variant="secondary" onClick={() => setRows((list) => [...list, blankLayout('other')])}>
            <Plus size={14} aria-hidden="true" /> {k('add')}
          </Button>
        )}
        <Button type="submit">{k('run')}</Button>
      </form>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {result && !result.calculable && <p className="business-muted">{k('notCalculable')}</p>}
      {result?.calculable && (
        <div id="stocklay-result" className="business-document-list">
          <table className="business-table">
            <thead>
              <tr>
                <th scope="col">{k('row.item')}</th>
                {result.scenarios.map((s) => (
                  <th key={s.index} scope="col">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ['value', (s) => money(s.valeurStock)],
                ['holdingCost', (s) => money(s.coutPossession)],
                ['reorderCost', (s) => money(s.coutReappro)],
                ['fixedCost', (s) => money(s.coutFixe)],
                ['total', (s) => (
                  <>
                    {money(s.coutTotal)} {best('coutTotal', s.index)}
                  </>
                )],
                ['cover', (s) => (
                  <>
                    {s.couvertureJours === null ? t('fincludia.notComputed') : k('days', { count: s.couvertureJours })} {best('couverture', s.index)}
                  </>
                )],
                ['shortage', (s) => (
                  <>
                    {s.rupture === null ? t('fincludia.notComputed') : s.rupture ? k('shortageYes', { count: s.manque }) : k('shortageNo')} {best('manque', s.index)}
                  </>
                )],
                ['suppliers', (s) => s.fournisseurs ?? t('fincludia.notComputed')],
                ['risks', (s) => s.risques.map((x) => k(`risks.${x}`)).join(' · ')],
                ['checks', (s) => (s.avertissements.length ? s.avertissements.map((x) => k(`warnings.${x}`)).join(' · ') : '—')],
              ].map(([key, cell]) => (
                <tr key={key}>
                  <th scope="row">{k(`row.${key}`)}</th>
                  {result.scenarios.map((s) => (
                    <td key={s.index}>{cell(s)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="business-muted">{k('note')}</p>
        </div>
      )}
    </>
  );
}
