import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus, X } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { formatDate } from '../../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../../lib/money.js';
import Button from '../../../components/ui/Button.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';

// ECR-0143 (2026-12-07): the institutional offers — written and priced here, never invented — and the
// invoices of the places the institutions bought: the payment recorded opens their rights.

export function InstitutionSeatsAdmin({ run }) {
  const { t, i18n } = useTranslation();
  const offers = useApi('/admin/partenaires/places/offres');
  const invoices = useApi('/admin/partenaires/places/factures');
  const [form, setForm] = useState({ name: '', description: '', price: '', currency: 'DZD', durationMonths: '12' });
  if (!offers.data || !invoices.data) return <LoadingState />;
  const reload = () => {
    offers.reload();
    invoices.reload();
  };
  const money = (x, c) => formatMoney(i18n.language, x, c);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  return (
    <>
      <section aria-labelledby="seats-admin-offers">
        <h2 id="seats-admin-offers">{t('adminPartners.seats.offersTitle')}</h2>
        <p className="business-blocked-intro">{t('adminPartners.seats.offersIntro')}</p>
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const unitAmount = toMinorUnits(form.price, form.currency);
            if (unitAmount === null) return;
            const body = { name: form.name.trim(), unitAmount, currency: form.currency.trim().toUpperCase(), durationMonths: Number(form.durationMonths), ...(form.description.trim() ? { description: form.description.trim() } : {}) };
            if (await run(() => api.post('/admin/partenaires/places/offres', body), 'adminPartners.seats.offerCreated', reload)) setForm((f) => ({ ...f, name: '', description: '', price: '' }));
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('adminPartners.seats.name'))}
              <input id="seat-offer-name" maxLength={160} value={form.name} onChange={set('name')} required />
            </label>
            <label>
              {fieldLabel(t('adminPartners.seats.price'))}
              <input id="seat-offer-price" inputMode="decimal" value={form.price} onChange={set('price')} required />
            </label>
            <label>
              {fieldLabel(t('adminPartners.seats.currency'))}
              <input maxLength={3} value={form.currency} onChange={set('currency')} required />
            </label>
            <label>
              {fieldLabel(t('adminPartners.seats.duration'))}
              <input id="seat-offer-duration" type="number" min={1} max={60} value={form.durationMonths} onChange={set('durationMonths')} required />
            </label>
          </div>
          <label>
            {fieldLabel(t('adminPartners.seats.description'))}
            <input maxLength={1000} value={form.description} onChange={set('description')} />
          </label>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('adminPartners.seats.createOffer')}
          </Button>
        </form>
        {offers.data.offres.length === 0 ? (
          <p className="business-empty">{t('adminPartners.seats.noOffer')}</p>
        ) : (
          <ul className="trade-pieces">
            {offers.data.offres.map((o) => (
              <li key={o.id}>
                <span>
                  <strong>{o.name}</strong> — {t('adminPartners.seats.offerLine', { price: money(o.unitAmount, o.currency), count: o.durationMonths })} · {t(o.active ? 'adminPartners.seats.onSale' : 'adminPartners.seats.offSale')} · {t('adminPartners.seats.sold', { count: o._count.purchases })}
                </span>
                <Button type="button" variant="ghost" onClick={() => run(() => api.patch(`/admin/partenaires/places/offres/${o.id}`, { active: !o.active }), 'adminPartners.saved', reload)}>
                  {t(o.active ? 'adminPartners.seats.withdraw' : 'adminPartners.seats.publish')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="seats-admin-invoices">
        <h2 id="seats-admin-invoices">{t('adminPartners.seats.invoicesTitle')}</h2>
        {invoices.data.factures.length === 0 ? (
          <p className="business-empty">{t('adminPartners.seats.noInvoice')}</p>
        ) : (
          <ul className="business-documents">
            {invoices.data.factures.map((f) => (
              <li key={f.id} className="business-document">
                <div className="business-document-head">
                  <strong>{f.facture}</strong>
                  <span>{f.institution}</span>
                  <span className="inv-muted">{formatDate(i18n.language, f.emiseLe)}</span>
                  <span className={`seats-status is-${f.statut}`}>{t(`partnerPortal.seats.statuses.${f.statut}`)}</span>
                </div>
                <p>
                  {f.offre} — {t('partnerPortal.seats.line', { count: f.places, price: money(f.prixUnitaire, f.devise), total: money(f.montant, f.devise) })} · {t('partnerPortal.seats.contractOf', { ref: f.contrat, who: f.responsable })}
                </p>
                {f.statut === 'invoiced' && (
                  <div className="inv-actions">
                    <Button type="button" variant="secondary" onClick={() => run(() => api.post(`/admin/partenaires/places/factures/${f.id}`, { action: 'pay' }), 'adminPartners.seats.paid', reload)}>
                      <Check size={16} aria-hidden="true" /> {t('adminPartners.seats.markPaid')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        const note = window.prompt(t('adminPartners.seats.cancelPrompt'));
                        if (note && note.trim().length >= 3) run(() => api.post(`/admin/partenaires/places/factures/${f.id}`, { action: 'cancel', note: note.trim() }), 'adminPartners.seats.cancelled', reload);
                      }}
                    >
                      <X size={16} aria-hidden="true" /> {t('adminPartners.seats.cancel')}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
