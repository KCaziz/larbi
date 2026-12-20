import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { formatDate } from '../../../lib/format.js';
import { countryName, euText } from '../../../lib/countries.js';
import Button from '../../../components/ui/Button.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import Field from '../../../components/cms/Field.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import DateInput from '../../../components/ui/DateInput.jsx';

// R45-A (2026-12-14): « met une section ou un formulaire dans l'admin » — the register of countries (FATF, EU,
// agreements of Algeria) kept up to date by an administrator: the dates of reference of each list, one form per
// country (created, corrected or removed), and the history of its changes with the validator's decision.
const LISTS = ['fatfDate', 'euDate', 'euAnnouncementDate', 'auRegisterDate', 'dgdDate'];
const BLANK = {
  iso: '', nameFr: '', nameEn: '', nameAr: '', fatf: 'none', fatfMeasure: '', euListed: false, euSection: '', euChange: 'none',
  euAgreement: false, gzale: false, bilateral: false, zlecafSigned: '', zlecafRatified: '', zlecafDgd: '', note: '', source: '',
  verifiedAt: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), decision: '',
};
const formOf = (row) => Object.fromEntries(Object.keys(BLANK).map((key) => [key, row[key] ?? (typeof BLANK[key] === 'boolean' ? false : key === 'decision' ? '' : '')]));

