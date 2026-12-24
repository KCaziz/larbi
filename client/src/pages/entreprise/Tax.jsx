import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Download, FileSpreadsheet, Landmark, Undo2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { AdministrativeProgress } from './FreshnessMeasures.jsx';
import { RegimeFacts } from '../outils/RegimeGuide.jsx';

// R24 (2026-11-30, test.txt): the tax side of the books, for the organisation
// and — through the same routes, under a « finance » mandate — for its
// accounting firm. The regime (declared, by default from the public), the
// calendar of the declarations of the year with what is filed, late or to
// come, and the annual return of the regime laid out from the validated
// entries: SCF return of the real regime, G13 statement of the liberal
// professions, turnover of the G12 / G12 bis. No tax is computed here.

const REGIMES = ['ifu', 'bnc', 'irg', 'reel'];
const thisYear = new Date().getUTCFullYear();

/** R45-E: the label Startup — the day it was obtained and its renewal; while it runs the tax on the result is not paid. */
function StartupLabel({ label, write, act }) {
  const { t, i18n } = useTranslation();
  const [obtainedAt, setObtainedAt] = useState(label?.obtenuLe ?? '');
  const [renewed, setRenewed] = useState(label?.renouvele ?? false);
  const save = (event) => {
    event.preventDefault();
    act(() => api.put('/fin/entreprise/fiscalite/label', { obtainedAt: obtainedAt || null, renewed: Boolean(obtainedAt) && renewed }), 'tax.label.saved');
  };
  return (
    <form className="business-form tax-label" onSubmit={save} aria-labelledby="tax-label-title">
      <h3 id="tax-label-title" className="pilot-subtitle">
        {t('tax.label.title')}
      </h3>
      <p className="inv-muted inv-note">{t('tax.label.intro')}</p>
      {label && (
        <p className={label.actif ? 'form-status' : 'inv-muted inv-note'}>
          {t(label.actif ? 'tax.label.active' : 'tax.label.ended', { years: label.annees, date: formatDate(i18n.language, `${label.finLe}T12:00:00`) })}
        </p>
      )}
      {write && (
        <div className="business-form-row">
          <label>
            {fieldLabel(t('tax.label.obtainedAt'))}
            <input id="tax-label-at" type="date" value={obtainedAt} onChange={(e) => setObtainedAt(e.target.value)} />
          </label>
          <label className="pilot-check">
            <input id="tax-label-renewed" type="checkbox" checked={renewed} disabled={!obtainedAt} onChange={(e) => setRenewed(e.target.checked)} /> {t('tax.label.renewed')}
          </label>
          <Button type="submit" variant="secondary">
            {t('tax.label.save')}
          </Button>
        </div>
      )}
    </form>
  );
}

/** R45: the day the activity started — the G8 is due 30 days after it, and the IFU has no G12 that first year. */
function ActivityStart({ startedAt, write, act }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(startedAt ?? '');
  const save = (event) => {
    event.preventDefault();
    act(() => api.put('/fin/entreprise/fiscalite/debut-activite', { startedAt: value || null }), 'tax.start.saved');
  };
  return (
    <form className="business-form tax-start" onSubmit={save} aria-labelledby="tax-start-title">
      <h3 id="tax-start-title" className="pilot-subtitle">
        {t('tax.start.title')}
      </h3>
      <p className={startedAt ? 'inv-muted inv-note' : 'form-status tax-warning'}>{t(startedAt ? 'tax.start.intro' : 'tax.start.missing')}</p>
      {write && (
        <div className="business-form-row">
          <label>
            {fieldLabel(t('tax.start.date'))}
            <input id="tax-start-at" type="date" value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <Button type="submit" variant="secondary">
            {t('tax.start.save')}
          </Button>
        </div>
      )}
    </form>
  );
}

