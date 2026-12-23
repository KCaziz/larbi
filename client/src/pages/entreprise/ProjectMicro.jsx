import { useTranslation } from 'react-i18next';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-J, GP02 (2026-12-23) — the micro-importer's project: the holder's file, the limit with its source, and the
// trips (budget, references, release proof, stock, closing). The figures come from the server, never recomputed here.

const toCents = (v) => (v === '' || v === null || v === undefined ? null : Math.round(Number(String(v).replace(',', '.')) * 100));
const toInt = (v) => (v === '' || v === null || v === undefined ? undefined : Math.max(0, Math.round(Number(v))));
const blank = (n) => ({ id: `V${n}`, destination: '', startAt: null, period: '', products: [], units: {} });

export default function ProjectMicro({ file, setFile, data, money }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.tradeProject.micro.${key}`, options);
  const micro = file.micro ?? {};
  const voyages = micro.voyages ?? [];
  const view = data.micro;
  const setMicro = (patch) => setFile((f) => ({ ...f, micro: { ...(f.micro ?? {}), ...patch } }));
  const setPart = (name, key, value) => setMicro({ [name]: { ...(micro[name] ?? {}), [key]: value === '' ? null : value } });
  const setVoyage = (id, patch) => setMicro({ voyages: voyages.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
  const text = (name, key, extra = {}) => (
    <label key={`${name}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input maxLength={300} value={micro[name]?.[key] ?? ''} onChange={(e) => setPart(name, key, e.target.value)} {...extra} />
    </label>
  );
  const vtext = (v, key, extra = {}) => (
    <label key={`${v.id}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input maxLength={300} value={v[key] ?? ''} onChange={(e) => setVoyage(v.id, { [key]: e.target.value === '' ? null : e.target.value })} {...extra} />
    </label>
  );
  const vmoney = (v, key) => (
    <label key={`${v.id}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input inputMode="decimal" value={v[key] === null || v[key] === undefined ? '' : v[key] / 100} onChange={(e) => setVoyage(v.id, { [key]: toCents(e.target.value) })} />
    </label>
  );
  const budget = (v, key, cents) => (
    <label key={`${v.id}.b.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input
        inputMode="decimal"
        value={v.budget?.[key] === undefined ? '' : cents ? v.budget[key] / 100 : v.budget[key]}
        onChange={(e) => {
          const next = { purchase: 0, fees: 0, units: 0, ...(v.budget ?? {}) };
          next[key] = (cents ? toCents(e.target.value) : toInt(e.target.value)) ?? 0;
          setVoyage(v.id, { budget: next });
        }}
      />
    </label>
  );
  const units = (v, key) => (
    <label key={`${v.id}.u.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input inputMode="numeric" value={v.units?.[key] ?? ''} onChange={(e) => setVoyage(v.id, { units: { ...(v.units ?? {}), [key]: toInt(e.target.value) } })} />
    </label>
  );
  const addProduct = (v) => setVoyage(v.id, { products: [...(v.products ?? []), { ref: `R${(v.products ?? []).length + 1}`, excluded: false }] });
  const el = view.eligibilite;
  const lim = view.limites;
  return (
    <>
      <h4>{k('holder')}</h4>
      <p className="inv-muted" data-eligibility={el.statut}>
        {el.statut === 'eligible' ? k('eligible') : k('blocked', { missing: el.manquants.map((m) => k(`field.${m}`)).join(', ') || '—' })}
        {el.expire && ` · ${k('expired')}`}
      </p>
      <div className="business-form-row">
        {text('holder', 'authorizationRef')}
        {text('holder', 'authorizationExpiresAt', { type: 'date' })}
        {text('holder', 'residence')}
        {text('holder', 'account')}
        {text('holder', 'activityType')}
      </div>
      <h4>{k('limit')}</h4>
      <p className="inv-muted" data-limit={lim.statut}>{k(`limitState.${lim.statut}`)}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(k('field.limitValue'))}
          <input inputMode="decimal" value={micro.limit?.value === null || micro.limit?.value === undefined ? '' : micro.limit.value / 100} onChange={(e) => setPart('limit', 'value', toCents(e.target.value))} />
        </label>
        {text('limit', 'source')}
        {text('limit', 'ruleVersion')}
      </div>
      <h4>{k('voyages')}</h4>
      {voyages.map((v) => {
        const shown = view.voyages.find((x) => x.id === v.id);
        return (
          <fieldset key={v.id} data-voyage={v.id}>
            <legend>{v.destination || v.id}</legend>
            <div className="business-form-row">
              {vtext(v, 'destination')}
              {vtext(v, 'startAt', { type: 'date' })}
              {vtext(v, 'endAt', { type: 'date' })}
              {vtext(v, 'period')}
              {vmoney(v, 'valueDeclared')}
              {budget(v, 'purchase', true)}
              {budget(v, 'fees', true)}
              {budget(v, 'units', false)}
            </div>
            {shown && (
              <p className="inv-muted">
                {k('landed', { total: money(shown.budget.coutRendu), unit: money(shown.budget.parUnite) })}
                {shown.produits.commandeBloquee && <strong> · {k('orderBlocked', { refs: shown.produits.exclus.join(', ') })}</strong>}
              </p>
            )}
            {(v.products ?? []).map((p, i) => (
              <div className="business-form-row" key={`${v.id}.p${i}`}>
                <label>
                  {fieldLabel(k('field.ref'))}
                  <input maxLength={60} value={p.ref} onChange={(e) => setVoyage(v.id, { products: v.products.map((x, j) => (j === i ? { ...x, ref: e.target.value } : x)) })} />
                </label>
                <label>
                  <input type="checkbox" checked={Boolean(p.excluded)} onChange={(e) => setVoyage(v.id, { products: v.products.map((x, j) => (j === i ? { ...x, excluded: e.target.checked } : x)) })} /> {k('field.excluded')}
                </label>
              </div>
            ))}
            <Button type="button" variant="ghost" onClick={() => addProduct(v)}>{k('addProduct')}</Button>
            <div className="business-form-row">
              {vtext(v, 'releaseProof')}
              {units(v, 'received')}
              {units(v, 'sold')}
              {units(v, 'returned')}
              {units(v, 'lost')}
              {vtext(v, 'closedAt', { type: 'date' })}
            </div>
            {shown && (
              <p className="inv-muted" data-stock={shown.stock.statut}>
                {k(`stockState.${shown.stock.statut}`)}
                {shown.stock.restantes !== null && ` · ${k('remaining', { count: shown.stock.restantes, rate: shown.stock.tauxVendu ?? '—' })}`}
                {shown.cloture.cloture && shown.cloture.suiviProlonge && ` · ${k('followUp', { count: shown.cloture.invendus })}`}
              </p>
            )}
            <div className="business-form-row">
              {['invoiceRef', 'paymentRef', 'declarationRef'].map((key) => (
                <label key={`${v.id}.c.${key}`}>
                  {fieldLabel(k(`field.${key}`))}
                  <input maxLength={300} value={v.customs?.[key] ?? ''} onChange={(e) => setVoyage(v.id, { customs: { ...(v.customs ?? {}), [key]: e.target.value === '' ? null : e.target.value } })} />
                </label>
              ))}
            </div>
            <div className="business-form-row">
              {['revenueNet', 'collected', 'otherFees', 'plannedUnitPrice'].map((key) => (
                <label key={`${v.id}.s.${key}`}>
                  {fieldLabel(k(`field.${key}`))}
                  <input type="number" min="0" step="0.01" value={v.sales?.[key] == null ? '' : v.sales[key] / 100} onChange={(e) => setVoyage(v.id, { sales: { ...(v.sales ?? {}), [key]: toCents(e.target.value) } })} />
                </label>
              ))}
            </div>
            {shown && (
              <p className="inv-muted" data-lot-margin={v.id}>
                {shown.douane.complet ? k('customsComplete') : k('customsMissing', { pieces: shown.douane.manquants.map((x) => k(`field.${x}`)).join(', ') })}
                {' · '}
                {shown.marge.realise === null ? k('marginMissing') : k('margin', { amount: money(shown.marge.realise), rate: shown.marge.taux === null ? '—' : Math.round(shown.marge.taux * 1000) / 10 })}
                {shown.marge.prevision !== null && ` · ${k('marginPlanned', { amount: money(shown.marge.prevision) })}`}
                {shown.cloture.obligationsOuvertes.length > 0 && ` · ${k('openItems', { items: shown.cloture.obligationsOuvertes.map((x) => k(`open.${x}`)).join(', ') })}`}
              </p>
            )}
            <Button type="button" variant="secondary" onClick={() => setMicro({ voyages: voyages.filter((x) => x.id !== v.id) })}>{k('remove')}</Button>
          </fieldset>
        );
      })}
      <Button type="button" variant="secondary" onClick={() => setMicro({ voyages: [...voyages, blank(voyages.length + 1)] })}>{k('addVoyage')}</Button>
    </>
  );
}
