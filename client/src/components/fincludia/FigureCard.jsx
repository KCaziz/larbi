import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { formatAmount, formatNumber, formatRatio } from '../../lib/format.js';
import { howToCompute } from '../../lib/howToCompute.js';
import { spaceOfPath } from '../../config/spaces.js';
import './Fincludia.css';

// One computed figure (P6-03, P6-04, and the KPI card of P1-12). It takes an
// ENGINE ANSWER, never a bare number, so it always carries which formula
// produced it (`formule_id`) — used here only to look up a short, plain-
// language sentence of why the figure exists, never to show the formula
// itself. The technical detail (variables, hypotheses, exact date) that used
// to sit here is gone by design: see TASKS.md, 2026-10-19, for why that is a
// deliberate departure from the client's own "expose the formula" rule.
//
// "Non calculé" is a first-class state, visibly different from zero: zero is
// an answer ("you saved nothing"), null is the absence of one ("we don't know
// yet"), and showing one for the other is lying.
// 2026-12-20 (the client: « la marge activée ne marche pas en cliquant sur elle »): a click anywhere on the card opens
// its explanation, and `detail` (optional) says how the figure was obtained, in words and amounts.
export default function FigureCard({ label, answer, simulation = false, detail = null, children }) {
  const { t, i18n } = useTranslation();
  if (!answer) return null;

  const unknown = answer.resultat === null || answer.resultat === undefined;
  const value = () => {
    if (unknown) return t('fincludia.notComputed');
    // The engine keeps rates as decimals and the interface shows percentages;
    // a money result carries the currency it was computed in.
    if (answer.unite === 'ratio') return formatRatio(i18n.language, answer.resultat);
    if (answer.unite === 'mois') return t('fincludia.months', { count: answer.resultat });
    if (answer.unite === 'jours') return t('fincludia.days', { count: answer.resultat });
    // Recette R10-06: at most two decimals, in the person's language.
    if (answer.unite === 'points' || answer.unite === 'nombre') return formatNumber(i18n.language, answer.resultat, { digits: 2 });
    return formatAmount(i18n.language, answer.resultat, answer.unite);
  };

  const why = t(`fincludia.whyByFormula.${answer.formule_id}`, { defaultValue: t('fincludia.whyGeneric') });

  return (
    <article
      className={simulation ? 'fin-figure fin-figure-simulation fin-figure-clickable' : 'fin-figure fin-figure-clickable'}
      onClick={(event) => {
        if (event.target.closest('a, button, input, select, textarea, label, summary, form')) return;
        const details = event.currentTarget.querySelector(':scope > details.fin-why');
        if (details) details.open = !details.open;
      }}
    >
      <h3 className="fin-figure-label">
        {label}
        {/* A fictional figure says so permanently, not on hover: the client's
            rule is a badge that never leaves the screen. */}
        {simulation && <span className="fin-badge-simulation">{t('fincludia.simulationBadge')}</span>}
      </h3>
      <p className={unknown ? 'fin-figure-value fin-figure-unknown' : 'fin-figure-value'}>{value()}</p>
      {/* Never a bare « non calculé » (recette R8-08): what is missing, and
          the screen where to give it. */}
      {unknown && !simulation && <HowToCompute answer={answer} />}
      {children}

      <details className="fin-why">
        <summary aria-label={t('fincludia.why')} title={t('fincludia.why')}>
          <Info size={13} aria-hidden="true" />
        </summary>
        <p className="fin-why-text">{why}</p>
        {detail && <p className="fin-why-text fin-why-detail">{detail}</p>}
        {answer.avertissements?.length > 0 && (
          <ul className="fin-warnings">
            {answer.avertissements.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
      </details>
    </article>
  );
}

// `answer`: an engine answer, read for what is missing; or `hint`: { key, to }
// when the figure does not come from one.
export function HowToCompute({ answer = null, hint = null, className = 'fin-howto' }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { key, to } = hint ?? howToCompute(answer);
  // R60-67 (24/12): the spaces are closed to one another — a hint that would open another space is said, not linked.
  const target = typeof to === 'string' ? to.split(/[?#]/)[0] : to?.pathname ?? '';
  const here = spaceOfPath(pathname);
  const there = spaceOfPath(target);
  const crosses = Boolean(here && there && here !== there);
  return (
    <p className={className}>
      {t('fincludia.howTo.lead')} {crosses ? t(`fincludia.howTo.${key}`) : <Link to={to}>{t(`fincludia.howTo.${key}`)}</Link>}
    </p>
  );
}
