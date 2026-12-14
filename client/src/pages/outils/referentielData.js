import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// R45-0 (2026-12-14): forms J01–J21, publics P01–P17 (« Référentiel juridique, fiscal et comptable 2026 »), C-BASE,
// sources S01–S24. R44-07 (2026-12-12): the client’s « Référentiel Algérie 2026 », second lot — legal forms, publics
// (P01–P21), international circuits (I01–I13) and checklists (198 actions). Generated from the client's workbook
// (complement/FINCLUDIA_PRO_Referentiel_Formes_Publics_Fiscal_Social_2026.xlsx), one static file per language,
// loaded on demand: no request to the server, and the identifiers are those of the workbook.
const loaders = {
  fr: () => import('../../data/referentiel/fr.json'),
  en: () => import('../../data/referentiel/en.json'),
  ar: () => import('../../data/referentiel/ar.json'),
};

export const languageOf = (language) => (loaders[String(language).slice(0, 2)] ? String(language).slice(0, 2) : 'fr');

/** The référentiel in the language of the interface: { data, failed }. */
export function useReferentiel() {
  const { i18n } = useTranslation();
  const lang = languageOf(i18n.language);
  const [state, setState] = useState({ lang: null, data: null, failed: false });
  useEffect(() => {
    let alive = true;
    loaders[lang]()
      .then((module) => alive && setState({ lang, data: module.default, failed: false }))
      .catch(() => alive && setState({ lang, data: null, failed: true }));
    return () => {
      alive = false;
    };
  }, [lang]);
  return { data: state.lang === lang ? state.data : null, failed: state.failed };
}

export const normalise = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '');

/** Whether every word typed is found in one of the texts. */
export const matches = (query, texts) => {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = normalise(texts.join(' '));
  return words.every((word) => haystack.includes(word));
};
