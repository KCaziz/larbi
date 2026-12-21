import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calculator, Check, X } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { formatNumber } from '../../lib/format.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import { SCENARIOS, scaleBudget } from '../../lib/budgetLab.js';
import lab from '../../data/budgetlab/fr.json';
import './Academy.css';

// Budget Lab (2026-12-22, E11) — the pedagogical referential's « Budget Lab »: eleven fictional profiles,
// five allocation methods and eight budget mini-courses. Every amount is an illustration in dinars, never a
// norm. The exercise scales the illustrative lines to the income variation asked in the exercise.
export default function BudgetLabPage() {
  const { t, i18n } = useTranslation();
  useDocumentMeta(t('budgetLab.title'));
  const language = i18n.language;
  const [courseId, setCourseId] = useState(lab.cours[0].id);
  const [variation, setVariation] = useState(0);
  const [showKey, setShowKey] = useState(false);
  const [answers, setAnswers] = useState({});
  const course = lab.cours.find((c) => c.id === courseId);
  const scaled = useMemo(
    () => scaleBudget(course.postes, course.ressources, variation),
    [course, variation]
  );
  const dinar = (n) => `${formatNumber(language, n, { digits: 0 })} DA`;
  const choose = (id) => {
    setCourseId(id);
    setVariation(0);
    setShowKey(false);
    setAnswers({});
  };

  return (
    <>
      <PageHeader icon={Calculator} title={t('budgetLab.title')} subtitle={t('budgetLab.subtitle')} maxWidth={1100} />
      <div className="academy-page budgetlab">
        <p className="budgetlab-note" role="note">
          {t('budgetLab.disclaimer')}
        </p>
        <p className="budgetlab-note">{t('budgetLab.frenchOnly')}</p>

        <section aria-labelledby="bl-methods" className="academy-section">
          <h2 id="bl-methods">{t('budgetLab.methodsTitle')}</h2>
          <div className="academy-grid">
            {lab.methodes.map((m) => (
              <article className="academy-card budgetlab-card" key={m.methode}>
                <h3>{m.methode}</h3>
                <p>{m.principe}</p>
                <p className="budgetlab-caution">{m.precaution}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="bl-profiles" className="academy-section">
          <h2 id="bl-profiles">{t('budgetLab.profilesTitle')}</h2>
          <div className="budgetlab-scroll">
            <table className="budgetlab-table">
              <thead>
                <tr>
                  <th scope="col">{t('budgetLab.profile')}</th>
                  <th scope="col">{t('budgetLab.split')}</th>
                  <th scope="col">{t('budgetLab.modules')}</th>
                </tr>
              </thead>
              <tbody>
                {lab.profils.map((p) => (
                  <tr key={p.profil}>
                    <th scope="row">{p.profil}</th>
                    <td>{p.repartition}</td>
                    <td>{p.modules}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="bl-courses" className="academy-section">
          <h2 id="bl-courses">{t('budgetLab.coursesTitle')}</h2>
          <div className="budgetlab-tabs" role="tablist" aria-label={t('budgetLab.coursesTitle')}>
            {lab.cours.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === courseId}
                className={c.id === courseId ? 'is-on' : ''}
                onClick={() => choose(c.id)}
              >
                {c.public}
              </button>
            ))}
          </div>

          <article className="academy-card budgetlab-course" data-testid="budgetlab-course">
            <h3>{course.titre}</h3>
            <p>
              <strong>{t('budgetLab.goal')}</strong> {course.objectif}
            </p>
            <p className="budgetlab-skills">{course.competences}</p>

            <h4>{t('budgetLab.notions')}</h4>
            <dl className="budgetlab-notions">
              {course.notions.map((n) => (
                <div key={n.notion}>
                  <dt>{n.notion}</dt>
                  <dd>
                    {n.definition} <span className="budgetlab-ref">{n.ref}</span>
                  </dd>
                </div>
              ))}
            </dl>

            <h4>{t('budgetLab.logic')}</h4>
            <p>{t('budgetLab.resources', { amount: dinar(course.ressources) })}</p>
            <p>{course.cas}</p>

            <div className="budgetlab-scenarios" role="group" aria-label={t('budgetLab.scenario')}>
              {SCENARIOS.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={variation === v}
                  className={variation === v ? 'is-on' : ''}
                  onClick={() => setVariation(v)}
                >
                  {v === 0 ? t('budgetLab.base') : `${v > 0 ? '+' : '−'}${Math.abs(v)} %`}
                </button>
              ))}
            </div>
            <div className="budgetlab-scroll">
              <table className="budgetlab-table" data-testid="budgetlab-lines">
                <thead>
                  <tr>
                    <th scope="col">{t('budgetLab.category')}</th>
                    <th scope="col">{t('budgetLab.amount')}</th>
                    <th scope="col">{t('budgetLab.share')}</th>
                  </tr>
                </thead>
                <tbody>
                  {scaled.lignes.map((p) => (
                    <tr key={p.categorie}>
                      <th scope="row">{p.categorie}</th>
                      <td>{dinar(p.montant)}</td>
                      <td>
                        <span className="budgetlab-bar" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, (p.montant / scaled.total) * 100)}%` }} />
                        </span>
                        {formatNumber(language, (p.montant / scaled.total) * 100, { digits: 1 })} %
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{t('budgetLab.total')}</th>
                    <td data-testid="budgetlab-total">{dinar(scaled.lignes.reduce((s, p) => s + p.montant, 0))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="budgetlab-caution">{t('budgetLab.scaleNote')}</p>

            <h4>{t('budgetLab.exercise')}</h4>
            <p>{course.exercice}</p>
            <button type="button" className="budgetlab-key" onClick={() => setShowKey((v) => !v)} aria-expanded={showKey}>
              {showKey ? t('budgetLab.hideKey') : t('budgetLab.showKey')}
            </button>
            {showKey && <p className="budgetlab-answer">{course.corrige}</p>}

            <h4>{t('budgetLab.quiz')}</h4>
            <ol className="budgetlab-quiz">
              {course.questions.map((q, qi) => {
                const letters = q.choix.split(/(?=[A-D]\. )/).map((s) => s.trim()).filter(Boolean);
                const picked = answers[qi];
                const good = q.reponse.trim().charAt(0);
                return (
                  <li key={q.question}>
                    <p>{q.question}</p>
                    <ul>
                      {letters.map((l) => {
                        const letter = l.charAt(0);
                        const on = picked === letter;
                        return (
                          <li key={letter}>
                            <button
                              type="button"
                              className={on ? (letter === good ? 'is-good' : 'is-bad') : ''}
                              aria-pressed={on}
                              onClick={() => setAnswers((a) => ({ ...a, [qi]: letter }))}
                            >
                              {l}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {picked && (
                      <p className="budgetlab-feedback" role="status">
                        {picked === good ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}{' '}
                        {q.reponse}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </article>
        </section>

        <p className="academy-more">
          <Link to="/academie">
            <ArrowLeft size={16} aria-hidden="true" /> {t('budgetLab.back')}
          </Link>
        </p>
      </div>
    </>
  );
}
