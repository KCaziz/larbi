import { useState } from 'react';
import StampZone from '../../components/business/StampZone.jsx';
import { useTranslation } from 'react-i18next';
import { FileText, Printer } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// 2026-12-20 (the client: « le rapport doit être revu dans l'ensemble car il ne traduit pas les exigences du public
// cible. Rapport de gestion pour le statut auto-entrepreneur : obligations fiscales et sociales, situation de fin de
// l'exercice, passage à un niveau supérieur » ; « le rapport doit être selon les écritures comptables et les besoins de
// l'auto-entrepreneur »): the report is read from its register (receipts, expenses, invoices) and its tax calendar —
// nothing is typed twice.
export function AeReport({ business, onOpen, can = () => true }) {
  const { t, i18n } = useTranslation();
  const thisYear = new Date().getUTCFullYear();
  const [year, setYear] = useState(thisYear);
  const reg = useApi(`/fin/entreprise/registre?year=${year}`);
  // A member without the tax right (a reader) is not sent to the tax calendar: the server would refuse it (403).
  const tax = useApi(can('tax.read') ? `/fin/entreprise/fiscalite?year=${year}` : null);
  // The real cash on 31 December: opening cash and the owner's money included (not the receipts − expenses balance).
  const owner = useApi(`/fin/entreprise/mouvements-titulaire?year=${year}`);
  const r = reg.data;
  const c = tax.data;
  const k = (key, values) => t(`business.aeReport.${key}`, values);
  const money = (v) => (v === null || v === undefined ? '—' : formatAmount(i18n.language, v, business.currency));
  if (!r) return <LoadingState />;

  const ventes = r.factures?.resume?.ventes;
  const achats = r.factures?.resume?.achats;
  const rows = (list) =>
    list.filter(Boolean).map(([key, label, value]) => (
      <tr key={key} data-ae-report={key}>
        <th scope="row">{label}</th>
        <td>{value}</td>
      </tr>
    ));
  const echeances = c?.echeances ?? [];
  const count = (status) => echeances.filter((e) => e.status === status).length;

  return (
    <section aria-labelledby="ae-report-title" id="ae-report" className="ae-report">
      <h2 id="ae-report-title">
        <FileText size={18} aria-hidden="true" /> {k('title', { year })}
      </h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <div className="inv-actions">
        <label>
          {fieldLabel(k('year'))}
          <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
            {Array.from({ length: 6 }, (_, i) => thisYear - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="ghost" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> {k('print')}
        </Button>
      </div>

      <table className="ledger-table ledger-official" id="ae-report-activity">
        <caption>{k('activity')}</caption>
        <tbody>
          {rows([
            ['ca', k('invoiced'), money(r.chiffreAffaires.facture)],
            ['imposable', k('taxable'), money(r.caImposable?.net)],
            ['recettes', k('receipts'), money(r.totaux.recettes)],
            ['depenses', k('expenses'), money(r.totaux.depenses)],
            ['solde', k('balance'), money(r.totaux.solde)],
            ventes && ['ventes', k('salesInvoices'), k('invoicesLine', { count: ventes.nombre, paid: ventes.payees, partial: ventes.partielles, unpaid: ventes.impayees, overdue: ventes.echues })],
            achats && ['achats', k('purchaseInvoices'), k('invoicesLine', { count: achats.nombre, paid: achats.payees, partial: achats.partielles, unpaid: achats.impayees, overdue: achats.echues })],
          ])}
        </tbody>
      </table>

      {r.gestion && (
        <table className="ledger-table ledger-official" id="ae-report-management">
          <caption>{k('management')}</caption>
          <tbody>
            {rows([
              ['encaisseNet', k('collectedNet'), money(r.gestion.caEncaisseNet)],
              ['depensesNettes', k('expensesNet'), money(r.gestion.depensesNettes)],
              ['marge', k('margin'), `${money(r.gestion.marge.montant)} (${r.gestion.marge.taux === null ? k('noRate') : `${String(r.gestion.marge.taux).replace('.', ',')} %`})`],
              ['creances', k('receivables'), money(r.gestion.creances.reste)],
              ['dettes', k('payables'), money(r.gestion.dettes.reste)],
              ['apports', k('ownerMoney'), `${money(r.gestion.horsActivite.apport)} / ${money(-r.gestion.horsActivite.retrait)}`],
              ['financement', k('loans'), `${money(r.gestion.horsActivite.emprunt)} / ${money(-r.gestion.horsActivite.remb_emprunt)}`],
              ['obligations', k('paidObligations'), money(-(r.gestion.horsActivite.impot + r.gestion.horsActivite.cotisation + r.gestion.horsActivite.interets))],
              ['excedent', k('surplus'), money(r.gestion.excedent)],
              ['ouverture', k('cashOpening'), money(r.gestion.tresorerie.ouverture.total)],
              ['flux', k('cashFlows'), `${money(r.gestion.tresorerie.entrees)} / ${money(-r.gestion.tresorerie.sorties)}`],
              [
                'fin',
                k('cashEnd'),
                k('cashEndLine', {
                  total: money(r.gestion.tresorerie.fin.total),
                  bank: money(r.gestion.tresorerie.fin.banque),
                  till: money(r.gestion.tresorerie.fin.caisse),
                  change: money(r.gestion.tresorerie.variation),
                }),
              ],
            ])}
          </tbody>
        </table>
      )}

      <table className="ledger-table ledger-official" id="ae-report-obligations">
        <caption>{k('obligations')}</caption>
        <tbody>
          {rows([
            r.ifu && ['ifu', k('ifu', { base: money(r.ifu.base.net) }), r.ifu.montant === null ? '—' : money(r.ifu.montant)],
            r.casnos && ['casnos', k('casnos'), money(r.casnos.forfait)],
            r.ifu && r.casnos && r.ifu.montant !== null && ['total', k('totalDue'), money(r.ifu.montant + r.casnos.forfait)],
            c && ['declarations', k('declarations'), k('declarationsLine', { count: echeances.length, filed: count('filed'), late: count('late'), upcoming: count('upcoming') })],
          ])}
        </tbody>
      </table>
      {echeances.length > 0 && (
        <table className="ledger-table" id="ae-report-calendar">
          <caption>{k('calendar')}</caption>
          <thead>
            <tr>
              <th scope="col">{k('form')}</th>
              <th scope="col">{k('period')}</th>
              <th scope="col">{k('dueAt')}</th>
              <th scope="col">{k('state')}</th>
            </tr>
          </thead>
          <tbody>
            {echeances.map((e) => (
              <tr key={`${e.obligation}-${e.period}`} data-ae-deadline={e.status}>
                <td>{t(`tax.obligations.${e.obligation}`, { defaultValue: e.form })}</td>
                <td>{e.period}</td>
                <td>{formatDate(i18n.language, e.dueAt)}</td>
                <td>{t(`tax.status.${e.status}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <table className="ledger-table ledger-official" id="ae-report-closing">
        <caption>{k('closing', { year })}</caption>
        <tbody>
          {rows([
            ['tresorerie', k('cash'), owner.data?.tresorerie ? money(owner.data.tresorerie.fin) : '—'],
            ventes && ['creances', k('receivables'), money(ventes.reste)],
            achats && ['dettes', k('payables'), money(achats.reste)],
          ])}
        </tbody>
      </table>
      {r.nonEncaissees?.nombre > 0 && (
        <p className="inv-muted" id="ae-report-not-collected">
          <strong>{k('notCollected')}</strong> : {k('notCollectedLine', { count: r.nonEncaissees.nombre, due: money(r.nonEncaissees.reste) })}
        </p>
      )}

      <table className="ledger-table ledger-official" id="ae-report-growth">
        <caption>{k('growth')}</caption>
        <tbody>
          {rows([
            r.seuil && ['seuil', k('ceiling', { ceiling: money(r.seuil.plafond) }), `${Math.round(r.seuil.part * 1000) / 10} %`],
            r.seuil && ['avis', k('advice'), r.seuil.depasse ? k('over') : r.seuil.part >= 0.8 ? k('near') : k('under')],
          ])}
        </tbody>
      </table>
      {onOpen && (
        <p className="inv-actions">
          <Button type="button" variant="ghost" onClick={() => onOpen('transition')}>
            {k('openTransition')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => onOpen('accounting')}>
            {k('openRegister')}
          </Button>
        </p>
      )}
      <StampZone at={new Date().toISOString()} />
    </section>
  );
}
