import { useState } from 'react';
import { Mail, MapPin, MessageSquare, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, errorKey } from '../lib/api.js';
import { usePublicSettings } from '../lib/publicSettings.js';
import PageHeader from '../components/layout/PageHeader.jsx';
import Button from '../components/ui/Button.jsx';
import Notice from '../components/ui/Notice.jsx';
import Section from '../components/ui/Section.jsx';
import './Pages.css';
import { useDocumentMeta } from '../lib/useDocumentMeta.js';
import { track } from '../lib/analytics.js';
import { fieldLabel } from '../lib/fieldLabel.jsx';

const initialForm = { name: '', email: '', message: '' };

export default function ContactPage() {
  const { t } = useTranslation();
  // Same title and description as the server sends (P12-06).
  useDocumentMeta(t('seo.pages.contact.title'), t('seo.pages.contact.description'));
  const [form, setForm] = useState(initialForm);
  const [status, setStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  // Filled in by the admin panel (P3-16, "Paramètres") once the client provides
  // real contact details; until then the honest notice below is shown instead.
  const settings = usePublicSettings();
  const live = settings.status === 'ready' ? settings.data : null;
  const hasContact = live && (live.contactPhone || live.contactEmail || live.contactAddress);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim() || !form.email || !form.message.trim()) {
      setStatus({ type: 'error', text: t('contact.errors.required') });
      return;
    }

    setStatus(null);
    setSubmitting(true);
    try {
      await api.post('/contact', form);
      track('generate_lead', { form: 'contact' });
      setForm(initialForm);
      setStatus({ type: 'success', text: t('contact.status.sent') });
    } catch (err) {
      setStatus({ type: 'error', text: t(errorKey(err)) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader icon={Mail} title={t('contact.title')} subtitle={t('contact.intro')} />

      <Section>
        <div className="contact-layout">
          <article className="feature-card tone-blue">
            <span className="icon-badge" aria-hidden="true">
              <MessageSquare size={22} strokeWidth={1.6} />
            </span>
            <h3>{t('contact.asideTitle')}</h3>
            {hasContact ? (
              <ul className="contact-direct">
                {live.contactPhone && (
                  <li>
                    <Phone size={16} strokeWidth={1.8} aria-hidden="true" />
                    <a href={`tel:${live.contactPhone.replace(/\s+/g, '')}`}>{live.contactPhone}</a>
                  </li>
                )}
                {live.contactEmail && (
                  <li>
                    <Mail size={16} strokeWidth={1.8} aria-hidden="true" />
                    <a href={`mailto:${live.contactEmail}`}>{live.contactEmail}</a>
                  </li>
                )}
                {live.contactAddress && (
                  <li>
                    <MapPin size={16} strokeWidth={1.8} aria-hidden="true" />
                    <span>{live.contactAddress}</span>
                  </li>
                )}
              </ul>
            ) : (
              <Notice variant="action-needed">{t('contact.notice')}</Notice>
            )}
          </article>

          <div className="form-card">
            <h2>{t('contact.formTitle')}</h2>
            <form className="form-stack" onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label htmlFor="name">{fieldLabel(t('contact.form.name'))}</label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleChange}
                />
              </div>
              <div className="form-field">
                <label htmlFor="email">{fieldLabel(t('contact.form.email'))}</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                />
              </div>
              <div className="form-field">
                <label htmlFor="message">{fieldLabel(t('contact.form.message'))}</label>
                <textarea
                  id="message"
                  name="message"
                  rows={6}
                  value={form.message}
                  onChange={handleChange}
                />
              </div>
              {status && (
                <p
                  className={`form-status ${status.type === 'error' ? 'form-status-error' : ''}`}
                  role={status.type === 'error' ? 'alert' : 'status'}
                >
                  {status.text}
                </p>
              )}
              <Button type="submit" disabled={submitting}>
                {submitting ? t('state.sending') : t('contact.form.submit')}
              </Button>
            </form>
          </div>
        </div>
      </Section>
    </>
  );
}
