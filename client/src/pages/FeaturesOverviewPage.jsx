import { useTranslation } from 'react-i18next';
import { Check, Lock, Star, Table2 } from 'lucide-react';
import { useAuth } from '../auth/useAuth.js';
import Button from '../components/ui/Button.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Notice from '../components/ui/Notice.jsx';
import Section from '../components/ui/Section.jsx';
import './Pages.css';
import { useDocumentMeta } from '../lib/useDocumentMeta.js';

const rows = [
  { domainKey: 'features.domains.blog', visitor: 'open', standard: 'open', premium: 'open' },
  { domainKey: 'features.domains.formations', visitor: 'locked', standard: 'open', premium: 'open' },
  { domainKey: 'features.domains.tools', visitor: 'locked', standard: 'open', premium: 'open' },
  { domainKey: 'features.domains.premium', visitor: 'locked', standard: 'locked', premium: 'open' },
  // 27/12: opening a space beyond the one of the account type.
  { domainKey: 'features.domains.otherSpace', visitor: 'locked', standard: 'locked', premium: 'open' },
];

const stateIcon = { open: Check, locked: Lock };

export default function FeaturesOverviewPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isPremium = user?.accessLevel === 'premium';
  // Same title and description as the server sends (P12-06).
  useDocumentMeta(t('seo.pages.features.title'), t('seo.pages.features.description'));
  const stateLabel = { open: t('features.table.open'), locked: t('features.table.locked') };

  const renderState = (state) => {
    const Icon = stateIcon[state];
    return (
      <td>
        <span className={`chip chip-${state}`}>
          <Icon size={14} strokeWidth={2} aria-hidden="true" />
          {stateLabel[state]}
        </span>
      </td>
    );
  };

  return (
    <>
      <PageHeader icon={Table2} title={t('features.title')} subtitle={t('features.intro')} />

      <Section>
        <div className="table-wrap">
          <table className="features-table">
            <thead>
              <tr>
                <th>{t('features.table.domain')}</th>
                <th>{t('features.table.visitor')}</th>
                <th>{t('features.table.standard')}</th>
                <th>{t('features.table.premium')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.domainKey}>
                  <td>{t(row.domainKey)}</td>
                  {renderState(row.visitor)}
                  {renderState(row.standard)}
                  {renderState(row.premium)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Notice variant="info">{t('features.footNote')}</Notice>
      </Section>

      {/* 27/12: become premium. */}
      {!isPremium && (
        <Section>
          <div className="features-premium-cta">
            <Star size={28} aria-hidden="true" />
            <div>
              <h2>{t('features.premiumCta.title')}</h2>
              <p>{t('features.premiumCta.body')}</p>
            </div>
            <Button to={user ? '/app/parametres/premium' : '/inscription'} variant="primary" arrow>
              {user ? t('features.premiumCta.button') : t('features.premiumCta.signup')}
            </Button>
          </div>
        </Section>
      )}
    </>
  );
}
