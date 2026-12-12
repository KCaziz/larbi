import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import fr from 'locale-part:fr/core';
import { isApplicationPath, languageFromPath } from './localePath.js';
import { isExtraKey } from './localeParts.js';

// Tamazight ("tzm") is registered as a selectable language but has no real
// translations yet — every missing key falls back to French (fallbackLng),
// so it never renders untranslated i18next keys to the user.
export const SUPPORTED_LANGUAGES = [
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'tzm', label: 'Tamazight', dir: 'ltr' },
];

// Only the texts of the language in use are downloaded (P12-06): each locale
// file weighs about 300 kB, and a visitor reads one language, not four.
// French is always there: it is the fallback of every missing text.
//
// 2026-12-12: and of that language, only the « core ». The « extra » part —
// the administration and the professional spaces, ~45 % of the texts — comes
// with loadExtraTexts(): before the first render inside the applications,
// at sign-in, and otherwise as soon as a text of it is asked for
// (parseMissingKeyHandler below). Split by vite.config.js (localeParts).
const LOADERS = {
  en: () => import('locale-part:en/core'),
  ar: () => import('locale-part:ar/core'),
  tzm: () => import('locale-part:tzm/core'),
};
const EXTRA_LOADERS = {
  fr: () => import('locale-part:fr/extra'),
  en: () => import('locale-part:en/extra'),
  ar: () => import('locale-part:ar/extra'),
  tzm: () => import('locale-part:tzm/extra'),
};

const supported = (lng) => SUPPORTED_LANGUAGES.find((lang) => lang.code === lng?.split('-')[0])?.code ?? 'fr';

export async function loadLanguage(lng) {
  const code = supported(lng);
  if (code === 'fr' || i18n.hasResourceBundle(code, 'translation')) return code;
  const module = await LOADERS[code]();
  i18n.addResourceBundle(code, 'translation', module.default ?? module, true, true);
  if (extraWanted) await loadExtraTexts(code);
  return code;
}

const extraLoading = new Map();
let extraWanted = false;
const extraLoaded = (code) => extraLoading.get(code)?.done === true;

/** The extra texts of a language (and of French, the fallback). Once per language. */
export function loadExtraTexts(lng = i18n.language) {
  extraWanted = true;
  const codes = [...new Set(['fr', supported(lng)])];
  return Promise.all(
    codes.map((code) => {
      if (!extraLoading.has(code)) {
        const entry = {
          done: false,
          promise: EXTRA_LOADERS[code]()
            .then((module) => {
              i18n.addResourceBundle(code, 'translation', module.default ?? module, true, true);
              entry.done = true;
            })
            .catch(() => extraLoading.delete(code)), // a failed download is tried again at the next need
        };
        extraLoading.set(code, entry);
      }
      return extraLoading.get(code).promise;
    }),
  );
}

// Where the language comes from, in this order (P12-06):
//   1. the address of a public page (/ar/…, /en/…);
//   2. the language the person chose before (kept in this browser);
//   3. on the public site, French — the language of addresses without prefix.
//      Never the browser's language there: a search engine runs in English,
//      and would otherwise see English texts at a French address;
//   4. in the applications, the language of the browser.
const detector = new LanguageDetector();
detector.addDetector({ name: 'address', lookup: () => languageFromPath(window.location.pathname) ?? undefined });
detector.addDetector({ name: 'publicSite', lookup: () => (isApplicationPath(window.location.pathname) ? undefined : 'fr') });

i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    resources: { fr: { translation: fr } },
    // The other languages arrive with loadLanguage(): i18next must not treat
    // them as unknown in the meantime.
    partialBundledLanguages: true,
    fallbackLng: 'fr',
    supportedLngs: SUPPORTED_LANGUAGES.map((lang) => lang.code),
    interpolation: { escapeValue: false },
    // A text of the extra part asked for before it arrived: it is fetched, the
    // place stays empty for that moment (never the raw key), and the screen is
    // drawn again when it lands (bindI18nStore: 'added').
    // Any other missing text behaves as before: its default value, or its key.
    parseMissingKeyHandler: (key, defaultValue) => {
      const fallback = defaultValue ?? key;
      if (!isExtraKey(key) || (extraLoaded('fr') && extraLoaded(supported(i18n.language)))) return fallback;
      loadExtraTexts(i18n.language);
      return defaultValue ?? '';
    },
    react: { bindI18nStore: 'added' },
    detection: {
      order: ['address', 'localStorage', 'publicSite', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'lang',
    },
  });

// Every change of language (menu, profile, address) first downloads the texts,
// so the page never shows a mix of the old and the new language.
const changeLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = async (lng, callback) => {
  if (lng) await loadLanguage(lng);
  return changeLanguage(lng, callback);
};


export default i18n;
