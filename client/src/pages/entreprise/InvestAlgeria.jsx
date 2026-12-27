import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList, ExternalLink, Printer } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { CurrencySelect, WilayaSelect } from '../../components/fincludia/BusinessFields.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt D1 (2026-12-20) — ECR-0379 « Investir en Algérie — préparer les démarches d'investissement »: the entries
// (type, status, region, contribution, country of residence, form, advantages asked) give the path, the pieces to
// obtain and the people to see — an administrative tree, indicative, without any guarantee of eligibility. Built on
// the client's « Référentiel Algérie 2026 » (P14 diaspora, P15 foreign investor, I01–I04).

const TYPES = ['construction', 'immobilier', 'agriculture', 'commerce', 'industrie', 'services', 'autre'];
const STATUSES = ['idee', 'preparation', 'en_cours', 'realise'];
const FORMS = ['J01', 'J02', 'J03', 'J06', 'J08', 'J09', 'J12', 'J13', 'J18', 'J19', 'J20'];
// The countries of residence most of the diaspora lives in; Algeria for a resident.
const COUNTRIES = ['FR', 'BE', 'DE', 'ES', 'IT', 'NL', 'CH', 'GB', 'SE', 'CA', 'US', 'AE', 'QA', 'SA', 'TR', 'TN', 'MA', 'DZ'];

