import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileSpreadsheet } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt C1 / C2 (2026-12-16, the client: « les états financiers aussi »): the liberal profession, the
// auto-entrepreneur, the micro-enterprise and the micro-importer keep a cash accounting, not the full SCF. Their
// statements are the models of the arrêté du 26 juillet 2008, annexe 2: PE01 / PE02 (situation de fin d'exercice),
// PE03 (compte de résultat simplifié) and PE04 (variation de trésorerie), computed by the server from the invoices
// already recorded and a closing inventory entered here once a year (GET / PUT /fin/entreprise/etats-petites-entites).

const ROW_CLASS = { total: 'ledger-total' };
// The figures of the closing inventory; those that may be negative.
const GROUPS = [
  ['treasury', ['caisseOuverture', 'banqueOuverture', 'caisseCloture', 'banqueCloture']],
  ['activity', ['autresRecettes', 'autresDepenses']],
  ['inventory', ['stocksOuverture', 'stocksCloture', 'immobilisationsCloture', 'dotations', 'plusMoinsValues', 'empruntsCloture', 'correctionsEmprunts']],
  ['holder', ['apportsNets', 'autresMouvements']],
];
const SIGNED = new Set(['banqueOuverture', 'banqueCloture', 'plusMoinsValues', 'correctionsEmprunts', 'apportsNets', 'autresMouvements']);

function toCents(text, currency, signed) {
  const raw = String(text ?? '').trim();
  if (raw === '') return undefined;
  const negative = signed && /^[-−]/.test(raw);
  const value = toMinorUnits(negative ? raw.slice(1) : raw, currency, { allowZero: true });
  if (value === null) return null;
  return negative ? -value : value;
}
const toText = (cents, currency) => (Number.isFinite(cents) ? `${cents < 0 ? '-' : ''}${fromMinorUnits(Math.abs(cents), currency)}` : '');

