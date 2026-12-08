import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Save } from 'lucide-react';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { invalidatePublicSettings } from '../../../lib/publicSettings.js';
import Button from '../../../components/ui/Button.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import Field from '../../../components/cms/Field.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import Notice from '../../../components/ui/Notice.jsx';
import './Platform.css';
import { RuledInput } from '../../../components/fincludia/BusinessFields.jsx';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';

// The settings the rest of the application actually reads (P3-16): a fixed
// form, not a free-form key/value store — a setting nothing reads is not worth
// having, so a new one needs a real field here, not just a row in a table.
function CoreSettings({ settings, onSaved }) {
  const { t } = useTranslation();
  const byKey = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const [form, setForm] = useState({
    maintenanceMode: byKey.maintenanceMode === 'true',
    contactEmail: byKey.contactEmail ?? '',
    contactPhone: byKey.contactPhone ?? '',
    contactAddress: byKey.contactAddress ?? '',
    gaMeasurementId: byKey.gaMeasurementId ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    const gaMeasurementId = form.gaMeasurementId.trim().toUpperCase();
    if (!/^(G-[A-Z0-9]{4,15})?$/.test(gaMeasurementId)) {
      setError(t('admin.settings.gaMeasurementIdInvalid'));
      setSaving(false);
      return;
    }
    try {
      await Promise.all([
        api.post('/admin/settings', { key: 'maintenanceMode', value: String(form.maintenanceMode) }),
        api.post('/admin/settings', { key: 'contactEmail', value: form.contactEmail.trim() }),
        api.post('/admin/settings', { key: 'contactPhone', value: form.contactPhone.trim() }),
        api.post('/admin/settings', { key: 'contactAddress', value: form.contactAddress.trim() }),
        api.post('/admin/settings', { key: 'gaMeasurementId', value: gaMeasurementId }),
      ]);
      setSaved(true);
      invalidatePublicSettings();
      onSaved();
    } catch (err) {
      setError(t(errorKey(err)));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="admin-settings-grid" onSubmit={save}>
      <div className="admin-toggle-row">
        <label className="cms-check">
          <input
            type="checkbox"
            checked={form.maintenanceMode}
            onChange={(e) => setForm((f) => ({ ...f, maintenanceMode: e.target.checked }))}
          />
          {fieldLabel(t('admin.settings.maintenanceMode'))}
        </label>
      </div>
      <p className="cms-muted">{t('admin.settings.maintenanceModeHint')}</p>
      {form.maintenanceMode && <Notice variant="action-needed">{t('admin.settings.maintenanceModeActive')}</Notice>}

      <Field label={t('admin.settings.contactEmail')} htmlFor="s-email">
        <input id="s-email" type="email" maxLength={254} value={form.contactEmail} onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))} />
      </Field>
      <Field label={t('admin.settings.contactPhone')} htmlFor="s-phone">
        <RuledInput kind="phone" id="s-phone" value={form.contactPhone} onChange={(contactPhone) => setForm((f) => ({ ...f, contactPhone }))} />
      </Field>
      <Field label={t('admin.settings.contactAddress')} htmlFor="s-address">
        <textarea id="s-address" rows={2} maxLength={300} value={form.contactAddress} onChange={(e) => setForm((f) => ({ ...f, contactAddress: e.target.value }))} />
      </Field>
      {/* Google Analytics 4 (P12-06): empty = no measurement at all. */}
      <Field label={t('admin.settings.gaMeasurementId')} htmlFor="s-ga" hint={t('admin.settings.gaMeasurementIdHint')}>
        <input
          id="s-ga"
          aria-describedby="s-ga-hint"
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          placeholder="G-XXXXXXXXXX"
          value={form.gaMeasurementId}
          onChange={(e) => setForm((f) => ({ ...f, gaMeasurementId: e.target.value }))}
        />
      </Field>

      {error && (
        <p className="cms-inline-message error" role="alert">
          {error}
        </p>
      )}
      {saved && !error && <p className="cms-inline-message">{t('admin.settings.saved')}</p>}
      <Button type="submit" disabled={saving}>
        <Save size={16} strokeWidth={1.9} aria-hidden="true" />
        {saving ? t('state.sending') : t('admin.settings.save')}
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const list = useApi('/admin/settings');

  return (
    <>
      <PageToolbar title={t('admin.settings.title')} subtitle={t('admin.settings.subtitle')} />
      <div className="admin-panel">
        {/* After a save, the reload keeps the form on screen (and its « saved »
            confirmation): only the very first load shows the spinner. */}
        {list.status === 'loading' && !list.data && <LoadingState />}
        {list.status === 'error' && <ErrorState message={t('admin.settings.loadError')} onRetry={list.reload} />}
        {list.status !== 'error' && list.data && <CoreSettings settings={list.data.settings} onSaved={list.reload} />}
      </div>
    </>
  );
}
