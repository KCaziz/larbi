import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Scale } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R25-07 (2026-12-01, the client): the conditions of the banks are only seen
// through a comparison. The person names their own establishment, then one or
// two others (three at most); the choice lives in the address (?banques=a,b,c)
// so that it follows from one rubric to another and survives a reload.
export const NOT_LISTED = 'absent';
export const MAX_OTHERS = 2;

/** The establishments chosen in the address: [] when there is no comparison yet. */
export function useChosenBanks() {
  const [params, setParams] = useSearchParams();
  const ids = useMemo(() => (params.get('banques') ?? '').split(',').filter(Boolean), [params]);
  const choose = (next) =>
    setParams(
      (previous) => {
        const copy = new URLSearchParams(previous);
        if (next.length > 0) copy.set('banques', next.join(','));
        else copy.delete('banques');
        return copy;
      },
      { replace: false },
    );
  return [ids, choose];
}

/** `?banques=…` to carry the choice to another page of the comparator. */
export const banksQuery = (ids) => (ids.length > 0 ? `?banques=${ids.join(',')}` : '');

/**
 * banks: [{ id, name, available? }] — `available: false` when the referential
 * has nothing for that establishment in the page's rubric (or segment).
 */
export default function BankChoice({ banks, chosen, onCompare, scope = null }) {
  const { t } = useTranslation();
  const [mine, setMine] = useState(chosen[0] ?? '');
  const [others, setOthers] = useState([chosen[1] ?? '', chosen[2] ?? '']);
  const [error, setError] = useState(null);
  useEffect(() => {
    setMine(chosen[0] ?? '');
    setOthers([chosen[1] ?? '', chosen[2] ?? '']);
  }, [chosen]);

  const nameOf = (id) => banks.find((bank) => bank.id === id)?.name ?? '';
  const myBank = banks.find((bank) => bank.id === mine) ?? null;
  const notListed = mine === NOT_LISTED;
  // The others: only establishments that have something to compare here.
  const candidates = banks.filter((bank) => bank.id !== mine && bank.available !== false);

  function submit(event) {
    event.preventDefault();
    const picked = [...new Set(others.filter(Boolean))];
    const ids = notListed ? picked : [mine, ...picked].filter(Boolean);
    if (!mine) return setError(t('comparator.choice.errorMine'));
    if (ids.length < 2) return setError(t(notListed ? 'comparator.choice.errorTwoOthers' : 'comparator.choice.errorOther'));
    setError(null);
    onCompare(ids);
  }

  return (
    <form className="bank-choice" onSubmit={submit} noValidate aria-labelledby="bank-choice-title">
      <h2 id="bank-choice-title" className="bank-choice-title">
        <Scale size={18} aria-hidden="true" />
        {t('comparator.choice.title')}
      </h2>
      <p className="bank-choice-intro">{t('comparator.choice.intro')}</p>

      <div className="bank-choice-fields">
        <div className="form-field">
          <label htmlFor="bank-mine">{fieldLabel(t('comparator.choice.mine'))}</label>
          <select id="bank-mine" value={mine} onChange={(e) => setMine(e.target.value)}>
            <option value="">{t('comparator.choice.pick')}</option>
            {banks.map((bank) => (
              <option key={bank.id} value={bank.id}>
                {bank.name}
              </option>
            ))}
            <option value={NOT_LISTED}>{t('comparator.choice.notListed')}</option>
          </select>
        </div>
        {[0, 1].map((index) => (
          <div className="form-field" key={index}>
            <label htmlFor={`bank-other-${index}`}>{fieldLabel(t(index === 0 ? 'comparator.choice.other' : 'comparator.choice.third'))}</label>
            <select
              id={`bank-other-${index}`}
              value={others[index]}
              onChange={(e) => setOthers((previous) => previous.map((value, i) => (i === index ? e.target.value : value)))}
            >
              <option value="">{t(index === 0 ? 'comparator.choice.pick' : 'comparator.choice.none')}</option>
              {candidates
                .filter((bank) => bank.id !== others[1 - index])
                .map((bank) => (
                  <option key={bank.id} value={bank.id}>
                    {bank.name}
                  </option>
                ))}
            </select>
          </div>
        ))}
      </div>

      {notListed && <Notice variant="info">{t('comparator.choice.notListedBody')}</Notice>}
      {myBank && myBank.available === false && (
        <Notice variant="info">{t(scope === 'segment' ? 'comparator.choice.missingSegment' : 'comparator.choice.missingTheme', { bank: myBank.name })}</Notice>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="bank-choice-actions">
        <Button type="submit">{t('comparator.choice.compare')}</Button>
        {chosen.length > 0 && (
          <span className="bank-choice-current">{t('comparator.choice.current', { banks: chosen.map(nameOf).filter(Boolean).join(' · ') })}</span>
        )}
      </div>
    </form>
  );
}
