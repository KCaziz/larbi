import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import Button from '../../components/ui/Button.jsx';

// TST-00084 (24/12): the invoices of a mission, each tied to the milestone it bills. Default rules, to be confirmed.
export function ProjectMission({ project, base, manage, run }) {
  const { t, i18n } = useTranslation();
  const mission = useApi(`${base}/mission`);
  const invoices = useApi(manage ? '/fin/entreprise/documents?kind=sale&docType=invoice' : null);
  const [documentId, setDocumentId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const m = mission.data;
  if (!m) return null;
  const money = (v, c = m.devise) => formatAmount(i18n.language, v, c);
  const tied = new Set(m.factures.map((f) => f.documentId));
  const free = (invoices.data?.documents ?? []).filter((d) => !tied.has(d.id) && (d.state ?? 'issued') === 'issued');
  const act = async (action, okKey) => {
    if (await run(action, okKey)) mission.reload();
  };
  return (
    <section className="project-links" aria-labelledby={`mission-${project.id}`} data-mission={project.id}>
      <h3 id={`mission-${project.id}`} className="pilot-subtitle">
        {t('projectsSpace.mission.title')}
      </h3>
      <p className="inv-muted">{t('projectsSpace.mission.intro')}</p>
      <p>
        {t('projectsSpace.mission.totals', { invoiced: money(m.totaux.facture), received: money(m.totaux.encaisse), left: money(m.totaux.reste) })}
      </p>
      {m.alertes.aFacturer > 0 && <p className="form-error">{t('projectsSpace.mission.toInvoice', { count: m.alertes.aFacturer })}</p>}
      {m.alertes.factureAvantAcceptation > 0 && <p className="form-error">{t('projectsSpace.mission.beforeAccepted', { count: m.alertes.factureAvantAcceptation })}</p>}
      {m.factures.length === 0 ? (
        <p className="business-empty">{t('projectsSpace.mission.none')}</p>
      ) : (
        <ul className="trade-pieces">
          {m.factures.map((f) => (
            <li key={f.id}>
              <span>
                <strong>{f.numero}</strong> · {money(f.total, f.devise)} · {t('projectsSpace.mission.received', { amount: money(f.encaisse, f.devise) })}
                {f.jalonId ? ` · ${m.jalons.find((j) => j.id === f.jalonId)?.libelle ?? ''}` : ''}
                {f.factureAvantAcceptation ? ` · ${t('projectsSpace.mission.earlyTag')}` : ''}
              </span>
              {manage && (
                <Button type="button" variant="ghost" onClick={() => act(() => api.delete(`${base}/mission/factures/${f.id}`), 'projectsSpace.mission.unlinked')}>
                  {t('projectsSpace.mission.unlink')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {m.jalons.length > 0 && (
        <ul className="trade-pieces" data-mission="budget">
          {m.jalons.map((j) => (
            <li key={j.id} className={j.budget.depassement ? 'is-alert' : ''}>
              <span>
                <strong>{j.libelle}</strong> · {t('projectsSpace.mission.budgetLine', { planned: j.budget.prevuCumule === null ? t('fincludia.notComputed') : money(j.budget.prevuCumule), spent: money(j.budget.depenseALaDate), date: j.budget.date })}
              </span>
              {j.budget.depassement && <span className="form-error">{t('projectsSpace.mission.overBudget')}</span>}
            </li>
          ))}
        </ul>
      )}
      {manage && free.length > 0 && (
        <form
          className="business-form-row"
          onSubmit={async (e) => {
            e.preventDefault();
            await act(() => api.post(`${base}/mission/factures`, { documentId, milestoneId: milestoneId || null }, { idempotencyKey: newIdempotencyKey() }), 'projectsSpace.mission.linked');
            setDocumentId('');
            setMilestoneId('');
          }}
        >
          <label>
            {fieldLabel(t('projectsSpace.mission.invoice'))}
            <select required value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
              <option value="">{t('projectsSpace.mission.choose')}</option>
              {free.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.number} · {d.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(`${t('projectsSpace.mission.milestone')} (${t('business.prod.optional')})`)}
            <select value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
              <option value="">{t('projectsSpace.mission.noMilestone')}</option>
              {m.jalons.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.libelle}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="ghost">
            {t('projectsSpace.mission.link')}
          </Button>
        </form>
      )}
      <p className="fin-hint">{t('projectsSpace.mission.defaultRule')}</p>
    </section>
  );
}
