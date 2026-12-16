import { useEffect, useState } from 'react';

// test.txt D3 (manuel SCF, chapitre 11.2): « plan de comptes avec libellés arabes ». The books keep the French label
// the server gives; in Arabic or English, an account of the official nomenclature (arrêté du 26/07/2008, the same
// files as the SCF page) is shown with its label in that language — the exact code, or for a sub-account (5121) the
// nearest official account it belongs to. An account the organisation created keeps the name it was given.
const loaders = {
  en: () => import('../data/scf/en.json'),
  ar: () => import('../data/scf/ar.json'),
};

const languageOf = (language) => String(language ?? 'fr').slice(0, 2);

export function useAccountLabel(language) {
  const lang = languageOf(language);
  const [labels, setLabels] = useState({ lang: null, map: null });
  useEffect(() => {
    if (!loaders[lang]) return undefined;
    let alive = true;
    loaders[lang]()
      .then((module) => alive && setLabels({ lang, map: new Map(module.default.accounts.map(([code, label]) => [code, label])) }))
      .catch(() => alive && setLabels({ lang, map: null }));
    return () => {
      alive = false;
    };
  }, [lang]);
  const map = labels.lang === lang ? labels.map : null;
  return (code, label, own = false) => {
    if (!map || own || !code) return label;
    for (let length = code.length; length >= 2; length -= 1) {
      const found = map.get(code.slice(0, length));
      if (found) return found;
    }
    return label;
  };
}
