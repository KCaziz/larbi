import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Download, Link2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import Button from '../../components/ui/Button.jsx';
import { newIdempotencyKey } from '../../lib/organisation.js';

// SRV-0020 / SRV-0155 / SRV-0132 — an export asked for, built by the server after the answer, announced « prêt »,
// downloaded by the person or opened through a link that expires. Nothing here changes the books.
export default function BackgroundExports({ modules }) {
  const { t, i18n } = useTranslation();
  const list = useApi('/fin/entreprise/exports');
  // ECR-0016 « Planifier » (24/12): the exports taken again at each due date.
  const schedules = useApi('/fin/entreprise/exports/planifications');
  const [frequency, setFrequency] = useState('mensuel');
  const [message, setMessage] = useState(null);
  const [link, setLink] = useState(null);
  const jobs = list.data?.exports ?? [];
  const waiting = jobs.some((j) => j.etat === 'en_preparation');
  useEffect(() => {
    if (!waiting) return undefined;
    const id = setInterval(() => list.reload(), 3000);
    return () => clearInterval(id);
  }, [waiting, list]);

  const ask = async (kind, format = 'csv') => {
    setMessage(null);
    const done = await api.post('/fin/entreprise/exports', { kind, format }, { idempotencyKey: newIdempotencyKey() }).catch(() => null);
    setMessage(done ? t('backgroundExports.asked') : t('backgroundExports.failed'));
    list.reload();
  };
  const plan = async (kind) => {
    setMessage(null);
    const done = await api.post('/fin/entreprise/exports/planifications', { kind, frequency }, { idempotencyKey: newIdempotencyKey() }).catch(() => null);
    setMessage(done ? t('backgroundExports.planned') : t('backgroundExports.failed'));
    schedules.reload();
  };
  const stop = async (id) => {
    await api.delete(`/fin/entreprise/exports/planifications/${id}`).catch(() => null);
    schedules.reload();
  };
  const makeLink = async (id) => {
    const answer = await api.post(`/fin/entreprise/exports/${id}/lien`, {}).catch(() => null);
    setLink(answer?.jeton ? { id, url: `${window.location.origin}${import.meta.env.VITE_API_URL || '/api'}/exports-partages/${answer.jeton}`, until: answer.expireLe } : null);
    if (!answer?.jeton) setMessage(t('backgroundExports.failed'));
  };
  if (modules.length === 0) return null;
  return (
    <section aria-label={t('backgroundExports.title')}>
      <h3>
        <Clock size={16} aria-hidden="true" /> {t('backgroundExports.title')}
      </h3>
      <p className="inv-muted">{t('backgroundExports.intro', { days: list.data?.joursConservation ?? 7 })}</p>
      <ul className="business-late bg-export-rows">
        {modules.map((m) => (
          <li key={m.cle}>
            <span className="business-late-label">{t(`exportCenter.modules.${m.cle}`)}</span>
            <Button type="button" variant="ghost" onClick={() => ask(m.cle)}>
              {t('backgroundExports.prepare')}
            </Button>
            {/* ECR-0016: the same rows as a PDF made by the server. */}
            <Button type="button" variant="ghost" onClick={() => ask(m.cle, 'pdf')}>
              {t('backgroundExports.preparePdf')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => plan(m.cle)}>
              {t('backgroundExports.plan')}
            </Button>
          </li>
        ))}
      </ul>
      <label className="inv-muted">
        {t('backgroundExports.frequency')}{' '}
        <select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
          <option value="hebdomadaire">{t('backgroundExports.frequencies.hebdomadaire')}</option>
          <option value="mensuel">{t('backgroundExports.frequencies.mensuel')}</option>
        </select>
      </label>
      <p className="inv-muted">{t('backgroundExports.planIntro')}</p>
      {(schedules.data?.planifications ?? []).length > 0 && (
        <ul className="business-late" aria-label={t('backgroundExports.schedulesTitle')}>
          {schedules.data.planifications.map((p) => (
            <li key={p.id}>
              <span className="business-late-label">
                {t(`exportCenter.modules.${p.module}`)} — {t(`backgroundExports.frequencies.${p.frequence}`)} · {p.actif ? t('backgroundExports.nextOn', { date: new Date(p.prochaineLe).toLocaleDateString(i18n.language) }) : t(`backgroundExports.stopped.${p.arret ?? 'stopped'}`)}
              </span>
              {p.actif && (
                <Button type="button" variant="ghost" onClick={() => stop(p.id)}>
                  {t('backgroundExports.stop')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p className="inv-muted" role="status">
          {message}
        </p>
      )}
      {jobs.length > 0 && (
        <ul className="business-late">
          {jobs.map((j) => (
            <li key={j.id}>
              <span className="business-late-label">
                {t(`exportCenter.modules.${j.module}`)} — {t(`backgroundExports.state.${j.etat}`)}
                {j.etat === 'echec' || j.etat === 'interrompu' ? ` (${t('backgroundExports.askAgain')})` : ''}
              </span>
              <span className="business-late-due">
                {new Date(j.demandeLe).toLocaleString(i18n.language)}
                {j.etat === 'pret' && (
                  <>
                    {' '}
                    <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/exports/${j.id}/fichier`, j.nomFichier ?? `${j.module}.csv`)}>
                      <Download size={14} aria-hidden="true" /> {t('backgroundExports.download')}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => makeLink(j.id)}>
                      <Link2 size={14} aria-hidden="true" /> {t('backgroundExports.link')}
                    </Button>
                  </>
                )}
              </span>
              {link?.id === j.id && (
                <p className="inv-muted">
                  {t('backgroundExports.linkReady', { date: new Date(link.until).toLocaleDateString(i18n.language) })} <input readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label={t('backgroundExports.link')} />
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
