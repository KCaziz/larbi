import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { PackContent } from '../entreprise/Investors.jsx';
import '../entreprise/Business.css';
import '../entreprise/Watch.css';

// ECR-0070 (2026-12-07): the investor pack as its recipient reads it — no account, the link only. An expired or
// revoked link says so (« Invitation expirée : révocation du lien »); the server answers no-store.
const API = import.meta.env.VITE_API_URL || '/api';

export default function InvestorPackPage() {
  const { t, i18n } = useTranslation();
  const { secret } = useParams();
  const [state, setState] = useState({ status: 'loading' });
  useDocumentMeta(t('investors.public.title'));
  useEffect(() => {
    let live = true;
    fetch(`${API}/investisseurs/dossiers/${encodeURIComponent(secret)}`, { cache: 'no-store' })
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
        <h1>{t('investors.public.title')}</h1>
        <p className="business-document-warning">{t(state.status === 'expired' ? 'investors.public.expired' : 'investors.public.missing')}</p>
      </main>
    );
  }
  const d = state.data;
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, d.contenu.organisation.devise));
  return (
    <main className="investor-public">
      <h1>
        <Link2 size={22} aria-hidden="true" /> {d.contenu.organisation.nom}
      </h1>
      <p className="watch-ref">
        {t('investors.public.meta', { number: d.numero, recipient: d.destinataire, from: formatDate(i18n.language, d.contenu.periode.du), to: formatDate(i18n.language, d.contenu.periode.au), until: formatDate(i18n.language, d.expireLe) })}
      </p>
      <PackContent content={d.contenu} money={money} fileUrl={(docId) => `${API}/investisseurs/dossiers/${encodeURIComponent(secret)}/pieces/${docId}`} />
    </main>
  );
}
