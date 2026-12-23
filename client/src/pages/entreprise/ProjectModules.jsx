import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSharedApi } from '../../lib/useSharedApi.js';
import Button from '../../components/ui/Button.jsx';

// MOD01 to MOD22, R15 (2026-12-23) — the modules a project's mode does not need are hidden, never deleted: the server
// says which and why; the person may show them anyway for the visit. Back to the right mode, they come back by themselves.

const SHOW_ALL = 'fincludia.projet.modules.tous';
const listeners = new Set();
const readShowAll = () => {
  try {
    return sessionStorage.getItem(SHOW_ALL) === '1';
  } catch {
    return false;
  }
};

function useShowAll() {
  const [on, setOn] = useState(readShowAll);
  useEffect(() => {
    listeners.add(setOn);
    return () => listeners.delete(setOn);
  }, []);
  const set = (value) => {
    try {
      sessionStorage.setItem(SHOW_ALL, value ? '1' : '0');
    } catch {
      // the choice only lasts for this page
    }
    listeners.forEach((l) => l(value));
  };
  return [on, set];
}

const useModules = (project) => useSharedApi(`/fin/entreprise/projets/${project.id}/modules?v=${project.version}`).data;

/** Renders its children unless the module is hidden for this project (and the person did not ask to see everything). */
export function ModuleGate({ project, module, children }) {
  const data = useModules(project);
  const [showAll] = useShowAll();
  if (!data) return children;
  return !showAll && data.masques.includes(module) ? null : children;
}

/** The line that says which modules are hidden by the mode, why, and that their data are kept. */
export function ModulesNote({ project }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectModules.${key}`, options);
  const data = useModules(project);
  const [showAll, setShowAll] = useShowAll();
  if (!data || data.masques.length === 0) return null;
  const hidden = data.modules.filter((m) => m.etat !== 'actif');
  return (
    <div className="inv-muted" id="project-modules" data-hidden-modules={data.masques.join(',')}>
      <p>{k('intro', { mode: t(`business.projectModules.mode.${data.mode}`) })}</p>
      <ul className="trade-pieces">
        {hidden.map((m) => (
          <li key={m.code} data-module={m.cle} data-state={m.etat}>
            {m.code} · {k(`name.${m.cle}`)} — {k(`reason.${m.motif}`)}
            {m.donneesConservees && ` (${k('kept')})`}
          </li>
        ))}
      </ul>
      <Button type="button" variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? k('hideAgain') : k('showAll')}</Button>
    </div>
  );
}