export function SmallEntityStatements({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const thisYear = new Date().getUTCFullYear();
  const [year, setYear] = useState(thisYear - 1);
  const res = useApi(`/fin/entreprise/etats-petites-entites?year=${year}`);
  const s = res.data;
  const k = (key, values) => t(`business.smallEntity.${key}`, values);
  const money = (v) => (v === null || v === undefined ? '' : formatAmount(i18n.language, v, business.currency));
  const years = Array.from({ length: 6 }, (_, i) => thisYear - i);

  function exportCsv() {
    const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;
    const num = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2).replace('.', ','));
    const lines = [[business.name], [k('year'), s.annee], [k('source', { source: s.source })], []];
    const block = (title, rows, group) => {
      lines.push([title, k('amount')]);
      for (const l of rows) lines.push([k(`${group}.${l.cle}`), num(l.montant)]);
      lines.push([]);
    };
    block(k('pe01'), [...s.situationMinimale.actif, { cle: 'totalActif', montant: s.situationMinimale.totalActif }, ...s.situationMinimale.passif, { cle: 'totalPassif', montant: s.situationMinimale.totalPassif }], 'lines');
    block(k('pe02'), [...s.situation.actif, { cle: 'totalActif', montant: s.situation.totalActif }, ...s.situation.passif, { cle: 'totalPassif', montant: s.situation.totalPassif }], 'lines');
    block(k('pe03'), s.compteResultat, 'lines');
    block(k('pe04'), s.variationTresorerie, 'lines');
    const csv = `﻿${lines.map((line) => line.map(quote).join(';')).join('\r\n')}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `fincludia-etats-petites-entites-${s.annee}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const table = (id, rows) => (
    <table className="ledger-table ledger-official" id={id}>
      <caption>{k(id.slice('small-'.length))}</caption>
      <thead>
        <tr>
          <th scope="col">{k('heading')}</th>
          <th scope="col">{k('amount')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.cle} className={ROW_CLASS[l.nature] ?? ''} data-key={l.cle}>
            <th scope="row">
              {k(`lines.${l.cle}`)}
              {l.source === 'factures' && <span className="inv-muted"> · {k('fromInvoices')}</span>}
              {l.deduit && <span className="inv-muted"> · {k('deduced')}</span>}
            </th>
            <td>{money(l.montant)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  const situation = (id, sheet) =>
    table(id, [...sheet.actif, { cle: 'totalActif', montant: sheet.totalActif, nature: 'total' }, ...sheet.passif, { cle: 'totalPassif', montant: sheet.totalPassif, nature: 'total' }]);

  const e = s?.eligibilite;
  return (
    <section aria-labelledby="small-entity-title">
      <h2 id="small-entity-title">
        <FileSpreadsheet size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <div className="inv-actions">
        <label className="pilot-inline">
          {fieldLabel(k('year'))}
          <select id="small-entity-year" value={year} onChange={(ev) => setYear(Number(ev.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        {s && (
          <Button type="button" variant="ghost" onClick={exportCsv}>
            <Download size={16} aria-hidden="true" />
            {k('csv')}
          </Button>
        )}
      </div>
      {res.status === 'loading' && !s ? (
        <LoadingState />
      ) : !s ? null : (
        <>
          <section aria-label={k('checks')} className="ledger-official-checks">
            {e.eligible === null ? (
              <p className="inv-muted">{k('eligibility.unknown')}</p>
            ) : e.eligible ? (
              <p className="inv-muted">{k('eligibility.yes', { nature: k(`natures.${e.nature}`), ca: money(e.chiffreAffaires), caN1: money(e.chiffreAffairesN1), seuil: money(e.seuil), effectif: e.effectif, max: e.effectifMax })}</p>
            ) : (
              <p className="business-document-warning">{k('eligibility.no', { nature: k(`natures.${e.nature}`), ca: money(e.chiffreAffaires), caN1: money(e.chiffreAffairesN1), seuil: money(e.seuil), effectif: e.effectif, max: e.effectifMax })}</p>
            )}
            {!s.controles.inventaireSaisi && <p className="business-document-warning">{k(s.ouverturesReprises ? 'inventoryMissingOpening' : 'inventoryMissing')}</p>}
            {Math.round(s.controles.ecartTresorerie) === 0 ? (
              <p className="inv-muted">{k('cashOk')}</p>
            ) : (
              <p className="business-document-warning">{k('cashGap', { amount: money(s.controles.ecartTresorerie) })}</p>
            )}
            <p className="inv-muted">{k('invoices', { creances: money(s.factures.creances.cloture), dettes: money(s.factures.dettes.cloture) })}</p>
          </section>

          <ClosingForm key={`${s.annee}-${s.inventaire?.version ?? 0}`} statements={s} business={business} write={can('smallbooks.write')} run={run} onSaved={res.reload} k={k} />

          <p className="inv-muted">{k(s.modeleSituation === 'PE01' ? 'modelPe01' : 'modelPe02')}</p>
          {s.modeleSituation === 'PE01' ? situation('small-pe01', s.situationMinimale) : situation('small-pe02', s.situation)}
          {table('small-pe03', s.compteResultat)}
          {table('small-pe04', s.variationTresorerie)}
          <p className="inv-muted">{k('capitalNote')}</p>
          <p className="inv-muted">{k('source', { source: s.source })}</p>
          <Notice variant="info">{t('business.ledger.notCertified')}</Notice>
        </>
      )}
    </section>
  );
}

function ClosingForm({ statements, business, write, run, onSaved, k }) {
  const currency = business.currency;
  const p = statements.proposition;
  const [form, setForm] = useState(() => ({
    nature: p.nature ?? '',
    effectif: Number.isInteger(p.effectif) ? String(p.effectif) : '',
    ...Object.fromEntries(GROUPS.flatMap(([, keys]) => keys).map((key) => [key, toText(p[key], currency)])),
  }));
  const [invalid, setInvalid] = useState([]);
  const set = (key) => (ev) => setForm((f) => ({ ...f, [key]: ev.target.value }));

  async function save(ev) {
    ev.preventDefault();
    const body = { annee: statements.annee };
    if (statements.inventaire) body.version = statements.inventaire.version;
    if (form.nature) body.nature = form.nature;
    if (form.effectif !== '') body.effectif = Number(form.effectif);
    const wrong = [];
    for (const [, keys] of GROUPS) {
      for (const key of keys) {
        const cents = toCents(form[key], currency, SIGNED.has(key));
        if (cents === null) wrong.push(key);
        else if (cents !== undefined) body[key] = cents;
      }
    }
    if (form.effectif !== '' && !/^\d{1,6}$/.test(form.effectif)) wrong.push('effectif');
    setInvalid(wrong);
    if (wrong.length) return;
    const done = await run(() => api.put('/fin/entreprise/etats-petites-entites', body), 'business.smallEntity.saved');
    if (done) onSaved();
  }

  return (
    <details className="trade-details small-entity-inventory" open={!statements.inventaire}>
      <summary>{k('inventory.title', { year: statements.annee })}</summary>
      <p className="inv-muted">{k('inventory.intro')}</p>
      <form className="business-form" onSubmit={save} aria-label={k('inventory.title', { year: statements.annee })}>
        <fieldset className="business-fieldset small-entity-form" disabled={!write}>
          <label>
            {fieldLabel(k('inventory.nature'))}
            <select id="small-nature" value={form.nature} onChange={set('nature')}>
              <option value="">{k('inventory.natureNone')}</option>
              {['commerce', 'production', 'services'].map((n) => (
                <option key={n} value={n}>
                  {k(`natures.${n}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(k('inventory.effectif'))}
            <input id="small-effectif" inputMode="numeric" value={form.effectif} onChange={set('effectif')} aria-invalid={invalid.includes('effectif') || undefined} />
          </label>
          {GROUPS.map(([group, keys]) => (
            <fieldset key={group} className="business-fieldset small-entity-group">
              <legend>{k(`inventory.groups.${group}`)}</legend>
              {keys.map((key) => (
                <label key={key}>
                  {fieldLabel(k(`inventory.fields.${key}`))}
                  <input id={`small-${key}`} inputMode="decimal" value={form[key]} onChange={set(key)} aria-invalid={invalid.includes(key) || undefined} />
                  <span className="fin-hint">{k(`inventory.hints.${key}`)}</span>
                </label>
              ))}
            </fieldset>
          ))}
          {invalid.length > 0 && <p className="form-status form-error">{k('inventory.invalid')}</p>}
          {write && <Button type="submit">{k('inventory.save')}</Button>}
        </fieldset>
      </form>
    </details>
  );
}
