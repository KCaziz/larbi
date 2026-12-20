import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Lock, Undo2, Wallet } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// ECR-0073 (2026-12-07): tenir la caisse (Micro-entreprises). Open the day with its balance, record the cash
// in and out, count the drawer at closing: the gap is computed and explained; a closed day is only reversed.
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function CashSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/caisse');
  const write = can('cashbook.write');
  const [opening, setOpening] = useState({ jour: today(), solde: '' });
  const [entry, setEntry] = useState({ sens: 'entree', montant: '', libelle: '' });
  const [closing, setClosing] = useState({ solde: '', explication: '' });
  const [invalid, setInvalid] = useState(false);
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;
  const currency = v.devise ?? business.currency;
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, currency));
  const day = v.jourOuvert;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };
  const amount = (text, allowZero = false) => toMinorUnits(text, currency, { allowZero });
  const reverse = (dayId, e) => {
    const motif = window.prompt(t('cash.reverseReason'));
    if (motif && motif.trim().length >= 3) act(() => api.post(`/fin/entreprise/caisse/jours/${dayId}/operations`, { corrige: e.id, motif: motif.trim() }, { idempotencyKey: newIdempotencyKey() }), 'cash.reversed');
  };

  return (
    <section className="startup-validation" aria-labelledby="cash-title">
      <h2 id="cash-title">
        <Wallet size={18} aria-hidden="true" /> {t('cash.title')}
      </h2>
      <p className="business-blocked-intro">{t('cash.intro')}</p>

      {!day ? (
        <>
          <p className="business-empty">{t('cash.noDay')}</p>
          {write && (
            <form
              className="business-form"
              onSubmit={(e) => {
                e.preventDefault();
                const solde = amount(opening.solde === '' && v.ouvertureProposee !== null ? fromMinorUnits(v.ouvertureProposee, currency) : opening.solde, true);
                setInvalid(solde === null);
                if (solde !== null) act(() => api.post('/fin/entreprise/caisse/jours', { jour: opening.jour, soldeOuverture: solde }, { idempotencyKey: newIdempotencyKey() }), 'cash.opened');
              }}
            >
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('cash.day'))}
                  <DateInput value={opening.jour} onChange={(e) => setOpening({ ...opening, jour: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('cash.opening'))}
                  <input inputMode="decimal" value={opening.solde} onChange={(e) => setOpening({ ...opening, solde: e.target.value })} placeholder={v.ouvertureProposee !== null ? fromMinorUnits(v.ouvertureProposee, currency) : ''} required={v.ouvertureProposee === null} />
                </label>
                <Button type="submit">{t('cash.open')}</Button>
              </div>
              {v.ouvertureProposee !== null && <p className="watch-ref">{t('cash.proposed', { amount: money(v.ouvertureProposee) })}</p>}
            </form>
          )}
        </>
      ) : (
        <>
          <ul className="startup-stats">
            {[
              ['opening', money(day.soldeOuverture)],
              ['in', money(day.entrees)],
              ['out', money(day.sorties)],
              ['theory', money(day.theorique)],
            ].map(([key, value]) => (
              <li key={key}>
                <span>{t(`cash.kpis.${key}`)}</span>
                <strong>{value}</strong>
              </li>
            ))}
          </ul>
          <h3>{t('cash.journal', { date: formatDate(i18n.language, day.jour) })}</h3>
          <CashJournal day={day} money={money} write={write} onReverse={(e) => reverse(day.id, e)} />

          {write && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const montant = amount(entry.montant);
                setInvalid(montant === null);
                if (montant === null) return;
                if (await act(() => api.post(`/fin/entreprise/caisse/jours/${day.id}/operations`, { sens: entry.sens, montant, libelle: entry.libelle.trim() }, { idempotencyKey: newIdempotencyKey() }), 'cash.recorded')) setEntry({ ...entry, montant: '', libelle: '' });
              }}
            >
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('cash.direction'))}
                  <select value={entry.sens} onChange={(e) => setEntry({ ...entry, sens: e.target.value })}>
                    <option value="entree">{t('cash.directions.entree')}</option>
                    <option value="sortie">{t('cash.directions.sortie')}</option>
                  </select>
                </label>
                <label>
                  {fieldLabel(t('cash.amount'))}
                  <input inputMode="decimal" value={entry.montant} onChange={(e) => setEntry({ ...entry, montant: e.target.value })} required />
                </label>
                <label className="regw-wide">
                  {fieldLabel(t('cash.label'))}
                  <input value={entry.libelle} onChange={(e) => setEntry({ ...entry, libelle: e.target.value })} required maxLength={200} placeholder={t('cash.labelPlaceholder')} />
                </label>
                <Button type="submit" variant="secondary">
                  {t('cash.record')}
                </Button>
              </div>
            </form>
          )}

          {write && (
            <form
              className="business-form"
              onSubmit={(e) => {
                e.preventDefault();
                const solde = amount(closing.solde, true);
                setInvalid(solde === null);
                if (solde !== null) act(() => api.post(`/fin/entreprise/caisse/jours/${day.id}/cloturer`, { soldeCompte: solde, version: day.version, ...(closing.explication.trim() ? { explication: closing.explication.trim() } : {}) }), 'cash.closed');
              }}
            >
              <h3>
                <Lock size={16} aria-hidden="true" /> {t('cash.closeTitle')}
              </h3>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('cash.counted'))}
                  <input inputMode="decimal" value={closing.solde} onChange={(e) => setClosing({ ...closing, solde: e.target.value })} required />
                </label>
                <label className="regw-wide">
                  {fieldLabel(t('cash.gapNote'))}
                  <input value={closing.explication} onChange={(e) => setClosing({ ...closing, explication: e.target.value })} maxLength={300} placeholder={t('cash.gapNotePlaceholder')} />
                </label>
                <Button type="submit">{t('cash.close')}</Button>
              </div>
            </form>
          )}
        </>
      )}
      {invalid && <p className="form-error" role="alert">{t('cash.invalid')}</p>}

      {/* 2026-12-08: the « Écarts » part shows only when there is a gap to look at. */}
      {v.ecarts.length > 0 && (
        <>
          <h3>
            <AlertTriangle size={16} aria-hidden="true" /> {t('cash.gaps')}
          </h3>
        <table className="pilot-table">
          <thead>
            <tr>
              <th>{t('cash.day')}</th>
              <th>{t('cash.kpis.theory')}</th>
              <th>{t('cash.counted')}</th>
              <th>{t('cash.gap')}</th>
              <th>{t('cash.gapNote')}</th>
            </tr>
          </thead>
          <tbody>
            {v.ecarts.map((d) => (
              <tr key={d.id} className={d.aExaminer ? 'is-alert' : undefined}>
                <td>{formatDate(i18n.language, d.jour)}</td>
                <td>{money(d.theorique)}</td>
                <td>{money(d.soldeCompte)}</td>
                <td>
                  {money(d.ecart)}
                  {d.aExaminer && <strong> · {t('cash.toCheck')}</strong>}
                </td>
                <td>{d.explicationEcart}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
      )}

      <ClosedDays days={v.jours.filter((d) => d.statut === 'cloturee')} money={money} write={write} onReverse={reverse} />
    </section>
  );
}

function CashJournal({ day, money, write, onReverse }) {
  const { t } = useTranslation();
  if (day.journal.length === 0) return <p className="business-empty">{t('cash.noEntry')}</p>;
  return (
    <ul className="business-late">
      {day.journal.map((e) => (
        <li key={e.id}>
          <span className="business-late-label">
            {e.sens === 'entree' ? '+' : '−'} {money(e.montant)} · {e.libelle}
            {e.motif ? ` (${t('cash.reasonLine', { reason: e.motif })})` : ''}
            {e.contrepassee ? ` · ${t('cash.reversedTag')}` : ''}
          </span>
          {write && !e.corrige && !e.contrepassee && (
            <button type="button" className="inv-icon" aria-label={t('cash.reverse')} onClick={() => onReverse(e)}>
              <Undo2 size={16} aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

// A closed day opens on demand: its journal, read only, its entries reversible with a reason.
function ClosedDays({ days, money, write, onReverse }) {
  const { t, i18n } = useTranslation();
  const [openId, setOpenId] = useState(null);
  const detail = useApi(openId ? `/fin/entreprise/caisse/jours/${openId}` : null);
  if (days.length === 0) return null;
  return (
    <details>
      <summary>{t('cash.history', { count: days.length })}</summary>
      <ul className="business-late">
        {days.map((d) => (
          <li key={d.id}>
            <button type="button" className="link-button" onClick={() => setOpenId(openId === d.id ? null : d.id)}>
              {formatDate(i18n.language, d.jour)} — {t('cash.closedLine', { theory: money(d.theorique), counted: money(d.soldeCompte), gap: money(d.ecart) })}
            </button>
            {openId === d.id && detail.data?.jour && (
              <CashJournal
                day={detail.data.jour}
                money={money}
                write={write}
                onReverse={(e) => {
                  onReverse(d.id, e);
                  detail.reload();
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