export function InvestAlgeriaSection({ business, canWrite, run, checklistHref }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/investir');
  const ref = useApi('/fin/entreprise/checklist');
  const [edited, setForm] = useState(null);
  const [printing, setPrinting] = useState(false);
  const view = data.data;
  if (!view) return <LoadingState />;
  const e0 = view.entrees;
  // The entries as saved, until the person changes one.
  const form = edited ?? {
    typeProjet: e0?.typeProjet ?? '',
    statut: e0?.statut ?? '',
    region: e0?.region ?? '',
    apport: e0?.apport === undefined || e0?.apport === null ? '' : String(e0.apport / 100),
    devise: e0?.devise ?? business.currency ?? 'EUR',
    paysResidence: e0?.paysResidence ?? '',
    forme: e0?.forme ?? 'J01',
    avantages: Boolean(e0?.avantages),
    secteurRestreint: Boolean(e0?.secteurRestreint),
    capitalNationalPct: e0?.capitalNationalPct === undefined || e0?.capitalNationalPct === null ? '' : String(e0.capitalNationalPct),
    garantieTransfert: Boolean(e0?.garantieTransfert),
    financementExterieurPct: e0?.financementExterieurPct === undefined || e0?.financementExterieurPct === null ? '' : String(e0.financementExterieurPct),
  };
  const country = (code) => {
    try {
      return new Intl.DisplayNames([i18n.language], { type: 'region' }).of(code);
    } catch {
      return code;
    }
  };
  const formName = (id) => t(`business.invest.forms.${id}`);
  const path = view.parcours;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) {
      data.reload();
      ref.reload();
    }
    return done;
  };
  const save = (event) => {
    event.preventDefault();
    act(
      () =>
        api.put('/fin/entreprise/investir', {
          typeProjet: form.typeProjet,
          statut: form.statut,
          region: form.region.trim(),
          apport: toMinorUnits(form.apport || '0', form.devise, { allowZero: true }),
          devise: form.devise,
          paysResidence: form.paysResidence,
          forme: form.forme,
          avantages: form.avantages,
          // I01 and I02: the shares are sent only when the matching box is ticked and the share typed.
          secteurRestreint: form.secteurRestreint,
          ...(form.secteurRestreint && form.capitalNationalPct !== '' ? { capitalNationalPct: Number(form.capitalNationalPct) } : {}),
          garantieTransfert: form.garantieTransfert,
          ...(form.garantieTransfert && form.financementExterieurPct !== '' ? { financementExterieurPct: Number(form.financementExterieurPct) } : {}),
        }),
      'business.invest.saved',
    );
  };
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const ready = form.typeProjet && form.statut && form.region.trim() && form.paysResidence;

  return (
    <section aria-label={t('business.invest.title')} id="invest-algeria">
      <p className="business-blocked-intro">{t('business.invest.intro')}</p>
      <Notice variant="warning">{t('business.invest.disclaimer')}</Notice>

      {canWrite ? (
        <form className="business-form" onSubmit={save} id="invest-entries">
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.invest.typeProjet'))}
              <select id="invest-type" value={form.typeProjet} onChange={set('typeProjet')} required>
                <option value="">{t('business.invest.choose')}</option>
                {TYPES.map((k) => (
                  <option key={k} value={k}>
                    {t(`business.dia.natures.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.invest.statut'))}
              <select id="invest-status" value={form.statut} onChange={set('statut')} required>
                <option value="">{t('business.invest.choose')}</option>
                {STATUSES.map((k) => (
                  <option key={k} value={k}>
                    {t(`business.invest.statuses.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.invest.region'))}
              <WilayaSelect id="invest-region" value={form.region} onChange={(v) => setForm(() => ({ ...form, region: typeof v === 'string' ? v : v.target.value }))} required />
            </label>
          </div>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.invest.paysResidence'))}
              <select id="invest-country" value={form.paysResidence} onChange={set('paysResidence')} required>
                <option value="">{t('business.invest.choose')}</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {country(c)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.invest.forme'))}
              <select id="invest-form" value={form.forme} onChange={set('forme')}>
                {FORMS.map((id) => (
                  <option key={id} value={id}>
                    {formName(id)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.trade.currency'))}
              <CurrencySelect value={form.devise} onChange={(v) => setForm(() => ({ ...form, devise: v }))} />
            </label>
            <AmountField id="invest-apport" label={t('business.invest.apport')} currency={form.devise} value={form.apport} onChange={(v) => setForm(() => ({ ...form, apport: v }))} />
          </div>
          <label className="checkbox-row">
            <input id="invest-advantages" type="checkbox" checked={form.avantages} onChange={(e) => setForm(() => ({ ...form, avantages: e.target.checked }))} /> {fieldLabel(t('business.invest.avantages'))}
          </label>
          <label className="checkbox-row">
            <input id="invest-restricted" type="checkbox" checked={form.secteurRestreint} onChange={(e) => setForm(() => ({ ...form, secteurRestreint: e.target.checked }))} /> {fieldLabel(t('business.invest.secteurRestreint'))}
          </label>
          {form.secteurRestreint && (
            <label>
              {fieldLabel(t('business.invest.capitalNationalPct'))}
              <input id="invest-national" type="number" step="0.1" min="0" max="100" value={form.capitalNationalPct} onChange={set('capitalNationalPct')} />
            </label>
          )}
          <label className="checkbox-row">
            <input id="invest-guarantee" type="checkbox" checked={form.garantieTransfert} onChange={(e) => setForm(() => ({ ...form, garantieTransfert: e.target.checked }))} /> {t('business.invest.garantieTransfert')}
          </label>
          {form.garantieTransfert && (
            <label>
              {fieldLabel(t('business.invest.financementExterieurPct'))}
              <input id="invest-outside" type="number" step="0.1" min="0" max="100" value={form.financementExterieurPct} onChange={set('financementExterieurPct')} />
            </label>
          )}
          <Button type="submit" variant="primary" disabled={!ready}>
            {t('business.invest.see')}
          </Button>
        </form>
      ) : (
        !view.entrees && <p className="business-empty">{t('business.invest.readOnlyEmpty')}</p>
      )}

      {view.manquants.length > 0 && view.entrees && (
        <Notice variant="info">{t('business.invest.missing', { fields: view.manquants.map((k) => t(`business.invest.${k}`)).join(', ') })}</Notice>
      )}

      {!path ? (
        <p className="business-empty">{t('business.invest.empty')}</p>
      ) : (
        <div id="invest-dossier">
          <InvestPath view={view} path={path} canWrite={canWrite} act={act} country={country} formName={formName} />
          <div className="inv-actions">
            {canWrite && (
              <Button type="button" variant="secondary" disabled={view.checklistConstituee} onClick={() => act(() => api.post('/fin/entreprise/investir/checklist', {}), 'business.invest.checklistBuilt')}>
                <ClipboardList size={16} aria-hidden="true" /> {t(view.checklistConstituee ? 'business.invest.checklistDone' : 'business.invest.buildChecklist')}
              </Button>
            )}
            {view.checklistConstituee && checklistHref && (
              <Button to={checklistHref} variant="ghost">
                {t('business.invest.openChecklist')}
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={() => setPrinting(true)}>
              <Printer size={16} aria-hidden="true" /> {t('business.invest.prepare')}
            </Button>
          </div>
          {printing && <InvestDossier business={business} view={view} path={path} country={country} formName={formName} onDone={() => setPrinting(false)} />}
        </div>
      )}
    </section>
  );
}

function InvestPath({ view, path, canWrite, act, country, formName }) {
  const { t, i18n } = useTranslation();
  const e = view.entrees;
  return (
    <>
      <p className="inv-note">
        {t('business.invest.summary', { type: t(`business.dia.natures.${e.typeProjet}`), region: e.region, country: country(e.paysResidence), form: formName(e.forme ?? 'J01'), amount: formatAmount(i18n.language, e.apport, e.devise) })}
      </p>
      <p className="inv-note" id="invest-completeness" data-completeness={path.completude}>
        <strong>{t('business.invest.completeness', { value: formatRatio(i18n.language, path.completude ?? 0, { digits: 0 }), done: path.obtenues, total: path.pieces.length })}</strong>
        {view.misAJourLe ? ` · ${t('business.invest.updated', { date: formatDate(i18n.language, view.misAJourLe) })}` : ''}
      </p>

      <h3 className="pilot-subtitle">{t('business.invest.pathTitle')}</h3>
      <ol className="invest-steps" id="invest-steps">
        {path.etapes.map((s) => (
          <li key={s.id} data-step={s.id}>
            <strong>{t(`business.invest.steps.${s.id}.title`)}</strong> <span className="inv-badge">{s.ref}</span>
            <p className="inv-note">{t(`business.invest.steps.${s.id}.text`)}</p>
            <p className="inv-muted inv-note">
              {t('business.invest.contactsOf')} {s.interlocuteurs.map((c) => t(`business.invest.contacts.${c}`)).join(' · ')}
            </p>
            <ul className="trade-pieces">
              {path.pieces
                .filter((p) => p.etape === s.id)
                .map((p) => (
                  <li key={p.id} data-piece={p.id} data-obtained={p.obtenue}>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={p.obtenue} disabled={!canWrite} onChange={(ev) => act(() => api.put(`/fin/entreprise/investir/pieces/${p.id}`, { obtenue: ev.target.checked }), 'business.invest.pieceSaved')} />{' '}
                      {t(`business.invest.pieces.${p.id}`)}
                    </label>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ol>

      {path.controles?.length > 0 && (
        <>
          <h3 className="pilot-subtitle">{t('business.invest.controlesTitle')}</h3>
          <ul className="trade-pieces" id="invest-controls">
            {path.controles.map((c) => (
              <li key={c.ref} data-control={c.ref} data-state={c.etat}>
                <span className="inv-badge">{c.ref}</span> {t(`business.invest.controles.${c.ref}.${c.etat}`, { value: c.valeur, seuil: c.seuil })}
              </li>
            ))}
          </ul>
        </>
      )}

      {path.circuits.length > 0 && (
        <>
          <h3 className="pilot-subtitle">{t('business.invest.circuitsTitle')}</h3>
          <ul className="trade-pieces" id="invest-circuits">
            {path.circuits.map((c) => (
              <li key={c} data-circuit={c}>
                <span className="inv-badge">{c}</span> {t(`business.invest.circuits.${c}`)}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="pilot-subtitle">{t('business.invest.contactsTitle')}</h3>
      <ul className="trade-pieces" id="invest-contacts">
        {path.interlocuteurs.map((c) => (
          <li key={c.id} data-contact={c.id}>
            <span>
              <strong>{t(`business.invest.contacts.${c.id}`)}</strong> — {t(`business.invest.contactRoles.${c.id}`)}
            </span>
            {c.url && (
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} aria-hidden="true" /> {t('business.invest.officialSite')}
              </a>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

// « Préparer dossier »: the path, its pieces with their state and the contacts, to print or save as PDF.
function InvestDossier({ business, view, path, country, formName, onDone }) {
  const { t, i18n } = useTranslation();
  const [finish] = useState(() => onDone);
  useEffect(() => {
    document.body.classList.add('printing-document');
    const done = () => finish();
    window.addEventListener('afterprint', done);
    const timer = window.setTimeout(() => window.print(), 80);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('printing-document');
    };
  }, [finish]);
  return createPortal(
    <div className="print-sheet-root">
      <article className="print-sheet" dir={i18n.dir?.() ?? 'ltr'}>
        <header className="print-head">
          <div>
            <strong className="print-org">{business.tradeName || business.name}</strong>
          </div>
          <div className="print-title">
            <h1>{t('business.invest.dossierTitle')}</h1>
            <div>{formatDate(i18n.language, new Date().toISOString())}</div>
          </div>
        </header>
        <p>{t('business.invest.disclaimer')}</p>
        <InvestPath view={view} path={path} canWrite={false} act={() => {}} country={country} formName={formName} />
      </article>
    </div>,
    document.body,
  );
}