export function TaxSection({ can, run, currency = 'DZD' }) {
  const { t, i18n } = useTranslation();
  const [year, setYear] = useState(thisYear);
  const [returnYear, setReturnYear] = useState(thisYear - 1);
  const calendar = useApi(`/fin/entreprise/fiscalite?year=${year}`, { keep: true });
  const ret = useApi(`/fin/entreprise/fiscalite/liasse?year=${returnYear}`, { keep: true });
  const write = can('tax.write');
  const c = calendar.data;
  const money = (value) => (value === null || value === undefined ? t('tax.toComplete') : formatAmount(i18n.language, value, currency));
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) {
      calendar.reload();
      ret.reload();
    }
    return done;
  };

  const download = async () => {
    const blob = await api.getFile(`/fin/entreprise/fiscalite/liasse?year=${returnYear}&format=csv`);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fincludia-liasse-${returnYear}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!c) return calendar.status === 'error' ? null : <LoadingState />;

  return (
    <section aria-labelledby="tax-title" className="tax-section">
      <h2 id="tax-title">
        <Landmark size={18} aria-hidden="true" /> {t('tax.title')}
      </h2>
      <p className="business-blocked-intro">{t('tax.intro')}</p>
      {c.aVerifier && <p className="form-status tax-warning">{t('tax.toVerify')}</p>}

      <div className="business-form tax-regime">
        <label>
          {fieldLabel(t('tax.regime'))}
          <select
            value={c.regimeDeclare ?? ''}
            disabled={!write}
            onChange={(e) => act(() => api.put('/fin/entreprise/fiscalite/regime', { regime: e.target.value || null }), 'tax.regimeSaved')}
          >
            <option value="">{c.regime ? t('tax.byPublic', { regime: t(`tax.regimes.${c.regime}`) }) : t('tax.noRegime')}</option>
            {REGIMES.map((r) => (
              <option key={r} value={r}>
                {t(`tax.regimes.${r}`)}
              </option>
            ))}
          </select>
        </label>
        {c.regime === 'reel' && (
          <label>
            {fieldLabel(t('tax.ibsActivity'))}
            <select
              id="tax-ibs-activity"
              value={c.activiteIbs ?? ''}
              disabled={!write}
              onChange={(e) => act(() => api.put('/fin/entreprise/fiscalite/regime', { regime: c.regimeDeclare ?? null, ibsActivity: e.target.value || null }), 'tax.regimeSaved')}
            >
              <option value="">{t('tax.ibsActivities.none')}</option>
              {['production', 'btph_tourisme', 'autres'].map((a) => (
                <option key={a} value={a}>
                  {t(`tax.ibsActivities.${a}`)}
                </option>
              ))}
            </select>
          </label>
        )}
        {c.regime && <p className="inv-muted inv-note">{t(`tax.regimeHelp.${c.autoEntrepreneur && c.regime === 'ifu' ? 'ifuAe' : c.regime}`)}</p>}
      </div>
      {/* R45-E: the rates of the référentiel for this regime, the contributions, and the label Startup. */}
      {c.codeReferentiel && (
        <dl className="referentiel-facts tax-referentiel">
          <RegimeFacts fiscal={c.labelStartup ? [c.codeReferentiel, 'LABEL'] : [c.codeReferentiel]} social={c.autoEntrepreneur ? ['CASNOS_AE'] : c.salaries ? ['CASNOS', 'CNAS'] : ['CASNOS']} />
        </dl>
      )}
      {c.labelApplicable && <StartupLabel label={c.labelStartup} write={write} act={act} />}
      <ActivityStart key={c.debutActivite ?? ''} startedAt={c.debutActivite} write={write} act={act} />
      {c.tvaMensuelle && (
        <table className="ledger-table" id="tax-monthly-vat">
          <caption>{t('tax.vat.title', { year: c.annee })}</caption>
          <thead>
            <tr>
              {['month', 'collected', 'deductible', 'carried', 'due', 'credit'].map((h) => (
                <th key={h} scope="col">
                  {t(`tax.vat.${h}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.tvaMensuelle.mois.map((m) => (
              <tr key={m.mois} data-month={m.mois}>
                <th scope="row">{m.mois}</th>
                <td>{money(m.collectee)}</td>
                <td>{money(m.deductible)}</td>
                <td>{money(m.creditReporte)}</td>
                <td>{money(m.aPayer)}</td>
                <td>{money(m.creditFin)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={6} className="fin-hint">
                {t('tax.vat.note')}
              </td>
            </tr>
          </tfoot>
        </table>
      )}

      <h3 className="pilot-subtitle">
        <CalendarClock size={16} aria-hidden="true" /> {t('tax.calendar')}
      </h3>
      {/* R61-4 (MES-0143, 0205, 0230; CAL-0079): declarations filed over declarations due, never a guarantee. */}
      <AdministrativeProgress progression={c.progression} />
      <div className="business-form-row tax-toolbar">
        <label>
          {fieldLabel(t('tax.year'))}
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[thisYear - 1, thisYear, thisYear + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        {c.prochaine && (
          <p className="inv-muted inv-note">
            {t('tax.next', { what: t(`tax.obligations.${c.prochaine.obligation}`), date: formatDate(i18n.language, c.prochaine.dueAt) })}
          </p>
        )}
        {c.enRetard > 0 && <p className="form-error">{t('tax.late', { count: c.enRetard })}</p>}
        {c.obligationsOrdinales?.length > 0 && (
          <div className="fin-hint" data-tax="ordinal">
            <p>
              <strong>{t('tax.ordinal.title')}</strong> {t('tax.ordinal.intro')}
            </p>
            <ul>
              {c.obligationsOrdinales.map((o) => (
                <li key={o.cle}>{t(`tax.ordinal.items.${o.cle}`)}</li>
              ))}
            </ul>
          </div>
        )}
        {c.sourcesOfficielles?.length > 0 && (
          <p className="fin-hint" data-tax="sources">
            {t('tax.sourcesIntro')}{' '}
            {c.sourcesOfficielles.map((src, i) => (
              <span key={src.organisme}>
                {i > 0 && ' · '}
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {t(`tax.sources.${src.organisme}`)}
                </a>
              </span>
            ))}
          </p>
        )}
      </div>
      {!c.regime ? (
        <p className="business-empty">{t('tax.chooseRegime')}</p>
      ) : (
        <div className="tax-scroll">
          <table className="ledger-table tax-table">
            <thead>
              <tr>
                <th scope="col">{t('tax.cols.declaration')}</th>
                <th scope="col">{t('tax.cols.form')}</th>
                <th scope="col">{t('tax.cols.period')}</th>
                <th scope="col">{t('tax.cols.due')}</th>
                <th scope="col">{t('tax.cols.status')}</th>
                {write && <th scope="col">{t('tax.cols.action')}</th>}
              </tr>
            </thead>
            <tbody>
              {c.echeances.map((row) => (
                <tr key={`${row.obligation}-${row.period}`} className={`tax-row is-${row.status}`}>
                  <td>{t(`tax.obligations.${row.obligation}`)}</td>
                  <td dir="ltr">
                    {row.source?.url ? (
                      <a href={row.source.url} target="_blank" rel="noopener noreferrer" title={t('tax.sourceTitle', { body: t(`tax.sources.${row.source.organisme}`) })}>
                        {row.form}
                      </a>
                    ) : (
                      row.form
                    )}
                  </td>
                  <td>{row.period}</td>
                  <td>{formatDate(i18n.language, row.dueAt)}</td>
                  <td>
                    <span className={`tax-chip is-${row.status}`}>{t(`tax.status.${row.status}`)}</span>
                    {row.exonere && <span className="tax-chip is-exempt">{t('tax.label.exempt')}</span>}
                    {row.optionnel && <span className="tax-chip is-optional">{t('tax.optional')}</span>}
                    {row.siAssujetti && <span className="tax-chip is-optional">{t('tax.ifLiable')}</span>}
                    {row.filing?.reference && <small className="inv-muted"> · {row.filing.reference}</small>}
                  </td>
                  {write && (
                    <td>
                      {row.filing ? (
                        <Button variant="ghost" onClick={() => act(() => api.delete(`/fin/entreprise/fiscalite/declarations/${row.filing.id}`), 'tax.unfiled')}>
                          <Undo2 size={15} aria-hidden="true" /> {t('tax.unfile')}
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            const reference = window.prompt(t('tax.referencePrompt'));
                            if (reference === null) return;
                            act(() => api.post('/fin/entreprise/fiscalite/declarations', { obligation: row.obligation, period: row.period, ...(reference.trim() ? { reference: reference.trim().slice(0, 80) } : {}) }), 'tax.filed');
                          }}
                        >
                          {t('tax.markFiled')}
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 className="pilot-subtitle">
        <FileSpreadsheet size={16} aria-hidden="true" /> {t('tax.returnTitle')}
      </h3>
      <div className="business-form-row tax-toolbar">
        <label>
          {fieldLabel(t('tax.year'))}
          <select value={returnYear} onChange={(e) => setReturnYear(Number(e.target.value))}>
            {[thisYear - 2, thisYear - 1, thisYear].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        {ret.data?.modele && (
          <Button variant="secondary" onClick={download}>
            <Download size={15} aria-hidden="true" /> {t('tax.downloadCsv')}
          </Button>
        )}
      </div>
      <p className="inv-muted inv-note">{t(ret.data?.source === 'registre' ? 'tax.returnNoteRegister' : 'tax.returnNote')}</p>
      {!ret.data ? (
        ret.status === 'error' ? null : <LoadingState />
      ) : !ret.data.modele ? (
        <p className="business-empty">{t('tax.chooseRegime')}</p>
      ) : (
        <>
          <p className="inv-muted inv-note">{t(`tax.models.${ret.data.modele}`)}</p>
          {ret.data.vide && <p className="business-empty">{t(ret.data.source === 'registre' ? 'tax.emptyYearRegister' : 'tax.emptyYear', { year: returnYear })}</p>}
          <ReturnTables ret={ret.data} money={money} />
        </>
      )}
    </section>
  );
}

function Figures({ title, rows, money }) {
  const { t } = useTranslation();
  return (
    <div className="tax-block">
      <h4>{title}</h4>
      <dl className="firm-figures">
        {rows.map(([key, value]) => (
          <div key={key}>
            <dt>{t(`tax.lines.${key}`)}</dt>
            <dd>{money(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Detail({ title, rows, money }) {
  if (!rows?.length) return null;
  return (
    <div className="tax-block">
      <h4>{title}</h4>
      <ul className="tax-detail">
        {rows.map((r) => (
          <li key={r.compte}>
            <span dir="ltr">{r.compte}</span> <span>{r.libelle}</span> <strong>{money(r.montant)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReturnTables({ ret, money }) {
  const { t } = useTranslation();
  const tab = ret.tableaux;
  if (!tab) return null;
  if (ret.modele === 'g12') {
    return (
      <>
        <Figures
          title={t('tax.tables.turnover')}
          rows={[['realise', tab.chiffreAffaires.realise], ['anneePrecedente', tab.chiffreAffaires.anneePrecedente], ...(ret.source === 'registre' ? [['encaisse', tab.chiffreAffaires.encaisse]] : []), ...(ret.ifu?.base ? [['encaisseHT', ret.ifu.base.encaisse], ['remboursements', 0 - ret.ifu.base.remboursements || 0], ['baseIfuNette', ret.ifu.base.net]] : []), ...(ret.ifu?.montant != null ? [['ifuIndicatif', ret.ifu.montant]] : [])]}
          money={money}
        />
        {ret.source === 'registre' && ret.seuil?.depasse && <p className="business-document-warning">{t('tax.overCeiling', { ceiling: money(ret.seuil.plafond) })}</p>}
        {ret.nonEncaissees?.nombre > 0 && (
          <p className="business-document-warning" id="g12-unpaid">
            {t('business.register.unpaidNotice', { count: ret.nonEncaissees.nombre, unpaid: ret.nonEncaissees.impayees, partial: ret.nonEncaissees.partielles, due: money(ret.nonEncaissees.reste) })}
          </p>
        )}
        {ret.source !== 'registre' && <Detail title={t('tax.tables.turnoverDetail')} rows={tab.chiffreAffaires.detail} money={money} />}
      </>
    );
  }
  if (ret.modele === 'g13') {
    return (
      <>
        <Figures title={t('tax.tables.receipts')} rows={[['recettes', tab.recettes.total]]} money={money} />
        <Figures title={t('tax.tables.expenses')} rows={tab.depenses.rubriques.map((r) => [r.rubrique, r.montant])} money={money} />
        <Figures title={t('tax.tables.result')} rows={[['depenses', tab.depenses.total], ['beneficeNet', tab.resultat.beneficeNet], ...(tab.resultat.irgBrut !== undefined ? [['irgBrut', tab.resultat.irgBrut]] : [])]} money={money} />
        {tab.resultat.irgBrut !== undefined && <p className="inv-muted" id="g13-irg-note">{t('tax.g13IrgNote', { minimum: money(tab.resultat.minimumIrg) })}</p>}
        {tab.tva && <Figures title={t('tax.tables.vat')} rows={[['tvaCollectee', tab.tva.collectee], ['tvaDeductible', tab.tva.deductible], ['tvaNette', tab.tva.nette]]} money={money} />}
        {ret.source === 'registre' && <p className="inv-muted" id="g13-excl-note">{t('tax.g13ExclNote')}</p>}
      </>
    );
  }
  return (
    <>
      <Figures title={t('tax.tables.assets')} rows={Object.entries(tab.bilanActif)} money={money} />
      <Figures title={t('tax.tables.liabilities')} rows={Object.entries(tab.bilanPassif)} money={money} />
      {tab.ecartBilan !== 0 && <p className="form-error">{t('tax.unbalanced', { amount: money(tab.ecartBilan) })}</p>}
      <Figures
        title={t('tax.tables.income')}
        rows={['ventes', 'production', 'consommation', 'valeurAjoutee', 'personnel', 'impotsTaxes', 'ebe', 'resultatOperationnel', 'resultatFinancier', 'avantImpots', 'impotsResultat', 'resultatOrdinaire', 'extraordinaire', 'resultat'].map((k) => [k, tab.compteResultat[k]])}
        money={money}
      />
      {tab.stocks.lignes.length > 0 && (
        <div className="tax-block">
          <h4>{t('tax.tables.stocks')}</h4>
          <ul className="tax-detail">
            {tab.stocks.lignes.map((r) => (
              <li key={r.compte}>
                <span dir="ltr">{r.compte}</span> <span>{r.libelle}</span> <span>{t('tax.stockLine', { start: money(r.initial), end: money(r.final) })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Detail title={t('tax.tables.staff')} rows={tab.personnelImpots.personnel} money={money} />
      <Detail title={t('tax.tables.taxes')} rows={tab.personnelImpots.impotsTaxes} money={money} />
      {tab.immobilisations.lignes.length > 0 && (
        <Figures title={t('tax.tables.fixedAssets')} rows={[['cout', tab.immobilisations.totaux.cout], ['dotation', tab.immobilisations.totaux.dotation], ['valeurNette', tab.immobilisations.totaux.valeurNette]]} money={money} />
      )}
      <Figures title={t('tax.tables.taxResult')} rows={[['resultatComptable', tab.resultatFiscal.resultatComptable], ['reintegrations', tab.resultatFiscal.reintegrations], ['deductions', tab.resultatFiscal.deductions]]} money={money} />
      {tab.ibs && (
        <div id="liasse-ibs">
          {tab.ibs.taux === null ? (
            <p className="business-document-warning">{t('tax.ibs.noActivity')}</p>
          ) : (
            <>
              <Figures title={t('tax.ibs.title', { rate: Math.round(tab.ibs.taux * 100) })} rows={[['ibsBase', tab.ibs.base], ['ibsMontant', tab.ibs.montant], ['ibsAcompte', tab.ibs.acompte]]} money={money} />
              <p className="inv-muted">{t('tax.ibs.note')}</p>
            </>
          )}
        </div>
      )}
    </>
  );
}
