import { useTranslation } from 'react-i18next';
import { BookOpen, Check, Clock, GraduationCap, LayoutGrid, Star } from 'lucide-react';
import { useAuth } from '../../auth/useAuth.js';
import OffersList from '../../components/payments/OffersList.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import { formatDate } from '../../lib/format.js';
import '../Pages.css';
import './Premium.css';

// 27/12: what premium adds, the account's status (paid, free trial with its
// end, or standard) and the offers. Premium adds premium articles and
// formations and the opening of another space; the space of one's own account
// type stays free.
const BENEFITS = [
  { key: 'blog', icon: BookOpen },
  { key: 'formations', icon: GraduationCap },
  { key: 'spaces', icon: LayoutGrid },
];

export default function PremiumAccessPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const source = user.accessLevel === 'premium' ? (user.premiumSource ?? 'paid') : null;
  const daysLeft = source === 'trial' && user.trialEndsAt ? Math.max(0, Math.ceil((new Date(user.trialEndsAt) - Date.now()) / 86400000)) : null;

  return (
    <>
      <PageHeader icon={Star} title={t('account.premium.title')} subtitle={t('account.premium.pageIntro')} />
      <div className="settings-page premium-page">
        <section className={`premium-status premium-status-${source ?? 'standard'}`} aria-labelledby="premium-status-title">
          <span className="premium-status-icon" aria-hidden="true">
            {source === 'trial' ? <Clock size={22} /> : <Star size={22} />}
          </span>
          <div>
            <h2 id="premium-status-title">
              {source === 'paid' ? t('account.premium.statusPaid') : source === 'trial' ? t('account.premium.statusTrial') : t('account.premium.statusStandard')}
            </h2>
            <p>
              {source === 'paid'
                ? t('account.premium.statusPaidBody')
                : source === 'trial'
                  ? t('account.premium.statusTrialBody', { date: formatDate(i18n.language, user.trialEndsAt), count: daysLeft ?? 0 })
                  : t('account.premium.statusStandardBody')}
            </p>
          </div>
        </section>

        <section className="premium-benefits" aria-labelledby="premium-benefits-title">
          <h2 id="premium-benefits-title">{t('account.premium.benefitsTitle')}</h2>
          <ul>
            {BENEFITS.map(({ key, icon: Icon }) => (
              <li key={key}>
                <span className="premium-benefit-icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <div>
                  <strong>{t(`account.premium.benefits.${key}.title`)}</strong>
                  <p>{t(`account.premium.benefits.${key}.body`)}</p>
                </div>
                {source && <Check size={18} className="premium-benefit-on" aria-label={t('account.premium.included')} />}
              </li>
            ))}
          </ul>
          <p className="form-hint">{t('account.premium.freeNote')}</p>
        </section>

        {/* Offers to become premium (P3-09), also during a trial so it can be kept. */}
        {source !== 'paid' && <OffersList />}
      </div>
    </>
  );
}