export default function CountriesAdminPage() {
  const { t, i18n } = useTranslation();
  const register = useApi('/admin/pays');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(null);
  const [history, setHistory] = useState(null);
  const [lists, setLists] = useState(null);
  const [message, setMessage] = useState(null);

  const rows = useMemo(
    () => (register.data?.pays ?? []).map((row) => ({ ...row, name: countryName(row, i18n.language) })).sort((a, b) => a.name.localeCompare(b.name, i18n.language)),
    [register.data, i18n.language],
  );
  if (register.status === 'loading' && !register.data) return <LoadingState />;
  if (register.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={register.reload} />;
  const shown = rows.filter((row) => !query.trim() || `${row.iso} ${row.name}`.toLowerCase().includes(query.trim().toLowerCase()));
  const currentLists = lists ?? register.data.listes;
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });

  async function open(row) {
    setMessage(null);
    setForm(row ? formOf(row) : { ...BLANK });
    setHistory(null);
    if (row) setHistory((await api.get(`/admin/pays/${row.iso}/historique`)).historique);
  }

  async function save(event) {
    event.preventDefault();
    setMessage(null);
    const iso = form.iso.trim().toUpperCase();
    const body = { ...form };
    delete body.iso;
    for (const key of ['fatfMeasure', 'euSection', 'zlecafSigned', 'zlecafRatified', 'zlecafDgd', 'verifiedAt']) if (!body[key]) body[key] = null;
    try {
      await api.put(`/admin/pays/${encodeURIComponent(iso)}`, body);
      setMessage({ kind: 'ok', text: t('adminCountries.saved', { iso }) });
      setForm(null);
      register.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err)) });
    }
  }

  async function remove() {
    if (!window.confirm(t('adminCountries.confirmDelete', { iso: form.iso }))) return;
    try {
      await api.delete(`/admin/pays/${form.iso}`, { body: { decision: form.decision } });
      setMessage({ kind: 'ok', text: t('adminCountries.deleted', { iso: form.iso }) });
      setForm(null);
      register.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err)) });
    }
  }

  async function saveLists(event) {
    event.preventDefault();
    try {
      const saved = await api.put('/admin/pays-listes', currentLists);
      setLists(saved.listes);
      setMessage({ kind: 'ok', text: t('adminCountries.listsSaved') });
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err)) });
    }
  }

  const select = (key, values, empty) => (
    <select id={`country-${key}`} value={form[key]} onChange={set(key)}>
      {empty && <option value="">{t('adminCountries.none')}</option>}
      {values.map((value) => (
        <option key={value} value={value}>
          {t(`adminCountries.values.${key}.${value}`, value)}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <PageToolbar title={t('adminCountries.title')} subtitle={t('adminCountries.intro')}>
        <Button onClick={() => open(null)}>{t('adminCountries.add')}</Button>
      </PageToolbar>
      {message && (
        <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {message.text}
        </p>
      )}

      <form className="cms-form" onSubmit={saveLists}>
        <h2>{t('adminCountries.listsTitle')}</h2>
        <p className="fin-hint">{t('adminCountries.listsHint')}</p>
        {LISTS.map((key) => (
          <Field key={key} label={t(`adminCountries.lists.${key}`)} htmlFor={`lists-${key}`}>
            <DateInput id={`lists-${key}`} value={currentLists[key]} onChange={(event) => setLists({ ...currentLists, [key]: event.target.value })} required />
          </Field>
        ))}
        <Button type="submit">{t('adminCountries.saveLists')}</Button>
      </form>

      {form && (
        <form className="cms-form" onSubmit={save} id="country-form">
          <h2>{form.iso && rows.some((row) => row.iso === form.iso) ? t('adminCountries.editTitle', { iso: form.iso }) : t('adminCountries.addTitle')}</h2>
          <Field label={t('adminCountries.fields.iso')} htmlFor="country-iso" hint={t('adminCountries.isoHint')}>
            <input id="country-iso" value={form.iso} onChange={set('iso')} maxLength={2} pattern="[A-Za-z]{2}" required readOnly={rows.some((row) => row.iso === form.iso)} />
          </Field>
          <Field label={t('adminCountries.fields.fatf')} htmlFor="country-fatf">
            {select('fatf', ['none', 'grey', 'call_action'])}
          </Field>
          {form.fatf === 'call_action' && (
            <Field label={t('adminCountries.fields.fatfMeasure')} htmlFor="country-fatfMeasure">
              {select('fatfMeasure', ['countermeasures', 'vigilance'], true)}
            </Field>
          )}
          <label className="creation-tick">
            <input type="checkbox" checked={form.euListed} onChange={set('euListed')} /> {t('adminCountries.fields.euListed')}
          </label>
          {form.euListed && (
            <Field label={t('adminCountries.fields.euSection')} htmlFor="country-euSection">
              {select('euSection', ['I', 'II', 'III', 'IV'], true)}
            </Field>
          )}
          <Field label={t('adminCountries.fields.euChange')} htmlFor="country-euChange">
            {select('euChange', ['none', 'removal', 'addition'])}
          </Field>
          {['euAgreement', 'gzale', 'bilateral'].map((key) => (
            <label key={key} className="creation-tick">
              <input type="checkbox" checked={form[key]} onChange={set(key)} /> {t(`adminCountries.fields.${key}`)}
            </label>
          ))}
          <Field label={t('adminCountries.fields.zlecafDgd')} htmlFor="country-zlecafDgd" hint={t('adminCountries.zlecafHint')}>
            {select('zlecafDgd', ['cited', 'not_cited', 'divergence'], true)}
          </Field>
          {form.zlecafDgd && (
            <>
              <Field label={t('adminCountries.fields.zlecafSigned')} htmlFor="country-zlecafSigned">
                <DateInput id="country-zlecafSigned" value={form.zlecafSigned} onChange={set('zlecafSigned')} />
              </Field>
              <Field label={t('adminCountries.fields.zlecafRatified')} htmlFor="country-zlecafRatified">
                <DateInput id="country-zlecafRatified" value={form.zlecafRatified} onChange={set('zlecafRatified')} />
              </Field>
            </>
          )}
          <Field label={t('adminCountries.fields.names')} htmlFor="country-nameFr" hint={t('adminCountries.namesHint')}>
            <input id="country-nameFr" value={form.nameFr} onChange={set('nameFr')} maxLength={120} placeholder="FR" />
            <input id="country-nameEn" value={form.nameEn} onChange={set('nameEn')} maxLength={120} placeholder="EN" />
            <input id="country-nameAr" value={form.nameAr} onChange={set('nameAr')} maxLength={120} placeholder="AR" dir="rtl" />
          </Field>
          <Field label={t('adminCountries.fields.note')} htmlFor="country-note">
            <textarea id="country-note" value={form.note} onChange={set('note')} maxLength={500} rows={3} />
          </Field>
          <Field label={t('adminCountries.fields.source')} htmlFor="country-source">
            <input id="country-source" value={form.source} onChange={set('source')} maxLength={300} />
          </Field>
          <Field label={t('adminCountries.fields.verifiedAt')} htmlFor="country-verifiedAt">
            <DateInput id="country-verifiedAt" value={form.verifiedAt} onChange={set('verifiedAt')} />
          </Field>
          <Field label={t('adminCountries.fields.decision')} htmlFor="country-decision" hint={t('adminCountries.decisionHint')}>
            <input id="country-decision" value={form.decision} onChange={set('decision')} maxLength={300} />
          </Field>
          <div className="cms-row-actions">
            <Button type="submit">{t('adminCountries.save')}</Button>
            <Button variant="secondary" type="button" onClick={() => setForm(null)}>
              {t('adminCountries.cancel')}
            </Button>
            {rows.some((row) => row.iso === form.iso) && (
              <Button variant="danger" type="button" onClick={remove}>
                {t('adminCountries.delete')}
              </Button>
            )}
          </div>
          {history && (
            <>
              <h3>{t('adminCountries.historyTitle')}</h3>
              {history.length === 0 ? (
                <p className="fin-hint">{t('adminCountries.noHistory')}</p>
              ) : (
                <ul>
                  {history.map((change) => (
                    <li key={change.id}>
                      {formatDate(i18n.language, change.createdAt)} — {t(`adminCountries.actions.${change.action}`)}
                      {change.before && change.after && ` : ${changedFields(change.before, change.after).join(', ')}`}
                      {change.decision && ` — « ${change.decision} »`}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </form>
      )}

      <Field label={t('adminCountries.search')} htmlFor="countries-admin-search">
        <input id="countries-admin-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </Field>
      <table className="cms-table">
        <caption className="sr-only">{t('adminCountries.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('countries.columns.country')}</th>
            <th scope="col">{t('countries.columns.fatf')}</th>
            <th scope="col">{t('countries.columns.eu')}</th>
            <th scope="col">{t('adminCountries.fields.verifiedAt')}</th>
            <th scope="col">
              <span className="sr-only">{t('adminCountries.edit')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.iso}>
              <th scope="row">
                {row.iso} — {row.name}
              </th>
              <td>{t(`countries.fatf.${row.fatf}`)}</td>
              <td>{euText(row, t)}</td>
              <td>{row.verifiedAt ? formatDate(i18n.language, `${row.verifiedAt}T00:00:00.000Z`) : '—'}</td>
              <td>
                <Button variant="secondary" onClick={() => open(row)} aria-label={t('adminCountries.editOne', { iso: row.iso })}>
                  {t('adminCountries.edit')}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const changedFields = (before, after) => Object.keys(after).filter((key) => key !== 'updatedAt' && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
