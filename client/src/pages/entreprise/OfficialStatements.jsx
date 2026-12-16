import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R45-D (2026-12-15, complément 2): « le SCF et les états financiers à importer de l'État » — EF01, EF02 and EF03 in
// the models of the arrêté du 26 juillet 2008, for a calendar year and the one before, computed by the server
// (GET /fin/entreprise/compta/etats-officiels). The CSV is built here: nothing is sent or stored.
// R45: EF06 (cash flows, indirect method) and EF07 (changes in equity).
// test.txt C3 (2026-12-16): EF04 (income statement by function, on a convention the page states), EF05 (cash flows,
// direct method, from the counterparts of each movement of the treasury) and the annex tables AN01 to AN06 — what the
// books give is computed, what they cannot give (the subsidiaries' figures, the maturities of loans) is to complete.

const EQUITY_COLUMNS = ['capital', 'prime', 'ecartEvaluation', 'ecartReevaluation', 'reserves', 'total'];

const ANNEX = ['an01', 'an02', 'an03', 'an04', 'an05', 'an06'];

const ROW_CLASS = { titre: 'ledger-heading', 'sous-total': 'ledger-subtotal', total: 'ledger-total', 'total-general': 'ledger-total ledger-grand-total', info: 'ledger-info' };

export function OfficialStatements({ business }) {
  const { t, i18n } = useTranslation();
  const thisYear = new Date().getUTCFullYear();
  const [year, setYear] = useState(thisYear);
  const res = useApi(`/fin/entreprise/compta/etats-officiels?year=${year}`);
  const money = (v) => (v === null || v === undefined ? '' : formatAmount(i18n.language, v, business.currency));
  // A detail line at zero stays blank, as in the printed models; the totals always show.
  const cell = (line, v) => (line.nature === 'ligne' && !Math.round(v ?? 0) ? '' : money(v));
  const s = res.data;
  const label = (group, key) => t(`business.ledger.official.${group}.${key}`);
  // An annex line is a heading of the model, or an account of the books (AN04: one per participation).
  const annexLabel = (key, l) => (l.compte ? `${l.compte} · ${l.libelle}` : t(`business.ledger.official.annex.rows.${l.cle}`));

  function exportCsv() {
    const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;
    const num = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2).replace('.', ','));
    const lines = [[business.name], [t('business.ledger.official.year'), s.annee], [t('business.ledger.official.source', { source: s.source })], []];
    lines.push([t('business.ledger.official.ef01'), t('business.ledger.official.gross'), t('business.ledger.official.amort'), t('business.ledger.official.net'), t('business.ledger.official.netN1')]);
    for (const l of s.bilanActif) lines.push([label('actif', l.cle), num(l.brut), num(l.amortissements), num(l.net), num(l.netN1)]);
    for (const [title, group, rows] of [
      ['ef02', 'passif', s.bilanPassif],
      ['ef03', 'tcr', s.compteResultat],
      ['ef04', 'tcrf', s.compteResultatFonction],
      ['ef05', 'tftd', s.fluxTresorerieDirect],
      ['ef06', 'tft', s.fluxTresorerie],
    ]) {
      lines.push([], [t(`business.ledger.official.${title}`), t('business.ledger.official.amountN'), t('business.ledger.official.amountN1')]);
      for (const l of rows) lines.push([label(group, l.cle), num(l.montant), num(l.montantN1)]);
    }
    for (const key of ANNEX) {
      const table = s.annexe[key];
      lines.push([], [t(`business.ledger.official.annex.${key}.title`), ...table.colonnes.map((c) => t(`business.ledger.official.annex.columns.${c}`))]);
      for (const l of table.lignes) lines.push([annexLabel(key, l), ...table.colonnes.map((c) => (l[c] === null ? t('business.ledger.official.annex.toComplete') : num(l[c])))]);
    }
    lines.push([], [t('business.ledger.official.ef07'), ...EQUITY_COLUMNS.map((c) => label('vcp', c))]);
    for (const [period, rows] of [
      [s.annee - 1, s.variationCapitaux.n1],
      [s.annee, s.variationCapitaux.n],
    ]) {
      for (const l of rows) lines.push([`${label('vcp', l.cle)} (${period})`, ...EQUITY_COLUMNS.map((c) => num(l[c]))]);
    }
    const csv = `﻿${lines.map((line) => line.map(quote).join(';')).join('\r\n')}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `fincludia-etats-financiers-${s.annee}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const equityBlock = (period, rows) => (
    <tbody key={period}>
      <tr className={ROW_CLASS.titre}>
        <th scope="rowgroup" colSpan={EQUITY_COLUMNS.length + 1}>
          {t('business.ledger.official.vcp.period', { year: period })}
        </th>
      </tr>
      {rows.map((l) => (
        <tr key={l.cle} className={ROW_CLASS[l.nature] ?? ''} data-key={`${period}-${l.cle}`}>
          <th scope="row">{label('vcp', l.cle)}</th>
          {EQUITY_COLUMNS.map((c) => (
            <td key={c}>{cell(l, l[c])}</td>
          ))}
        </tr>
      ))}
    </tbody>
  );

  const annexTable = (key) => {
    const table = s.annexe[key];
    return (
      <div className="ledger-scroll" key={key}>
        <table className="ledger-table ledger-official" id={`official-${key}`}>
          <caption>{t(`business.ledger.official.annex.${key}.title`)}</caption>
          <thead>
            <tr>
              <th scope="col">{t('business.ledger.official.heading')}</th>
              {table.colonnes.map((c) => (
                <th scope="col" key={c}>
                  {t(`business.ledger.official.annex.columns.${c}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.lignes.length === 0 ? (
              <tr>
                <td colSpan={table.colonnes.length + 1} className="inv-muted">
                  {t('business.ledger.official.annex.none')}
                </td>
              </tr>
            ) : (
              table.lignes.map((l) =>
                l.nature === 'titre' ? (
                  <tr key={l.cle} className={ROW_CLASS.titre}>
                    <th scope="rowgroup" colSpan={table.colonnes.length + 1}>
                      {annexLabel(key, l)}
                    </th>
                  </tr>
                ) : (
                  <tr key={l.compte ?? l.cle} className={ROW_CLASS[l.nature] ?? ''} data-key={l.compte ?? l.cle}>
                    <th scope="row">{annexLabel(key, l)}</th>
                    {table.colonnes.map((c) => (
                      <td key={c} className={l[c] === null ? 'inv-muted' : undefined}>
                        {l[c] === null ? t('business.ledger.official.annex.toComplete') : cell(l, l[c])}
                      </td>
                    ))}
                  </tr>
                ),
              )
            )}
          </tbody>
        </table>
        <p className="inv-muted">{t(`business.ledger.official.annex.${key}.note`)}</p>
      </div>
    );
  };

  const years = Array.from({ length: 6 }, (_, i) => thisYear - i);
  const twoColumns = (id, group, rows) => (
    <table className="ledger-table ledger-official" id={id}>
      <caption>{t(`business.ledger.official.${id.slice('official-'.length)}`)}</caption>
      <thead>
        <tr>
          <th scope="col">{t('business.ledger.official.heading')}</th>
          <th scope="col">{t('business.ledger.official.amountN')}</th>
          <th scope="col">{t('business.ledger.official.amountN1')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) =>
          l.nature === 'titre' ? (
            <tr key={l.cle} className={ROW_CLASS.titre}>
              <th scope="rowgroup" colSpan={3}>
                {label(group, l.cle)}
              </th>
            </tr>
          ) : (
            <tr key={l.cle} className={`${ROW_CLASS[l.nature] ?? ''}${l.niveau === 2 ? ' ledger-indent' : ''}`} data-key={l.cle}>
              <th scope="row">{label(group, l.cle)}</th>
              <td>{cell(l, l.montant)}</td>
              <td>{cell(l, l.montantN1)}</td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );

  return (
    <>
      <p className="business-blocked-intro">{t('business.ledger.official.intro')}</p>
      <div className="inv-actions">
        <label className="pilot-inline">
          {fieldLabel(t('business.ledger.official.year'))}
          <select id="official-year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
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
            {t('business.ledger.official.csv')}
          </Button>
        )}
      </div>
      {res.status === 'loading' && !s ? (
        <LoadingState />
      ) : !s ? null : (
        <>
          {s.vide && <Notice variant="info">{t('business.ledger.official.empty')}</Notice>}
          <section aria-label={t('business.ledger.official.checks')} className="ledger-official-checks">
            {Math.round(s.controles.ecart) === 0 ? (
              <p className="inv-muted">{t('business.ledger.official.balanced', { amount: money(s.controles.totalActif) })}</p>
            ) : (
              <p className="business-document-warning">{t('business.ledger.official.gap', { amount: money(s.controles.ecart) })}</p>
            )}
            {(() => {
              const sheet = s.bilanPassif.find((l) => l.cle === 'resultatNet')?.montant ?? 0;
              return Math.round(sheet - s.controles.resultat) === 0 ? (
                <p className="inv-muted">{t('business.ledger.official.resultOk', { amount: money(s.controles.resultat) })}</p>
              ) : (
                <p className="business-document-warning">{t('business.ledger.official.resultGap', { tcr: money(s.controles.resultat), bilan: money(sheet) })}</p>
              );
            })()}
            {Math.round(s.controles.ecartFonction) === 0 ? (
              <p className="inv-muted">{t('business.ledger.official.functionOk')}</p>
            ) : (
              <p className="business-document-warning">{t('business.ledger.official.functionGap', { amount: money(s.controles.ecartFonction) })}</p>
            )}
            {Math.round(s.controles.ecartTresorerieDirecte) === 0 ? (
              <p className="inv-muted">{t('business.ledger.official.directOk')}</p>
            ) : (
              <p className="business-document-warning">{t('business.ledger.official.directGap', { amount: money(s.controles.ecartTresorerieDirecte) })}</p>
            )}
            {s.controles.comptesNonClasses.length > 0 && (
              <div className="business-document-warning" id="official-unclassified">
                {t('business.ledger.official.unclassified')}
                <ul>
                  {s.controles.comptesNonClasses.map((c) => (
                    <li key={c.compte}>
                      {c.compte} : {money(c.montant)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {Math.round(s.controles.ecartTresorerie) === 0 ? (
              <p className="inv-muted">{t('business.ledger.official.cashOk')}</p>
            ) : (
              <p className="business-document-warning">{t('business.ledger.official.cashGap', { amount: money(s.controles.ecartTresorerie) })}</p>
            )}
            {Math.round(s.controles.ecartCapitaux) === 0 ? (
              <p className="inv-muted">{t('business.ledger.official.equityOk')}</p>
            ) : (
              <p className="business-document-warning">{t('business.ledger.official.equityGap', { amount: money(s.controles.ecartCapitaux) })}</p>
            )}
            {s.controles.comptesNonRepris.length === 0 ? (
              <p className="inv-muted">{t('business.ledger.official.allTaken')}</p>
            ) : (
              <div className="business-document-warning">
                {t('business.ledger.official.notTaken')}
                <ul>
                  {s.controles.comptesNonRepris.map((c) => (
                    <li key={c.compte}>
                      {c.compte} · {c.libelle} : {money(c.solde)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          <table className="ledger-table ledger-official" id="official-ef01">
            <caption>{t('business.ledger.official.ef01')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('business.ledger.official.heading')}</th>
                <th scope="col">{t('business.ledger.official.gross')}</th>
                <th scope="col">{t('business.ledger.official.amort')}</th>
                <th scope="col">{t('business.ledger.official.net')}</th>
                <th scope="col">{t('business.ledger.official.netN1')}</th>
              </tr>
            </thead>
            <tbody>
              {s.bilanActif.map((l) =>
                l.nature === 'titre' ? (
                  <tr key={l.cle} className={ROW_CLASS.titre}>
                    <th scope="rowgroup" colSpan={5}>
                      {label('actif', l.cle)}
                    </th>
                  </tr>
                ) : (
                  <tr key={l.cle} className={`${ROW_CLASS[l.nature] ?? ''}${l.niveau === 2 ? ' ledger-indent' : ''}`} data-key={l.cle}>
                    <th scope="row">{label('actif', l.cle)}</th>
                    <td>{cell(l, l.brut)}</td>
                    <td>{cell(l, l.amortissements)}</td>
                    <td>{cell(l, l.net)}</td>
                    <td>{cell(l, l.netN1)}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {twoColumns('official-ef02', 'passif', s.bilanPassif)}
          {twoColumns('official-ef03', 'tcr', s.compteResultat)}
          {twoColumns('official-ef04', 'tcrf', s.compteResultatFonction)}
          <p className="inv-muted">{t('business.ledger.official.functionConvention')}</p>
          {twoColumns('official-ef05', 'tftd', s.fluxTresorerieDirect)}
          <p className="inv-muted">{t('business.ledger.official.directConvention')}</p>
          {twoColumns('official-ef06', 'tft', s.fluxTresorerie)}
          <p className="inv-muted">{t('business.ledger.official.tftConvention')}</p>
          <div className="ledger-scroll">
            <table className="ledger-table ledger-official" id="official-ef07">
              <caption>{t('business.ledger.official.ef07')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('business.ledger.official.vcp.movement')}</th>
                  {EQUITY_COLUMNS.map((c) => (
                    <th scope="col" key={c}>
                      {label('vcp', c)}
                    </th>
                  ))}
                </tr>
              </thead>
              {equityBlock(s.annee - 1, s.variationCapitaux.n1)}
              {equityBlock(s.annee, s.variationCapitaux.n)}
            </table>
          </div>
          <h3 className="pilot-subtitle" id="official-annex">
            {t('business.ledger.official.annex.title')}
          </h3>
          <p className="inv-muted">{t('business.ledger.official.annex.intro')}</p>
          {ANNEX.map(annexTable)}
          <Notice variant="info">{t('business.ledger.official.notAutomated')}</Notice>
          <p className="inv-muted">{t('business.ledger.official.source', { source: s.source })}</p>
          <Notice variant="info">{t('business.ledger.notCertified')}</Notice>
        </>
      )}
    </>
  );
}
