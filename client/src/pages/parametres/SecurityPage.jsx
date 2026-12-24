import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bell, Download, KeyRound, Languages, ShieldCheck } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { matches } from '../../lib/textMatch.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import LanguageSwitcher from '../../components/ui/LanguageSwitcher.jsx';
import Notice from '../../components/ui/Notice.jsx';
import { DevicesList, ExportForm } from '../trust/TrustCenterPage.jsx';
import '../trust/Trust.css';

// R56-12 — ECR-0015 « Paramètres et sécurité » (every space): the preferences, the connected devices, the access journal and the
// consents, gathered on one screen. Each part reuses what the account already had (the devices, the export, the notifications);
// what is new is the journal of what happened to the account, and the consents given, with their dates.
export default function SecurityPage() {
  const { t, i18n } = useTranslation();
  useDocumentMeta(t('securityCenter.title'), t('securityCenter.intro'));
  const overview = useApi('/fin/confiance/securite');
  const devices = useApi('/fin/confiance/appareils');
  const [message, setMessage] = useState(null);
  // REC-095 (24/12): the journal is searched by the words of its kind (in the language shown) and by month.
  const [journalQ, setJournalQ] = useState('');
  const [journalMonth, setJournalMonth] = useState('');
  const announce = (kind, text) => setMessage({ kind, text });
  if (overview.status === 'loading' && !overview.data) return <LoadingState />;
  if (overview.status === 'error' || !overview.data) return <ErrorState message={t('state.loadError')} onRetry={overview.reload} />;
  const { compte, profilIncomplet, organisations, journal, consentements } = overview.data;
  const when = (date) => new Date(date).toLocaleString(i18n.language);

  return (
    <>
      <PageHeader icon={ShieldCheck} title={t('securityCenter.title')} subtitle={t('securityCenter.intro')} maxWidth={760} />
      <div className="trust-page">
        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}
        {profilIncomplet.length > 0 && (
          <Notice variant="action-needed">
            {t('securityCenter.incomplete', { fields: profilIncomplet.map((f) => t(`securityCenter.fields.${f}`)).join(', ') })}{' '}
            <Link to="/app/parametres/profil">{t('securityCenter.complete')}</Link>
          </Notice>
        )}

        <h2>
          <Languages size={18} aria-hidden="true" /> {t('securityCenter.preferences.title')}
        </h2>
        <p className="fin-hint">{t('securityCenter.preferences.intro')}</p>
        <div className="trust-inline-form">
          <span>{t('securityCenter.preferences.language')}</span>
          <LanguageSwitcher />
        </div>
        <p>
          <Bell size={15} aria-hidden="true" /> <Link to="/app/notifications">{t('securityCenter.preferences.notifications')}</Link>
        </p>
        {organisations.length > 0 && (
          <ul className="trust-devices">
            {organisations.map((o) => (
              <li key={o.id}>
                <span>
                  <strong>{o.nom}</strong>
                  <span className="fin-hint">
                    {' '}
                    — {t('securityCenter.preferences.currency')} : {o.devise} · {t('securityCenter.preferences.timezone')} : {o.fuseau}
                  </span>
                </span>
                <span className="trust-tag">{o.peutModifier ? t('securityCenter.preferences.canEdit') : t('securityCenter.preferences.readOnly')}</span>
              </li>
            ))}
          </ul>
        )}
        {organisations.length > 0 && <p className="fin-hint">{t('securityCenter.preferences.orgRule')}</p>}

        <h2>
          <KeyRound size={18} aria-hidden="true" /> {t('securityCenter.security.title')}
        </h2>
        <p>
          {compte.mfa ? t('securityCenter.security.mfaOn', { date: new Date(compte.mfaDepuis).toLocaleDateString(i18n.language) }) : t('securityCenter.security.mfaOff')}{' '}
          <Link to="/app/parametres/profil">{t('securityCenter.security.manage')}</Link>
        </p>
        <p className="fin-hint">{t('securityCenter.security.confirmation')}</p>
        <h3>{t('trust.devicesTitle')}</h3>
        {devices.data?.disponible && (
          <DevicesList
            data={devices.data}
            t={t}
            language={i18n.language}
            onDone={(text) => {
              announce('ok', text);
              devices.reload();
              overview.reload();
            }}
            onError={(text) => announce('error', text)}
          />
        )}

        <h2>{t('securityCenter.journal.title')}</h2>
        <p className="fin-hint">{t('securityCenter.journal.intro')}</p>
        {journal.length > 0 && (
          <div className="business-form-row" role="search">
            <label>
              {t('securityCenter.journal.search')}
              <input type="search" value={journalQ} maxLength={60} onChange={(e) => setJournalQ(e.target.value)} />
            </label>
            <label>
              {t('securityCenter.journal.month')}
              <input type="month" value={journalMonth} onChange={(e) => setJournalMonth(e.target.value)} />
            </label>
          </div>
        )}
        {journal.length === 0 ? (
          <p className="fin-hint">{t('securityCenter.journal.empty')}</p>
        ) : (
          <ul className="trust-devices">
            {journal
              .filter((e) => matches(journalQ, t(`securityCenter.journal.kinds.${e.type}`), e.type))
              .filter((e) => !/^\d{4}-\d{2}$/.test(journalMonth) || String(e.date).startsWith(journalMonth))
              .map((e) => (
              <li key={e.id}>
                <span>{t(`securityCenter.journal.kinds.${e.type}`)}</span>
                <span className="fin-hint">{when(e.date)}</span>
              </li>
            ))}
          </ul>
        )}

        <h2>{t('securityCenter.consents.title')}</h2>
        {consentements.length === 0 ? (
          <p className="fin-hint">{t('securityCenter.consents.empty')}</p>
        ) : (
          <ul className="trust-devices">
            {consentements.map((c, i) => (
              <li key={`${c.canal}-${c.date}-${i}`}>
                <span>
                  {t(`securityCenter.consents.channels.${c.canal}`)} — {t(`securityCenter.consents.kinds.${c.type}`)}
                  {c.version ? ` (${c.version})` : ''}
                </span>
                <span className="fin-hint">{when(c.date)}</span>
              </li>
            ))}
          </ul>
        )}

        <h2>
          <Download size={18} aria-hidden="true" /> {t('trust.exportTitle')}
        </h2>
        <p className="fin-hint">{t('trust.exportHint')}</p>
        <ExportForm
          t={t}
          onDone={(text) => {
            announce('ok', text);
            overview.reload();
          }}
          onError={(text) => announce('error', text)}
        />
        <p className="fin-hint">
          <Link to="/app/parametres/confiance">{t('securityCenter.moreData')}</Link>
        </p>
      </div>
    </>
  );
}
