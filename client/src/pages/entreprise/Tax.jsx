import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Download, FileSpreadsheet, Landmark, Undo2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R24 (2026-11-30, test.txt): the tax side of the books, for the organisation
// and — through the same routes, under a « finance » mandate — for its
// accounting firm. The regime (declared, by default from the public), the
// calendar of the declarations of the year with what is filed, late or to
// come, and the annual return of the regime laid out from the validated
// entries: SCF return of the real regime, G13 statement of the liberal
// professions, turnover of the G12 / G12 bis. No tax is computed here.

const REGIMES = ['ifu', 'bnc', 'reel'];
const thisYear = new Date().getUTCFullYear();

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
        {c.regime && <p className="inv-muted inv-note">{t(`tax.regimeHelp.${c.regime}`)}</p>}
      </div>

      <h3 className="pilot-subtitle">
        <CalendarClock size={16} aria-hidden="true" /> {t('tax.calendar')}
      </h3>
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
                  <td dir="ltr">{row.form}</td>
                  <td>{row.period}</td>
                  <td>{formatDate(i18n.language, row.dueAt)}</td>
                  <td>
                    <span className={`tax-chip is-${row.status}`}>{t(`tax.status.${row.status}`)}</span>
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
      <p className="inv-muted inv-note">{t('tax.returnNote')}</p>
      {!ret.data ? (
        ret.status === 'error' ? null : <LoadingState />
      ) : !ret.data.modele ? (
        <p className="business-empty">{t('tax.chooseRegime')}</p>
      ) : (
        <>
          <p className="inv-muted inv-note">{t(`tax.models.${ret.data.modele}`)}</p>
          {ret.data.vide && <p className="business-empty">{t('tax.emptyYear', { year: returnYear })}</p>}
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
        <Figures title={t('tax.tables.turnover')} rows={[['realise', tab.chiffreAffaires.realise], ['anneePrecedente', tab.chiffreAffaires.anneePrecedente]]} money={money} />
        <Detail title={t('tax.tables.turnoverDetail')} rows={tab.chiffreAffaires.detail} money={money} />
      </>
    );
  }
  if (ret.modele === 'g13') {
    return (
      <>
        <Figures title={t('tax.tables.receipts')} rows={[['recettes', tab.recettes.total]]} money={money} />
        <Figures title={t('tax.tables.expenses')} rows={tab.depenses.rubriques.map((r) => [r.rubrique, r.montant])} money={money} />
        <Figures title={t('tax.tables.result')} rows={[['depenses', tab.depenses.total], ['beneficeNet', tab.resultat.beneficeNet]]} money={money} />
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
    </>
  );
}
