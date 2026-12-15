import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Landmark } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import { FiscalSocialTabs } from './FiscalSocialPage.jsx';
import DocumentReader from './DocumentReader.jsx';
import './FiscalSocial.css';

// R45-D (2026-12-15, complément 2): « le SCF et les états financiers à importer de l'État » — the texts the State
// published (loi 07-11, JO 74/2007; arrêté du 26 juillet 2008, JO 19/2009) as the client transcribed them in
// FINCLUDIA_PRO_SCF_Officiel_Nomenclature_Etats_Financiers: legal frame and thresholds, the blank models EF01 to
// EF07, the correspondences, the annex AN01 to AN06, the small entities (PE01 to PE04), the valuation rules, the
// working of the accounts and the 99 terms of the glossary. The nomenclature has its own page (/outils/scf).
// Published in French: shown as published, whatever the language.

export default function ScfOfficialPage() {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState({ doc: null, failed: false });
  useDocumentMeta(t('scfOfficial.title'), t('scfOfficial.intro'));
  useEffect(() => {
    let alive = true;
    import('../../data/scf/official.json')
      .then((module) => alive && setState({ doc: module.default, failed: false }))
      .catch(() => alive && setState({ doc: null, failed: true }));
    return () => {
      alive = false;
    };
  }, []);
  const doc = state.doc;
  return (
    <>
      <PageHeader icon={Landmark} title={t('scfOfficial.title')} subtitle={t('scfOfficial.intro')} />
      <Section>
        <FiscalSocialTabs current="scf-officiel" />
        <div className="narrow">
          <Notice variant="info">{t('scfOfficial.note')}</Notice>
          {!i18n.language.startsWith('fr') && <Notice variant="info">{t('docReader.frenchOnly')}</Notice>}
        </div>
        {state.failed && <ErrorState message={t('state.loadError')} onRetry={() => window.location.reload()} />}
        {!state.failed && !doc && <LoadingState />}
        {doc && (
          <>
            <ul className="doc-sources">
              {doc.sources.map((source, i) => (
                <li key={source}>
                  <a href={doc.links[i]} target="_blank" rel="noopener noreferrer" lang="fr">
                    {source}
                  </a>
                </li>
              ))}
            </ul>
            <div lang="fr" dir="ltr">
              <DocumentReader idPrefix="scfo" sections={doc.sections} />
            </div>
          </>
        )}
      </Section>
    </>
  );
}
