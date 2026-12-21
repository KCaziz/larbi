import { useEffect, useRef, useState } from 'react';
import i18n from 'i18next';
import { api } from './api.js';

// P13-05 (2026-11-25): the official rate of the Banque d'Algérie, proposed by
// default in the import-export and diaspora screens. It only fills an EMPTY
// rate: the person keeps the hand on the rate retained, its date and source.
export function useOfficialRate(from, to, currentRate, apply) {
  const [proposed, setProposed] = useState(false);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const empty = currentRate === '' || currentRate === null || currentRate === undefined;
  const source = String(from ?? '').trim().toUpperCase();
  const target = String(to ?? '').trim().toUpperCase();

  useEffect(() => {
    if (!/^[A-Z]{3}$/.test(source) || !/^[A-Z]{3}$/.test(target) || source === target || !empty) return undefined;
    let alive = true;
    const query = new URLSearchParams({ from: source, to: target }).toString();
    api
      .get(`/fin/entreprise/cours-officiel?${query}`)
      .then((res) => {
        if (!alive || !res?.cours) return;
        applyRef.current({
          rate: String(res.cours.rate),
          rateDate: res.cours.referenceDate ? String(res.cours.referenceDate).slice(0, 10) : new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
          // R20: the source is chosen in a list; the official one has its own words there.
          rateSource: i18n.t('fields.rateSources.official'),
          // R21: kept to know, at saving, whether the person changed the rate proposed.
          officialRate: String(res.cours.rate),
          // F3d (2026-12-22): an old official rate is said so, with its age.
          officialStale: res.cours.stale ? res.cours.ageDays : null,
        });
        setProposed(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // Only when the pair of currencies changes: a rate typed by the person is never replaced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, target]);

  return proposed && !empty;
}

// R21 (2026-11-29): the person only chooses the currency and types the rate.
// The date and source of the rate are no longer asked: the official rate keeps
// the date and source the administration recorded (« Cours des devises »); a
// rate typed by the person is dated of the document (`date`) and said « typed ».
// `max`: the latest date allowed (an invoice's rate is never after its date).
export function rateOrigin(state, { date, max } = {}) {
  const typed = Number(String(state.rate ?? '').replace(',', '.'));
  const official = state.officialRate !== undefined && state.officialRate !== null && Number(String(state.officialRate).replace(',', '.')) === typed;
  const fallback = date || new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  let rateDate = official && state.rateDate ? state.rateDate : fallback;
  if (max && rateDate > max) rateDate = max;
  return { rateDate, rateSource: i18n.t(official ? 'fields.rateSources.official' : 'fields.rateSources.entered') };
}
