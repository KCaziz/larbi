import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, ShoppingCart, Ticket } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// ECR-0143 (2026-12-07) « Gérer les offres et places attribuées » (Institution): buy places of an offer the
// platform priced, give them to cohorts, see the invoices. Buying gives no access to a learner's data: each
// learner still accepts in their own account, and the institution sees aggregates only.

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function InstitutionSeats({ spaceId, run }) {
  const { t, i18n } = useTranslation();
  const base = `/fin/partenaire/espaces/${spaceId}/places`;
  const view = useApi(base);
  const [buying, setBuying] = useState(null);
  const v = view.data;
  if (!v) return view.status === 'loading' ? <LoadingState /> : null;
  const money = (x, currency) => formatMoney(i18n.language, x, currency);
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) view.reload();
    return done;
  };
  const k = v.synthese;
  return (
    <>
      <section aria-labelledby="seats-title">
        <h2 id="seats-title">
          <Ticket size={18} aria-hidden="true" /> {t('partnerPortal.seats.title')}
        </h2>
        <p className="business-blocked-intro">{t('partnerPortal.seats.intro')}</p>
        <ul className="prod-kpis">
          <li>
            <span>{t('partnerPortal.seats.kpi.inForce')}</span>
            <strong>{k.placesEnVigueur}</strong>
          </li>
          <li>
            <span>{t('partnerPortal.seats.kpi.given')}</span>
            <strong>{k.attribuees}</strong>
          </li>
          <li>
            <span>{t('partnerPortal.seats.kpi.taken')}</span>
            <strong>{k.occupees}</strong>
          </li>
          <li className={k.aRegler > 0 ? 'is-alert' : ''}>
            <span>{t('partnerPortal.seats.kpi.toPay')}</span>
            <strong>{k.aRegler}</strong>
          </li>
          <li className={k.cohortesCompletes > 0 ? 'is-alert' : ''}>
            <span>{t('partnerPortal.seats.kpi.full')}</span>
            <strong>{k.cohortesCompletes}</strong>
          </li>
        </ul>

        {v.achats.length === 0 && <p className="business-empty">{t('partnerPortal.seats.empty')}</p>}
        {v.offres.length === 0 ? (
          <p className="seats-note">{t('partnerPortal.seats.noOffer')}</p>
        ) : buying ? (
          <BuyForm offers={v.offres} initial={buying} money={money} act={act} base={base} onDone={() => setBuying(null)} />
        ) : (
          <Button type="button" onClick={() => setBuying({})}>
            <ShoppingCart size={16} aria-hidden="true" /> {t('partnerPortal.seats.buy')}
          </Button>
        )}

        {v.cohortes.some((c) => c.places !== null) && (
          <>
            <h3>{t('partnerPortal.seats.cohortsTitle')}</h3>
            <ul className="seats-cohorts">
              {v.cohortes
                .filter((c) => c.places !== null)
                .map((c) => (
                  <li key={c.id} className={c.complet ? 'is-full' : ''}>
                    <strong>{c.nom}</strong> <span className="inv-muted">({c.programme})</span> — {t('partnerPortal.seats.cohortUse', { taken: c.occupees, places: c.places })}
                    {c.complet && <em> {t('partnerPortal.seats.cohortFull')}</em>}
                  </li>
                ))}
            </ul>
          </>
        )}
      </section>

      {v.achats.length > 0 && (
        <section aria-labelledby="seats-invoices">
          <h2 id="seats-invoices">
            <FileText size={18} aria-hidden="true" /> {t('partnerPortal.seats.invoicesTitle')}
          </h2>
          <ul className="business-documents">
            {v.achats.map((p) => (
              <Purchase key={`${p.id}-${p.version}`} p={p} cohorts={v.cohortes} money={money} act={act} base={base} onExtend={() => setBuying({ offerId: p.offreId, extendsId: p.id, contractRef: p.contrat, responsible: p.responsable })} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function BuyForm({ offers, initial, money, act, base, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ offerId: initial.offerId ?? offers[0].id, places: '', startsAt: today(), contractRef: initial.contractRef ?? '', responsible: initial.responsible ?? '' });
  const [key] = useState(newIdempotencyKey());
  const offer = offers.find((o) => o.id === form.offerId) ?? offers[0];
  const places = Number(form.places);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { offerId: offer.id, places, startsAt: form.startsAt, contractRef: form.contractRef.trim(), responsible: form.responsible.trim(), ...(initial.extendsId ? { extendsId: initial.extendsId } : {}) };
        if (await act(() => api.post(`${base}/achats`, body, { idempotencyKey: key }), initial.extendsId ? 'partnerPortal.seats.extended' : 'partnerPortal.seats.bought')) onDone();
      }}
    >
      <h3>{t(initial.extendsId ? 'partnerPortal.seats.extendTitle' : 'partnerPortal.seats.buyTitle')}</h3>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('partnerPortal.seats.offer'))}
          <select id="seats-offer" value={form.offerId} onChange={set('offerId')} disabled={Boolean(initial.extendsId)}>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nom}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('partnerPortal.seats.places'))}
          <input id="seats-places" type="number" min={1} step={1} value={form.places} onChange={set('places')} required />
        </label>
        <label>
          {fieldLabel(t('partnerPortal.seats.startsAt'))}
          <DateInput value={form.startsAt} onChange={set('startsAt')} min={today()} required />
        </label>
      </div>
      <p className="seats-note">
        {offer.description && <>{offer.description} — </>}
        {t('partnerPortal.seats.offerTerms', { price: money(offer.prixUnitaire, offer.devise), count: offer.dureeMois })}
        {places > 0 && <strong> {t('partnerPortal.seats.total', { total: money(offer.prixUnitaire * places, offer.devise) })}</strong>}
      </p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('partnerPortal.seats.contract'))}
          <input id="seats-contract" type="text" maxLength={120} value={form.contractRef} onChange={set('contractRef')} placeholder={t('partnerPortal.seats.contractHint')} required />
        </label>
        <label>
          {fieldLabel(t('partnerPortal.seats.responsible'))}
          <input id="seats-responsible" type="text" maxLength={160} value={form.responsible} onChange={set('responsible')} required />
        </label>
      </div>
      <p className="seats-note">{t('partnerPortal.seats.rightsNote')}</p>
      <div className="inv-actions">
        <Button type="submit">{t('partnerPortal.seats.order')}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t('partnerPortal.seats.cancel')}
        </Button>
      </div>
    </form>
  );
}

