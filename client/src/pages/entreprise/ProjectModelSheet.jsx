import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt V2-J, GP03 to GP10 (2026-12-23) — the sheet of a model: the sections of its requirements, drawn from what the
// server describes, and the checks the server computes from them. The screen never computes a figure of its own.

const toCents = (v) => (v === '' || v === null || v === undefined ? undefined : Math.round(Number(String(v).replace(',', '.')) * 100));
const toNumber = (v) => (v === '' || v === null || v === undefined ? undefined : Number(String(v).replace(',', '.')));

export default function ProjectModelSheet({ base, currency = 'DZD' }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.modelSheet.${key}`, options);
  const sheet = useApi(`${base}/modele`);
  const data = sheet.data;
  const [file, setFile] = useState({});
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (data?.applicable) setFile(data.donnees ?? {});
  }, [data]);
  if (!data?.applicable) return null;
  const money = (cents) => formatAmount(i18n.language, cents, currency);
  const shown = (check) => {
    if (check.valeur === null || check.valeur === undefined) return null;
    if (check.unite === 'DZD') return money(check.valeur);
    if (check.unite === '%') return `${check.valeur} %`;
    return `${check.valeur} ${check.unite ?? ''}`.trim();
  };
  const setRecord = (id, key, value) => setFile((f) => {
    const record = { ...(f[id] ?? {}) };
    if (value === undefined) delete record[key];
    else record[key] = value;
    return { ...f, [id]: record };
  });
  const setRow = (id, index, key, value) => setFile((f) => {
    const rows = [...(f[id] ?? [])];
    const row = { ...rows[index] };
    if (value === undefined) delete row[key];
    else row[key] = value;
    rows[index] = row;
    return { ...f, [id]: rows };
  });
  const control = (field, value, onChange, name) => {
    const common = { id: name };
    switch (field.type) {
      case 'bool':
        return <input {...common} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />;
      case 'select':
        return (
          <select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}>
            <option value="">{k('unknown')}</option>
            {field.options.map((o) => (
              <option key={o} value={o}>{t(`business.modelSheet.option.${o}`, { defaultValue: o })}</option>
            ))}
          </select>
        );
      case 'date':
        return <input {...common} type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)} />;
      case 'amount':
        return <input {...common} inputMode="decimal" value={value === undefined ? '' : value / 100} onChange={(e) => onChange(toCents(e.target.value))} />;
      case 'int':
        return <input {...common} inputMode="numeric" value={value ?? ''} onChange={(e) => { const n = toNumber(e.target.value); onChange(n === undefined ? undefined : Math.round(n)); }} />;
      case 'pct':
        return <input {...common} inputMode="decimal" value={value ?? ''} onChange={(e) => onChange(toNumber(e.target.value))} />;
      default:
        return <input {...common} maxLength={500} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)} />;
    }
  };
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await api.put(`${base}/modele`, { data: file }, { ifMatch: data.version });
      setSaved(true);
      sheet.reload();
    } catch (err) {
      const reason = err instanceof ApiError ? err.details?.reason : null;
      setError(['invalidField', 'invalidSection', 'projectOver'].includes(reason) ? k(`errors.${reason}`) : invoicingError(t, err));
    }
  };
  return (
    <div className="dia-shares" id="project-model-sheet">
      <h3 className="pilot-subtitle">
        <ClipboardList size={16} aria-hidden="true" /> {k('title', { model: data.modele })}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {error && <p role="alert" className="business-error">{error}</p>}
      {saved && <p role="status" className="inv-muted">{k('saved')}</p>}
      <form onSubmit={save} className="business-form">
        {data.sections.map((section) => {
          const check = data.controles.find((c) => c.id === section.id);
          return (
            <fieldset key={section.id} data-section={section.id}>
              <legend>{section.title}</legend>
              {section.list ? (
                <>
                  {(file[section.id] ?? []).map((row, index) => (
                    <div className="business-form-row" key={`${section.id}.${index}`}>
                      {section.fields.map((field) => (
                        <label key={field.key}>
                          {fieldLabel(field.label)}
                          {control(field, row[field.key], (v) => setRow(section.id, index, field.key, v), `${section.id}-${index}-${field.key}`)}
                        </label>
                      ))}
                      <Button type="button" variant="ghost" onClick={() => setFile((f) => ({ ...f, [section.id]: f[section.id].filter((_, i) => i !== index) }))}>{k('remove')}</Button>
                    </div>
                  ))}
                  <Button type="button" variant="secondary" onClick={() => setFile((f) => ({ ...f, [section.id]: [...(f[section.id] ?? []), {}] }))}>{k('add')}</Button>
                </>
              ) : (
                <div className="business-form-row">
                  {section.fields.map((field) => (
                    <label key={field.key}>
                      {fieldLabel(field.label)}
                      {control(field, file[section.id]?.[field.key], (v) => setRecord(section.id, field.key, v), `${section.id}-${field.key}`)}
                    </label>
                  ))}
                </div>
              )}
              {check && (
                <p className="inv-muted" data-check={check.etat} role={check.etat === 'bloque' ? 'alert' : 'status'}>
                  <strong>{k(`state.${check.etat}`)}</strong>
                  {shown(check) ? ` · ${shown(check)}` : ''} — {check.note}
                </p>
              )}
            </fieldset>
          );
        })}
        <Button type="submit">{k('save')}</Button>
      </form>
    </div>
  );
}
