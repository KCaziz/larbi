import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, PackageSearch, ShoppingCart, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// ECR-0086 « Plan de réapprovisionnement » (Micro-entreprise) and ECR-0121 « Approvisionnement industriel » (PMI):
// per item, the daily demand, the supplier offers (landed cost, lead time), the order threshold, the advised
// quantity, the estimated shortage and the cash; the orders' calendar, the supplier dependency.
const num = (text) => {
  const v = Number(String(text).replace(',', '.').trim());
  return String(text).trim() === '' || !Number.isFinite(v) || v < 0 ? null : v;
};

export function SupplyPlanPart({ currency, can, run }) {
  const { t, i18n } = useTranslation();
  const plan = useApi('/fin/entreprise/reapprovisionnement');
  const contacts = useApi(can('purchase.write') ? '/fin/entreprise/tiers' : null);
  const write = can('purchase.write');
  const [selected, setSelected] = useState([]);
  const [openId, setOpenId] = useState(null);
  if (plan.status === 'loading' && !plan.data) return <LoadingState />;
  if (!plan.data) return null;
  const v = plan.data;
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, v.devise ?? currency));
  const qty = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : Number(x).toLocaleString(i18n.language, { maximumFractionDigits: 3 }));
  const suppliers = (contacts.data?.tiers ?? []).filter((c) => c.kind === 'supplier' && !c.archivedAt);
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) plan.reload();
    return done;
  };

  return (
    <section className="startup-validation" aria-labelledby="supply-title">
      <h2 id="supply-title">
        <PackageSearch size={18} aria-hidden="true" /> {t('supply.title')}
      </h2>
      <p className="business-blocked-intro">{t('supply.intro', { days: v.couvertureJours })}</p>

      <ul className="startup-stats">
        {[
          ['toOrder', String(v.indicateurs.aCommander)],
          ['cost', money(v.indicateurs.coutTotal)],
          ['shortage', String(v.indicateurs.ruptureSous7Jours)],
          ['incomplete', String(v.indicateurs.incomplets)],
        ].map(([key, value]) => (
          <li key={key}>
            <span>{t(`supply.kpis.${key}`)}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>

      {v.articles.length === 0 ? (
        <p className="business-empty">{t('supply.empty')}</p>
      ) : (
        <table className="pilot-table">
          <thead>
            <tr>
              {write && <th aria-label={t('supply.select')} />}
              <th>{t('supply.item')}</th>
              <th>{t('supply.available')}</th>
              <th>{t('supply.demand')}</th>
              <th>{t('supply.threshold')}</th>
              <th>{t('supply.advised')}</th>
              <th>{t('supply.shortage')}</th>
              <th>{t('supply.cash')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {v.articles.map((a) => (
              <tr key={a.id}>
                {write && (
                  <td>
                    <input type="checkbox" disabled={!a.plan?.aCommander} checked={selected.includes(a.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, a.id] : selected.filter((id) => id !== a.id))} aria-label={a.nom} />
                  </td>
                )}
                <td>{a.nom}</td>
                <td>
                  {qty(a.disponible)} {a.unite}
                  {a.commandesEnCours > 0 && <small> ({t('supply.incoming', { n: qty(a.commandesEnCours) })})</small>}
                </td>
                <td>
                  {qty(a.ventesMoyennesJour)}
                  {a.sourceVentes && <small> · {t(`supply.sources.${a.sourceVentes}`)}</small>}
                </td>
                {a.plan ? (
                  <>
                    <td>{qty(a.plan.seuilCommande)}</td>
                    <td>{a.plan.aCommander ? <strong>{qty(a.plan.quantiteConseillee)}</strong> : '—'}</td>
                    <td>{a.plan.ruptureEstimee ? formatDate(i18n.language, a.plan.ruptureEstimee) : '—'}</td>
                    <td>{a.plan.aCommander ? money(a.plan.impactCash) : '—'}</td>
                  </>
                ) : (
                  <td colSpan={4}>{t('supply.missing', { list: a.manquants.map((m) => t(`supply.fields.${m}`)).join(', ') })}</td>
                )}
                <td>
                  <Button type="button" variant="ghost" onClick={() => setOpenId(openId === a.id ? null : a.id)}>
                    {t('supply.details')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {write && selected.length > 0 && (
        <Button
          type="button"
          onClick={async () => {
            if (await act(() => api.post('/fin/entreprise/reapprovisionnement/propositions', { articles: selected }, { idempotencyKey: newIdempotencyKey() }), 'supply.proposed')) setSelected([]);
          }}
        >
          <ShoppingCart size={15} aria-hidden="true" /> {t('supply.propose', { count: selected.length })}
        </Button>
      )}

      {openId && <ItemDetail key={openId} article={v.articles.find((a) => a.id === openId)} suppliers={suppliers} money={money} canWriteStock={can('stock.write')} write={write} act={act} currency={v.devise ?? currency} />}

      {v.dependance.length > 0 && (
        <>
          <h3>{t('supply.dependency')}</h3>
          <ul className="business-late">
            {v.dependance.map((d) => (
              <li key={d.fournisseurId}>
                <span className="business-late-label">
                  {d.fournisseur} — {money(d.montant)} · {Math.round((d.part ?? 0) * 100)} %{d.dependance && <strong> · {t('supply.dependent')}</strong>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {v.calendrier.length > 0 && (
        <>
          <h3>
            <CalendarClock size={16} aria-hidden="true" /> {t('supply.calendar')}
          </h3>
          <ul className="business-late">
            {v.calendrier.map((c) => (
              <li key={c.id}>
                <span className="business-late-label">
                  {c.nom}
                  {c.maintenant ? ` — ${qty(c.quantite)} · ${c.fournisseur} · ${money(c.montant)}` : ''}
                  {c.maintenant && <strong> · {t('supply.now')}</strong>}
                </span>
                <span className="business-late-due">{formatDate(i18n.language, c.date)}</span>
              </li>
            ))}
          </ul>
          {v.cash.length > 0 && <p className="watch-ref">{t('supply.cashLine', { list: v.cash.map((c) => `${c.mois} : ${money(c.montant)}`).join(' · ') })}</p>}
        </>
      )}
    </section>
  );
}

function ItemDetail({ article, suppliers, money, canWriteStock, write, act, currency }) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState({ stockSecurite: article.stockSecurite ?? '', ventes: article.sourceVentes === 'saisie' ? String(article.ventesMoyennesJour) : '' });
  const [offer, setOffer] = useState({ fournisseurId: '', prix: '', transport: '', autresCouts: '', delaiJours: '', quantiteMin: '' });
  const [invalid, setInvalid] = useState(false);
  if (!article) return null;
  return (
    <article className="watch-card">
      <div className="watch-card-top">
        <span className="watch-theme">{article.nom}</span>
      </div>
      <h4>{t('supply.offers')}</h4>
      {article.offres.length === 0 ? (
        <p className="business-empty">{t('supply.noOffer')}</p>
      ) : (
        <table className="pilot-table">
          <thead>
            <tr>
              <th>{t('supply.supplier')}</th>
              <th>{t('supply.price')}</th>
              <th>{t('supply.transport')}</th>
              <th>{t('supply.landed')}</th>
              <th>{t('supply.lead')}</th>
              <th>{t('supply.gap')}</th>
              {write && <th />}
            </tr>
          </thead>
          <tbody>
            {article.offres.map((o) => (
              <tr key={o.id}>
                <td>{o.fournisseur}</td>
                <td>{money(o.prix)}</td>
                <td>{money(o.transport + o.autresCouts)}</td>
                <td>
                  <strong>{money(o.coutRendu)}</strong>
                </td>
                <td>{t('supply.days', { n: o.delaiJours })}</td>
                <td>{o.ecartAuMeilleur > 0 ? `+${money(o.ecartAuMeilleur)}` : t('supply.best')}</td>
                {write && (
                  <td>
                    <button type="button" className="inv-icon" aria-label={t('supply.removeOffer')} onClick={() => act(() => api.delete(`/fin/entreprise/reapprovisionnement/offres/${o.id}`), 'supply.offerRemoved')}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {write && (
        <form
          className="business-form"
          onSubmit={(e) => {
            e.preventDefault();
            const prix = toMinorUnits(offer.prix, currency, { allowZero: true });
            const transport = offer.transport.trim() ? toMinorUnits(offer.transport, currency, { allowZero: true }) : 0;
            const autresCouts = offer.autresCouts.trim() ? toMinorUnits(offer.autresCouts, currency, { allowZero: true }) : 0;
            const delai = num(offer.delaiJours);
            const bad = prix === null || transport === null || autresCouts === null || delai === null || !offer.fournisseurId;
            setInvalid(bad);
            if (!bad) act(() => api.post('/fin/entreprise/reapprovisionnement/offres', { articleId: article.id, fournisseurId: offer.fournisseurId, prix, transport, autresCouts, delaiJours: Math.round(delai), quantiteMin: num(offer.quantiteMin) }, { idempotencyKey: newIdempotencyKey() }), 'supply.offerSaved');
          }}
        >
          <h4>{t('supply.addOffer')}</h4>
          {suppliers.length === 0 && <p className="business-empty">{t('supply.needSupplier')}</p>}
          <div className="business-form-row">
            <label>
              {fieldLabel(t('supply.supplier'))}
              <select value={offer.fournisseurId} onChange={(e) => setOffer({ ...offer, fournisseurId: e.target.value })} required>
                <option value="">—</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('supply.price'))}
              <input inputMode="decimal" value={offer.prix} onChange={(e) => setOffer({ ...offer, prix: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(t('supply.transport'))}
              <input inputMode="decimal" value={offer.transport} onChange={(e) => setOffer({ ...offer, transport: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('supply.otherCosts'))}
              <input inputMode="decimal" value={offer.autresCouts} onChange={(e) => setOffer({ ...offer, autresCouts: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('supply.lead'))}
              <input inputMode="numeric" value={offer.delaiJours} onChange={(e) => setOffer({ ...offer, delaiJours: e.target.value })} required />
            </label>
            <label>
              {fieldLabel(t('supply.minQty'))}
              <input inputMode="decimal" value={offer.quantiteMin} onChange={(e) => setOffer({ ...offer, quantiteMin: e.target.value })} />
            </label>
          </div>
          <Button type="submit" variant="secondary">
            {t('supply.saveOffer')}
          </Button>
        </form>
      )}

      {canWriteStock && (
        <form
          className="business-form"
          onSubmit={(e) => {
            e.preventDefault();
            const stockSecurite = String(settings.stockSecurite).trim() === '' ? null : num(settings.stockSecurite);
            const ventes = String(settings.ventes).trim() === '' ? null : num(settings.ventes);
            const bad = (String(settings.stockSecurite).trim() !== '' && stockSecurite === null) || (String(settings.ventes).trim() !== '' && ventes === null);
            setInvalid(bad);
            if (!bad) act(() => api.put(`/fin/entreprise/stock/articles/${article.id}/fiche`, { stockSecurite, ventesMoyennesJour: ventes }), 'supply.settingsSaved');
          }}
        >
          <h4>{t('supply.settings')}</h4>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('supply.safety'))}
              <input inputMode="decimal" value={settings.stockSecurite} onChange={(e) => setSettings({ ...settings, stockSecurite: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('supply.declaredDemand'))}
              <input inputMode="decimal" value={settings.ventes} onChange={(e) => setSettings({ ...settings, ventes: e.target.value })} placeholder={t('supply.demandPlaceholder')} />
            </label>
            <Button type="submit" variant="secondary">
              {t('supply.saveSettings')}
            </Button>
          </div>
        </form>
      )}
      {invalid && <p className="form-error" role="alert">{t('supply.invalid')}</p>}
    </article>
  );
}
