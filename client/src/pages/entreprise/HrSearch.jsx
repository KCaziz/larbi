import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// REC-142 / 143 / 147 / 148 / 150 — the search inside the staff screen, with the HR rights: people, contracts, absences,
// hours, skills, trainings and, for those who read the payroll, the payslips and their variable elements. Never an amount.
const TYPES = ['employee', 'contract', 'absence', 'timesheet', 'skill', 'training', 'payslip', 'variable'];

export default function HrSearch() {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.hrSearch.${key}`, options);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [answer, setAnswer] = useState(null);
  const [failed, setFailed] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setFailed(false);
    const query = new URLSearchParams({ q: q.trim(), ...(type ? { type } : {}) }).toString();
    const result = await api.get(`/fin/entreprise/rh/recherche?${query}`).catch(() => null);
    if (!result) return setFailed(true);
    setAnswer(result);
  };
  return (
    <section aria-label={k('title')}>
      <h2>
        <Search size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <form className="business-form business-payment" onSubmit={submit}>
        <label>
          {fieldLabel(k('query'))}
          <input value={q} onChange={(e) => setQ(e.target.value)} minLength={2} maxLength={100} required />
        </label>
        <label>
          {fieldLabel(k('kind'))}
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{k('allKinds')}</option>
            {TYPES.map((x) => (
              <option key={x} value={x}>
                {k(`types.${x}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">{k('search')}</Button>
      </form>
      {failed && (
        <p className="business-empty" role="alert">
          {k('failed')}
        </p>
      )}
      {answer &&
        (answer.resultats.length === 0 ? (
          <p className="business-empty">{k('none')}</p>
        ) : (
          <>
            <p className="inv-muted">{k('count', { count: answer.total })}</p>
            <ul className="business-documents">
              {answer.resultats.map((r) => (
                <li key={`${r.type}-${r.id}`}>
                  <strong>{r.title}</strong> — {k(`types.${r.type}`)} · {String(r.subtitle ?? '').replace('|', ' · ')}
                </li>
              ))}
            </ul>
          </>
        ))}
    </section>
  );
}
