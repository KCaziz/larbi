import { useSearchParams } from 'react-router-dom';
import { marginDetail } from '../../lib/marginDetail.js';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import IndicatorAlerts from './IndicatorAlerts.jsx';

// R30 (2026-12-03), the client: « chaque dashboard est spécifique, pas de
// dashboard standard ». The dashboards of the organisation's public, named as
// the référentiel names them (10_TABLEAUX), one tab each: the profession
// libérale has its « Accueil cabinet », « Recouvrement »…, the PMI its
// « Direction industrielle », « Production et capacité »…, the diaspora its
// « Portefeuille de projets »… Every figure comes from the server; one the
// space does not follow yet says so, never a zero.
// test.txt I.8 (2026-12-16): such an indicator takes a value entered by the organisation, dated by month, with its
// note and proof; the card shows the latest one and says it was entered, not computed.
const UNITS = ['nombre', 'money', 'ratio', 'jours', 'mois'];
const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function PublicDashboards({ canEnter = false }) {
  const { t, i18n } = useTranslation();
  const boards = useApi('/fin/entreprise/tableaux');
  // 2026-12-20 (« lorsque je reviens en arrière, elle ne me renvoie pas là où j'étais »): the open dashboard is in the
  // address, so « back » returns to it.
  const [params, setParams] = useSearchParams();
  const active = params.get('tdb');
  const setActive = (id) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set('tdb', id);
        return next;
      },
      { preventScrollReset: true },
    );
  if (boards.status === 'loading' && !boards.data) return <LoadingState />;
  const list = boards.data?.tableaux ?? [];
  if (list.length === 0) return null;
  const current = list.find((board) => board.id === active) ?? list[0];

  return (
    <section className="public-dashboards" aria-labelledby="public-dashboards-title">
      <h2 id="public-dashboards-title">
        <LayoutDashboard size={18} aria-hidden="true" /> {t('business.tdb.heading')}
      </h2>
      <div className="public-dashboards-tabs" role="tablist" aria-label={t('business.tdb.heading')}>
        {list.map((board) => (
          <button
            key={board.id}
            type="button"
            role="tab"
            id={`tdb-tab-${board.id}`}
            aria-selected={board.id === current.id}
            aria-controls={`tdb-panel-${board.id}`}
            className={board.id === current.id ? 'public-dashboards-tab active' : 'public-dashboards-tab'}
            onClick={() => setActive(board.id)}
          >
            {t(`business.tdb.titles.${board.id}`)}
          </button>
        ))}
      </div>
      <div className="fin-figure-grid" role="tabpanel" id={`tdb-panel-${current.id}`} aria-labelledby={`tdb-tab-${current.id}`}>
        {current.indicateurs.map((indicator) => {
          const enterable = !indicator.source && canEnter;
          const form = enterable ? <EntryForm indicator={indicator} onSaved={boards.reload} /> : null;
          return indicator.reponse.formule_id ? (
            <FigureCard key={indicator.cle} label={t(`business.tdb.ind.${indicator.cle}`)} answer={indicator.reponse} detail={indicator.source === 'marge' ? marginDetail(indicator.reponse, t, i18n.language) : null}>
              {indicator.reponse.saisie && (
                <p className="fin-howto" data-entered={indicator.cle}>
                  {t('business.tdb.entry.entered', { period: indicator.reponse.saisie.periode })}
                  {indicator.reponse.saisie.note && ` — ${indicator.reponse.saisie.note}`}
                </p>
              )}
              {form}
            </FigureCard>
          ) : (
            <article key={indicator.cle} className="fin-figure fin-figure-pending" data-indicator={indicator.cle}>
              <h3 className="fin-figure-label">{t(`business.tdb.ind.${indicator.cle}`)}</h3>
              <p className="fin-figure-value fin-figure-unknown">{t('fincludia.notComputed')}</p>
              <p className="fin-howto">{t(indicator.reponse.nonSuivi ? (canEnter ? 'business.tdb.entry.canEnter' : 'business.tdb.notFollowed') : 'business.tdb.noData')}</p>
              {form}
            </article>
          );
        })}
      </div>
      <IndicatorAlerts canSet={canEnter} />
    </section>
  );
}

function EntryForm({ indicator, onSaved }) {
  const { t } = useTranslation();
  const saisie = indicator.reponse.saisie;
  const unitOf = () => {
    const u = indicator.reponse.unite;
    return UNITS.includes(u) ? u : saisie ? 'money' : 'nombre';
  };
  const [form, setForm] = useState({ periode: saisie?.periode ?? thisMonth(), valeur: '', unite: unitOf(), note: '', preuve: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const id = (key) => `tdb-entry-${indicator.cle}-${key}`;
  const submit = async (event) => {
    event.preventDefault();
    if (form.valeur === '' || Number.isNaN(Number(form.valeur))) return setError(t('business.tdb.entry.valueNeeded'));
    setBusy(true);
    setError(null);
    try {
      await api.put('/fin/entreprise/tableaux/saisies', { cle: indicator.cle, periode: form.periode, valeur: Number(form.valeur), unite: form.unite, note: form.note.trim() || null, preuve: form.preuve.trim() || null });
      setForm((f) => ({ ...f, valeur: '', note: '', preuve: '' }));
      onSaved();
    } catch {
      setError(t('business.tdb.entry.error'));
    } finally {
      setBusy(false);
    }
    return undefined;
  };
  return (
    <details className="tdb-entry">
      <summary>{t(saisie ? 'business.tdb.entry.update' : 'business.tdb.entry.open')}</summary>
      <form onSubmit={submit} className="tdb-entry-form">
        <label htmlFor={id('periode')}>{fieldLabel(t('business.tdb.entry.period'))}</label>
        <input id={id('periode')} type="month" value={form.periode} required onChange={set('periode')} />
        <label htmlFor={id('valeur')}>{fieldLabel(t('business.tdb.entry.value'))}</label>
        <input id={id('valeur')} type="number" step="any" value={form.valeur} onChange={set('valeur')} />
        <label htmlFor={id('unite')}>{fieldLabel(t('business.tdb.entry.unit'))}</label>
        <select id={id('unite')} value={form.unite} onChange={set('unite')}>
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {t(`business.tdb.entry.units.${u}`)}
            </option>
          ))}
        </select>
        <label htmlFor={id('note')}>{fieldLabel(t('business.tdb.entry.note'))}</label>
        <input id={id('note')} value={form.note} maxLength={300} onChange={set('note')} />
        <label htmlFor={id('preuve')}>{fieldLabel(t('business.tdb.entry.proof'))}</label>
        <input id={id('preuve')} value={form.preuve} maxLength={200} onChange={set('preuve')} />
        {error && <p className="form-error">{error}</p>}
        <Button type="submit" variant="secondary" disabled={busy}>
          {t('business.tdb.entry.save')}
        </Button>
      </form>
    </details>
  );
}
