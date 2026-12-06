import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Cookie } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { usePublicSettings } from '../../lib/publicSettings.js';
import { CONSENT_EVENT, readConsent, saveConsent } from '../../lib/analytics.js';
import LegalDocument, { legalTexts } from './LegalDocument.jsx';
import { LEGAL_IDENTITY } from './legalIdentity.js';

// R35 (2026-12-06): « Paramètres des cookies » — the choices first (accept all, refuse all, or choose
// category by category, then save), then what each cookie is. The choice is the SAME one the consent
// banner records (lib/analytics.js): changing it here changes it everywhere, and refusing erases the
// measurement cookies at once.
function CookieChoices() {
  const { i18n } = useTranslation();
  const p = legalTexts(i18n.language).cookies.panel;
  const settings = usePublicSettings();
  const active = settings.status === 'ready' && Boolean(settings.data.gaMeasurementId);
  const [consent, setConsent] = useState(readConsent);
  const [audience, setAudience] = useState(readConsent() === 'granted');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const update = () => setConsent(readConsent());
    window.addEventListener(CONSENT_EVENT, update);
    return () => window.removeEventListener(CONSENT_EVENT, update);
  }, []);

  const record = (granted) => {
    saveConsent(granted ? 'granted' : 'denied');
    setAudience(granted);
    setSaved(true);
  };
  const brand = (text) => text.replaceAll('{{brand}}', LEGAL_IDENTITY.brand);
  const state = consent === 'granted' ? p.granted : consent === 'denied' ? p.denied : p.none;

  return (
    <section className="cookie-panel" aria-labelledby="cookie-panel-title">
      <h2 id="cookie-panel-title">{p.title}</h2>
      <div className="cookie-panel-top">
        <Button type="button" onClick={() => record(true)}>
          {p.acceptAll}
        </Button>
        <Button type="button" variant="secondary" onClick={() => record(false)}>
          {p.refuseAll}
        </Button>
      </div>

      <div className="cookie-category">
        <div>
          <h3>
            {p.essential.title} <span className="cookie-tag">{p.essential.tag}</span>
          </h3>
          <p>{p.essential.body}</p>
        </div>
        <label className="cookie-switch">
          <input type="checkbox" role="switch" checked disabled aria-label={p.essential.title} />
          {p.on}
        </label>
      </div>
      <div className="cookie-category">
        <div>
          <h3>
            {p.audience.title} <span className="cookie-tag">{p.audience.tag}</span>
          </h3>
          <p>{p.audience.body}</p>
          {!active && <p className="fin-hint">{p.inactive}</p>}
        </div>
        <label className="cookie-switch">
          <input
            type="checkbox"
            role="switch"
            checked={audience}
            onChange={(event) => {
              setAudience(event.target.checked);
              setSaved(false);
            }}
            aria-label={p.audience.title}
          />
          {audience ? p.on : p.off}
        </label>
      </div>
      <div className="cookie-category">
        <div>
          <h3>
            {p.marketing.title} <span className="cookie-tag">{p.marketing.tag}</span>
          </h3>
          <p>{brand(p.marketing.body)}</p>
        </div>
        <label className="cookie-switch">
          <input type="checkbox" role="switch" checked={false} disabled aria-label={p.marketing.title} />
          {p.off}
        </label>
      </div>

      <div className="cookie-panel-bottom">
        <Button type="button" onClick={() => record(audience)}>
          {p.save}
        </Button>
        <p role="status">{saved ? p.saved : p.current.replace('{{state}}', state)}</p>
      </div>
    </section>
  );
}

export default function CookiesPage() {
  return (
    <LegalDocument docKey="cookies" icon={Cookie} seoId="cookies">
      <CookieChoices />
    </LegalDocument>
  );
}
