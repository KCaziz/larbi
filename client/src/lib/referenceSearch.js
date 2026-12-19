import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from './api.js';
import { countryName } from './countries.js';

// R45-A (2026-12-14): « le SCF il faut l'intégrer dans le moteur de recherche tout comme le code du registre de
// commerce et le code de l'auto-entrepreneur et celui de la micro-importation ». The search bars also find, by code
// or by words: the SCF accounts, the CNRC activity codes, the ANAE activities (the micro-importation is ANAE 080101),
// the legal forms and publics of the référentiel and the countries of the trade register. The lists are static
// files (and the public register of countries), loaded the first time something is searched; the matching is
// literal, as the rest of the search.

const normalise = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '')
    .replace(/[’']/g, ' ');

const SHORT = (language) => (['fr', 'en', 'ar'].includes(String(language).slice(0, 2)) ? String(language).slice(0, 2) : 'fr');
const scfLoaders = { fr: () => import('../data/scf/fr.json'), en: () => import('../data/scf/en.json'), ar: () => import('../data/scf/ar.json') };
const schemaLoaders = { fr: () => import('../data/scf/schemas.json'), en: () => import('../data/scf/schemas.en.json'), ar: () => import('../data/scf/schemas.ar.json') };
const refLoaders = { fr: () => import('../data/referentiel/fr.json'), en: () => import('../data/referentiel/en.json'), ar: () => import('../data/referentiel/ar.json') };

// One load per language for every search bar of the page.
const loaded = new Map();
const loadAll = (language) => {
  const lang = SHORT(language);
  if (!loaded.has(lang)) loaded.set(lang, loadLists(lang).catch((error) => {
    loaded.delete(lang);
    throw error;
  }));
  return loaded.get(lang);
};

async function loadLists(lang) {
  const [scf, anae, cnrc, ref, countries, schemas] = await Promise.all([
    scfLoaders[lang](),
    import('../data/activities/anae.json'),
    import('../data/activities/cnrc.json'),
    refLoaders[lang](),
    api.get('/tools/pays').catch(() => ({ pays: [] })),
    schemaLoaders[lang](),
  ]);
  const entry = (code, label, extra = '') => ({ code, label, hay: normalise(`${code} ${label} ${extra}`) });
  return {
    scf: scf.default.accounts.map(([code, label]) => entry(code, label)),
    anae: anae.default.rows.map(([code, fr, ar]) => ({ ...entry(code, lang === 'ar' && ar ? ar : fr, `${fr} ${ar}`) })),
    cnrc: cnrc.default.rows.map(([code, fr]) => entry(code, fr)),
    formes: ref.default.forms.map((row) => entry(row.id, row.name)),
    publics: ref.default.publics.map((row) => entry(row.id, row.name)),
    pays: countries.pays.map((row) => entry(row.iso, countryName(row, lang), `${countryName(row, 'fr')} ${countryName(row, 'en')}`)),
    // R45-D: the 185 accounting schemes of the manual (in the reader's language since I.6), by operation or by account.
    schemas: schemas.default.schemas.map((row) => entry(row.id, row.title, [...row.debit, ...row.credit].map((l) => `${l.account} ${l.label}`).join(' '))),
  };
}

const LIMIT = 5;
export const REFERENCE_GROUPS = ['scf', 'anae', 'cnrc', 'formes', 'publics', 'pays', 'schemas'];

/** Where a result leads, under the tools of the window (`/app/outils` or `/outils`). */
export function referenceLink(base, group, code, query) {
  if (group === 'anae' || group === 'cnrc') return `${base}/activites?source=${group}&q=${encodeURIComponent(code)}`;
  if (group === 'scf' || group === 'pays' || group === 'formes' || group === 'publics') return `${base}/${group}#${code}`;
  if (group === 'schemas') return `${base}/schemas-comptables#${code}`;
  return `${base}/${group}?q=${encodeURIComponent(query)}`;
}

/** The references matching a query: [{ group, items: [{ code, label }], total }]. */
export function useReferenceSearch(query) {
  const { i18n } = useTranslation();
  const lang = SHORT(i18n.language);
  const [data, setData] = useState({ lang: null, lists: null });
  const wanted = query.trim().length >= 2;

  useEffect(() => {
    if (!wanted || data.lang === lang) return undefined;
    let alive = true;
    loadAll(lang)
      .then((lists) => alive && setData({ lang, lists }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [wanted, lang, data.lang]);

  return useMemo(() => {
    if (!wanted || data.lang !== lang || !data.lists) return [];
    const text = query.trim();
    const byCode = /^\d{2,}$/.test(text);
    const words = normalise(text).split(/\s+/).filter(Boolean);
    return REFERENCE_GROUPS.map((group) => {
      const found = data.lists[group].filter((row) => (byCode ? row.code.startsWith(text) : words.every((word) => row.hay.includes(word))));
      return { group, items: found.slice(0, LIMIT), total: found.length };
    }).filter((row) => row.total > 0);
  }, [wanted, data, lang, query]);
}
