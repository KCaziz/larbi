import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, FilePlus2, Pause, Play, Repeat, Square } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// ECR-0253 (2026-12-07): facturation récurrente et abonnements. A contract per client, its period and price;
// « Générer les brouillons » prepares the invoices due, which are checked and issued with the other invoices.
const PERIODICITIES = ['mensuel', 'trimestriel', 'semestriel', 'annuel'];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function RecurringSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/facturation-recurrente');
  const contacts = useApi(can('recurring.write') ? '/fin/entreprise/tiers' : null);
  const write = can('recurring.write');
  const [form, setForm] = useState({ clientId: '', contrat: '', periodicite: 'mensuel', montantHt: '', taxe: '', prochaineEmission: today(), fin: '' });
  const [invalid, setInvalid] = useState(false);
  const [generated, setGenerated] = useState(null);
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;
  const currency = v.devise ?? business.currency;
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, currency));
  const clients = (contacts.data?.tiers ?? []).filter((c) => c.kind === 'client' && !c.archivedAt);
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };
  const setStatus = (c, statut, okKey) => act(() => api.put(`/fin/entreprise/facturation-recurrente/${c.id}`, { statut, version: c.version }), okKey);

  return (
    <section className="startup-validation" aria-labelledby="recurring-title">
      <h2 id="recurring-title">
        <Repeat size={18} aria-hidden="true" /> {t('recurring.title')}
      </h2>
      <p className="business-blocked-intro">{t('recurring.intro')}</p>

      <ul className="startup-stats">
        {[
          ['mrr', money(v.indicateurs.mrr)],
          ['active', String(v.indicateurs.contratsActifs)],
          ['suspended', String(v.indicateurs.contratsSuspendus)],
          ['due', String(v.indicateurs.aGenerer)],
        ].map(([key, value]) => (
          <li key={key}>
            <span>{t(`recurring.kpis.${key}`)}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>

      {v.contrats.length === 0 ? (
        <div className="business-empty">
          <p>{t('recurring.empty')}</p>
          <ol>
            <li>{t('recurring.steps.client')}</li>
            <li>{t('recurring.steps.contract')}</li>
            <li>{t('recurring.steps.generate')}</li>
          </ol>
        </div>
      ) : (
        <table className="pilot-table">
          <thead>
            <tr>
              <th>{t('recurring.client')}</th>
              <th>{t('recurring.contract')}</th>
              <th>{t('recurring.periodicity')}</th>
              <th>{t('recurring.price')}</th>
              <th>{t('recurring.next')}</th>
              <th>{t('recurring.status')}</th>
              {write && <th>{t('recurring.actions')}</th>}
            </tr>
          </thead>
          <tbody>
            {v.contrats.map((c) => (
              <tr key={c.id}>
                <td>{c.client.nom ?? '—'}</td>
                <td>{c.contrat}</td>
                <td>{t(`recurring.periodicities.${c.periodicite}`)}</td>
                <td>{money(c.montantHt)}</td>
                <td>{c.statut === 'termine' ? '—' : formatDate(i18n.language, c.prochaineEmission)}</td>
                <td>{t(`recurring.statuses.${c.statut}`)}</td>
                {write && (
                  <td>
                    {c.statut === 'actif' && (
                      <Button type="button" variant="ghost" onClick={() => setStatus(c, 'suspendu', 'recurring.suspended')}>
                        <Pause size={14} aria-hidden="true" /> {t('recurring.suspend')}
                      </Button>
                    )}
                    {c.statut === 'suspendu' && (
                      <Button type="button" variant="ghost" onClick={() => setStatus(c, 'actif', 'recurring.resumed')}>
                        <Play size={14} aria-hidden="true" /> {t('recurring.resume')}
                      </Button>
                    )}
                    {c.statut !== 'termine' && (
                      <Button type="button" variant="ghost" onClick={() => setStatus(c, 'termine', 'recurring.ended')}>
                        <Square size={14} aria-hidden="true" /> {t('recurring.end')}
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {v.echeances.length > 0 && (
        <>
          <h3>
            <CalendarClock size={16} aria-hidden="true" /> {t('recurring.schedule')}
          </h3>
          <ul className="business-late">
            {v.echeances.map((e) => (
              <li key={e.id}>
                <span className="business-late-label">
                  {e.client} — {e.contrat} · {money(e.montantHt)}
                  {e.due && <strong> · {t('recurring.dueNow')}</strong>}
                </span>
                <span className="business-late-due">{formatDate(i18n.language, e.date)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {write && v.indicateurs.aGenerer > 0 && (
        <Button
          type="button"
          onClick={async () => {
            let result = null;
            const done = await act(async () => {
              result = await api.post('/fin/entreprise/facturation-recurrente/generer', {}, { idempotencyKey: newIdempotencyKey() });
            }, 'recurring.generated');
            if (done) setGenerated(result);
          }}
        >
          <FilePlus2 size={15} aria-hidden="true" /> {t('recurring.generate')}
        </Button>
      )}
      {generated && (
        <p className="watch-summary">
          {t('recurring.generatedCount', { count: generated.generes.length })}
          {generated.ignores.length > 0 && ` ${t('recurring.skipped', { count: generated.ignores.length })}`}
        </p>
      )}

      {v.brouillons.length > 0 && (
        <>
          <h3>{t('recurring.drafts')}</h3>
          <p className="watch-ref">{t('recurring.draftsHint')}</p>
          <ul className="business-late">
            {v.brouillons.map((d) => (
              <li key={d.id}>
                <span className="business-late-label">
                  {d.libelle} · {money(d.montantHt)}
                </span>
                <span className="business-late-due">{formatDate(i18n.language, d.date)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* MES-0269: the MRR of each of the last three months, from start to end: won, raised, lowered, lost. */}
      {v.mouvementsMrr && (
        <>
          <h3>{t('recurring.movements.title')}</h3>
          <table className="pilot-table" id="recurring-mrr-movements">
            <thead>
              <tr>
                <th>{t('recurring.month')}</th>
                {['debut', 'nouveau', 'reactivation', 'expansion', 'contraction', 'perdu', 'fin'].map((k) => (
                  <th key={k}>{t(`recurring.movements.${k}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {v.mouvementsMrr.mois.map((m) => (
                <tr key={m.mois} data-month={m.mois}>
                  <td>{new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m.mois}-01T00:00:00Z`))}</td>
                  {['debut', 'nouveau', 'reactivation', 'expansion', 'contraction', 'perdu', 'fin'].map((k) => (
                    <td key={k}>{money(m[k])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {v.mouvementsMrr.sansHistorique > 0 && <p className="inv-muted">{t('recurring.movements.incomplete', { count: v.mouvementsMrr.sansHistorique })}</p>}
        </>
      )}

      <h3>{t('recurring.forecast')}</h3>
      <table className="pilot-table">
        <thead>
          <tr>
            <th>{t('recurring.month')}</th>
            <th>{t('recurring.invoices')}</th>
            <th>{t('recurring.amount')}</th>
          </tr>
        </thead>
        <tbody>
          {v.prevision.map((p) => (
            <tr key={p.mois}>
              <td>{new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${p.mois}-01T00:00:00Z`))}</td>
              <td>{p.factures}</td>
              <td>{p.factures ? money(p.montantHt) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const montantHt = toMinorUnits(form.montantHt, currency);
            const taxe = form.taxe.trim() === '' ? 0 : toMinorUnits(form.taxe, currency, { allowZero: true });
            const bad = montantHt === null || taxe === null || !form.clientId;
            setInvalid(bad);
            if (bad) return;
            const body = { clientId: form.clientId, contrat: form.contrat.trim(), periodicite: form.periodicite, montantHt, taxe, prochaineEmission: form.prochaineEmission, fin: form.fin || null };
            if (await act(() => api.post('/fin/entreprise/facturation-recurrente', body, { idempotencyKey: newIdempotencyKey() }), 'recurring.created')) setForm({ ...form, contrat: '', montantHt: '', taxe: '', fin: '' });
          }}
        >
          <h3>{t('recurring.create')}</h3>
          {clients.length === 0 && <p className="business-empty">{t('recurring.needClient')}</p>}
          <div className="business-form-row">
            <label>
              {fieldLabel(t('recurring.client'))}
              <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} required>
                <option value="">—</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="regw-wide">
              {fieldLabel(t('recurring.contract'))}
              <input value={form.contrat} onChange={(e) => setForm({ ...form, contrat: e.target.value })} required maxLength={250} placeholder={t('recurring.contractPlaceholder')} />
            </label>
          </div>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('recurring.periodicity'))}
              <select value={form.periodicite} onChange={(e) => setForm({ ...form, periodicite: e.target.value })}>
                {PERIODICITIES.map((p) => (
                  <option key={p} value={p}>
                    {t(`recurring.periodicities.${p}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('recurring.priceExcl'))}
              <input inputMode="decimal" value={form.montantHt} onChange={(e) => setForm({ ...form, montantHt: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(t('recurring.tax'))}
              <input inputMode="decimal" value={form.taxe} onChange={(e) => setForm({ ...form, taxe: e.target.value })} />
            </label>
          </div>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('recurring.next'))}
              <DateInput value={form.prochaineEmission} onChange={(e) => setForm({ ...form, prochaineEmission: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(t('recurring.endsOn'))}
              <DateInput value={form.fin} onChange={(e) => setForm({ ...form, fin: e.target.value })} />
            </label>
          </div>
          {invalid && <p className="form-error" role="alert">{t('recurring.invalid')}</p>}
          <Button type="submit">{t('recurring.save')}</Button>
        </form>
      )}
    </section>
  );
}
