import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { formatDate } from '../../lib/format.js';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { ReportTable } from '../entreprise/Reports.jsx';
import '../entreprise/Business.css';
import '../entreprise/Watch.css';

// ECR-0151 (2026-12-07): a report as its recipient reads it — no account, the short link only. An expired or
// cancelled link says so (« Lien expiré : demander nouveau »).
const API = import.meta.env.VITE_API_URL || '/api';

export default function SharedReportPage() {
  const { t, i18n } = useTranslation();
  const { secret } = useParams();
  const [state, setState] = useState({ status: 'loading' });
  useDocumentMeta(t('reports.public.title'));
  useEffect(() => {
    let live = true;
    fetch(`${API}/rapports-partages/${encodeURIComponent(secret)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!live) return;
        if (res.status === 410) setState({ status: 'expired' });
        else if (!res.ok) setState({ status: 'missing' });
        else setState({ status: 'ok', data: await res.json() });
      })
      .catch(() => live && setState({ status: 'missing' }));
    return () => {
      live = false;
    };
  }, [secret]);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status !== 'ok') {
    return (
      <main className="investor-public">
        <h1>{t('reports.public.title')}</h1>
        <p className="business-document-warning">{t(state.status === 'expired' ? 'reports.public.expired' : 'reports.public.missing')}</p>
      </main>
    );
  }
  const d = state.data;
  return (
    <main className="investor-public">
      <h1>
        <FileSpreadsheet size={22} aria-hidden="true" /> {d.titre}
      </h1>
      <p className="watch-ref">
        {t('reports.public.meta', { organisation: d.organisation, number: d.numero, version: d.version, recipient: d.destinataire, from: formatDate(i18n.language, d.parametres.du), to: formatDate(i18n.language, d.parametres.au), until: formatDate(i18n.language, d.expireLe) })}
      </p>
      <ReportTable result={d.resultat} currency={d.resultat.source.devise} />
      <p>
        <a className="btn btn-ghost" href={`${API}/rapports-partages/${encodeURIComponent(secret)}/csv`} rel="noopener">
          <Download size={14} aria-hidden="true" /> {t('reports.download')}
        </a>
      </p>
    </main>
  );
}
