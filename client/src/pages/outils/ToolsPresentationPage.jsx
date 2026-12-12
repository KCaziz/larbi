import { useTranslation } from 'react-i18next';
import { BookSearch, Briefcase, Calculator, Compass, CreditCard, FlaskConical, Landmark, Receipt, Scale, Wrench } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import '../Pages.css';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';

const tools = [
  { key: 'comparator', icon: Landmark, tone: 'tone-green', to: '/outils/comparateur', available: true },
  { key: 'workshop', icon: FlaskConical, tone: 'tone-blue', to: '/outils/atelier', available: true },
  { key: 'simulators', icon: Calculator, tone: 'tone-blue', to: '/outils/simulateurs', available: true },
  { key: 'jobOffers', icon: Briefcase, tone: 'tone-brass', to: '/outils/offres-emploi', available: true },
  { key: 'explorer', icon: Compass, tone: 'tone-green', to: '/outils/explorateur', available: true },
  { key: 'postal', icon: Landmark, tone: 'tone-green', to: '/outils/postal', available: true },
  { key: 'credit', icon: CreditCard, tone: 'tone-brass', to: '/outils/credit', available: true },
  { key: 'invoice', icon: Receipt, tone: 'tone-clay', to: '/outils/facture', available: true },
  // 2026-12-12: IFU, CNAS, CASNOS and the official activity lists.
  { key: 'fiscalSocial', icon: Landmark, tone: 'tone-blue', to: '/outils/ifu', available: true },
  { key: 'activities', icon: BookSearch, tone: 'tone-brass', to: '/outils/activites', available: true },
  // R44-07: the « Référentiel Algérie 2026 » — legal forms, publics and checklists, international circuits.
  { key: 'referentiel', icon: Scale, tone: 'tone-green', to: '/outils/formes', available: true },
];

// The showcase's presentation of the Tools (`/outils`). Inside the
// application, `/app/outils` is the single catalogue (P8-15,
// ToolsCataloguePage), which also holds the tools that read the person's own
// figures.
export default function ToolsPresentationPage() {
  const { t } = useTranslation();
  // Same title and description as the server sends (P12-06).
  useDocumentMeta(t('seo.pages.tools.title'), t('seo.pages.tools.description'));

  return (
    <>
      <PageHeader
        icon={Wrench}
        title={t('toolsPresentation.title')}
        subtitle={t('toolsPresentation.intro')}
      />

      <Section>
        <div className="feature-grid feature-grid-2">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
            <article className={`feature-card ${tool.tone}`} key={tool.key}>
              <span className="icon-badge" aria-hidden="true">
                <Icon size={22} strokeWidth={1.6} />
              </span>
              <h3>{t(`toolsPresentation.${tool.key}.title`)}</h3>
              <p>{t(`toolsPresentation.${tool.key}.body`)}</p>
              {tool.available && (
                <Button to={tool.to} variant="ghost" arrow>
                  {t('comparator.browseTheme')}
                </Button>
              )}
            </article>
            );
          })}
        </div>
        <p className="center mt-lg">{t('toolsPresentation.accessNote')}</p>
        <div className="narrow">
          <Notice variant="info">{t('toolsPresentation.notice')}</Notice>
        </div>
      </Section>
    </>
  );
}
