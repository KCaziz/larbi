import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt E10 (2026-12-22) — the calculation formulas (CAL-xxxx): pick one, fill what it asks, read the result with its
// unit. A missing value is named and gives « non calculé », never 0. Nothing is stored. The names come from the catalogue
// as published, in French.

const words = (key) => key.replace(/([A-Z])/g, ' $1').toLowerCase();

/** « 12 » → 12 ; « 1;2;3 » → [1,2,3] ; a JSON list or record stays what it is ; a date stays text. */
export function parseInput(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return undefined;
  if (text === 'oui' || text === 'true') return true;
  if (text === 'non' || text === 'false') return false;
  if (/^[[{]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  const asNumber = (s) => (/^-?\d+([.,]\d+)?$/.test(s.trim()) ? Number(s.trim().replace(',', '.')) : null);
  if (text.includes(';')) {
    const parts = text.split(';').map((p) => p.trim()).filter(Boolean);
    const numbers = parts.map(asNumber);
    return numbers.every((n) => n !== null) ? numbers : parts;
  }
  const n = asNumber(text);
  return n === null ? text : n;
}

function Result({ answer }) {
  const { t } = useTranslation();
  const value = answer.resultat;
  const shown = value === null ? t('business.tools.formulas.notComputed') : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return (
    <div className="inv-callout" role="status">
      <p>
        <strong>{answer.nom}</strong> — {shown} {value !== null && answer.unite ? <span className="inv-muted">({answer.unite})</span> : null}
      </p>
      {answer.avertissements.map((w) => (
        <p key={w} className="inv-muted">
          {w}
        </p>
      ))}
    </div>
  );
}

export default function FormulaCalculator() {
  const { t } = useTranslation();
  const catalogue = useApi('/fin/entreprise/formules');
  const [code, setCode] = useState('');
  const [values, setValues] = useState({});
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');

  const formulas = useMemo(() => catalogue.data?.formules ?? [], [catalogue.data]);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? formulas.filter((f) => f.nom.toLowerCase().includes(q)) : formulas;
  }, [formulas, filter]);
  const current = formulas.find((f) => f.id === code);

  if (catalogue.status === 'loading' && !catalogue.data) return <LoadingState />;

  const choose = (id) => {
    setCode(id);
    setValues({});
    setAnswer(null);
    setError(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const entrees = {};
    for (const key of [...current.entrees, ...current.optionnelles]) {
      const parsed = parseInput(values[key]);
      if (parsed !== undefined) entrees[key] = parsed;
    }
    try {
      setAnswer(await api.post(`/fin/entreprise/formules/${current.id.slice(4)}`, { entrees }));
    } catch (err) {
      setError(invoicingError(t, err));
    }
  };

  return (
    <div>
      <p className="business-blocked-intro">{t('business.tools.formulas.intro')}</p>
      <label className="pilot-inline">
        {fieldLabel(t('business.tools.formulas.search'))}
        <input id="formula-filter" value={filter} onChange={(e) => setFilter(e.target.value)} maxLength={60} />
      </label>
      <label className="pilot-inline">
        {fieldLabel(t('business.tools.formulas.choose'))}
        <select id="formula-code" value={code} onChange={(e) => choose(e.target.value)}>
          <option value="">{t('business.tools.formulas.pick')}</option>
          {shown.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nom} ({f.id.slice(4)})
            </option>
          ))}
        </select>
      </label>
      {current && (
        <form onSubmit={submit} className="inv-form" noValidate>
          <p className="inv-muted">{t('business.tools.formulas.hint')}</p>
          {[...current.entrees.map((key) => ({ key, optional: false })), ...current.optionnelles.map((key) => ({ key, optional: true }))].map(({ key, optional }) => (
            <label key={key}>
              <span className="label-text">
                {fieldLabel(words(key))}
                {optional && <span className="label-tag">{t('fincludia.optional')}</span>}
              </span>
              <input id={`formula-${key}`} value={values[key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} />
            </label>
          ))}
          <Button type="submit">{t('business.tools.formulas.compute')}</Button>
        </form>
      )}
      {error && <p role="alert" className="inv-error">{error}</p>}
      {answer && <Result answer={answer} />}
    </div>
  );
}