function Purchase({ p, cohorts, money, act, base, onExtend }) {
  const { t, i18n } = useTranslation();
  const [alloc, setAlloc] = useState({ cohortId: cohorts[0]?.id ?? '', places: '' });
  const status = p.enVigueur ? 'inForce' : p.expire ? 'expired' : p.statut;
  return (
    <li className={`business-document seats-invoice is-${status}`}>
      <div className="business-document-head">
        <strong>{p.facture}</strong>
        <span className={`seats-status is-${status}`}>{t(`partnerPortal.seats.statuses.${status}`)}</span>
        <span className="inv-muted">{t('partnerPortal.seats.issuedOn', { date: formatDate(i18n.language, p.emiseLe) })}</span>
      </div>
      <p>
        {p.offre}
        {p.nature === 'extension' && <em> · {t('partnerPortal.seats.extension')}</em>} — {t('partnerPortal.seats.line', { count: p.places, price: money(p.prixUnitaire, p.devise), total: money(p.montant, p.devise) })}
      </p>
      <p className="inv-muted">
        {t('partnerPortal.seats.period', { from: formatDate(i18n.language, p.debut), to: formatDate(i18n.language, p.fin) })} · {t('partnerPortal.seats.contractOf', { ref: p.contrat, who: p.responsable })}
        {p.payeeLe && ` · ${t('partnerPortal.seats.paidOn', { date: formatDate(i18n.language, p.payeeLe) })}`}
        {p.statut === 'cancelled' && ` · ${t('partnerPortal.seats.cancelledBecause', { note: p.motifAnnulation })}`}
      </p>
      {p.statut !== 'cancelled' && (
        <>
          <p>{t('partnerPortal.seats.given', { given: p.attribuees, places: p.places, count: p.libres })}</p>
          {p.attributions.length > 0 && (
            <ul className="trade-pieces">
              {p.attributions.map((a) => (
                <li key={a.id}>{t('partnerPortal.seats.allocationLine', { cohort: a.cohorte, count: a.places })}</li>
              ))}
            </ul>
          )}
          {cohorts.length === 0 ? (
            <p className="seats-note">{t('partnerPortal.seats.noCohort')}</p>
          ) : (
            <form
              className="business-form business-payment"
              onSubmit={(e) => {
                e.preventDefault();
                act(() => api.post(`${base}/achats/${p.id}/attributions`, { cohortId: alloc.cohortId, places: Number(alloc.places), version: p.version }), 'partnerPortal.seats.allocated');
              }}
            >
              <label>
                {fieldLabel(t('partnerPortal.seats.cohort'))}
                <select value={alloc.cohortId} onChange={(e) => setAlloc((f) => ({ ...f, cohortId: e.target.value }))}>
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom} ({c.programme})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {fieldLabel(t('partnerPortal.seats.placesForCohort'))}
                <input type="number" min={0} step={1} value={alloc.places} onChange={(e) => setAlloc((f) => ({ ...f, places: e.target.value }))} required />
              </label>
              <Button type="submit" variant="secondary">
                {t('partnerPortal.seats.allocate')}
              </Button>
            </form>
          )}
          <Button type="button" variant="ghost" onClick={onExtend}>
            {t('partnerPortal.seats.extend')}
          </Button>
        </>
      )}
    </li>
  );
}
