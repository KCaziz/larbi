import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from './index.js';

// Keeps <html lang="..."> and <html dir="..."> in sync with the active
// language, on first load and on every language change — needed for Arabic
// to actually render right-to-left, and for accessibility/SEO in general.
export function useSyncHtmlAttributes() {
  const { i18n } = useTranslation();

  useEffect(() => {
    const applyToDocument = (lng) => {
      const lang = SUPPORTED_LANGUAGES.find((entry) => entry.code === lng) ?? SUPPORTED_LANGUAGES[0];
      document.documentElement.lang = lang.code;
      document.documentElement.dir = lang.dir;
    };

    applyToDocument(i18n.resolvedLanguage ?? i18n.language);
    // 2026-12-03: the server names the official categories in the reading
    // language — on a change, the figures on screen are read again.
    const onChange = (lng) => {
      const before = document.documentElement.lang;
      applyToDocument(lng);
      if (before !== document.documentElement.lang) window.dispatchEvent(new Event('fin:data-changed'));
    };
    i18n.on('languageChanged', onChange);
    return () => i18n.off('languageChanged', onChange);
  }, [i18n]);
}
