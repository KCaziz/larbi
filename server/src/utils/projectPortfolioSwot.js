// MOD03 (2026-12-24) — « SWOT / FFOM : A portefeuille ». Read only: the factors of every project of the organisation
// gathered by category, the confirmed ones apart from the proposed ones, and the factors that come back in several
// projects (same wording, ignoring case and spaces) — those are the portfolio's own, not one project's.
import { SWOT_CATEGORIES } from '../constants/finProjectDossier.js';

const key = (label) => String(label ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export function portfolioSwot(projects) {
  const byCategory = Object.fromEntries(SWOT_CATEGORIES.map((c) => [c, { total: 0, confirmed: 0, proposed: 0 }]));
  const seen = new Map();
  const withoutSwot = [];
  for (const project of projects ?? []) {
    const items = project.dossier?.swot ?? [];
    if (items.length === 0) withoutSwot.push({ id: project.id, name: project.name });
    for (const item of items) {
      const bucket = byCategory[item.category];
      if (!bucket) continue;
      bucket.total += 1;
      if (item.confirmed) bucket.confirmed += 1;
      else bucket.proposed += 1;
      const k = `${item.category}|${key(item.label)}`;
      const entry = seen.get(k) ?? { category: item.category, label: String(item.label).trim(), projects: new Map() };
      entry.projects.set(project.id, project.name);
      seen.set(k, entry);
    }
  }
  const recurring = [...seen.values()]
    .filter((e) => e.projects.size >= 2)
    .map((e) => ({ category: e.category, label: e.label, projectCount: e.projects.size, projects: [...e.projects].map(([id, name]) => ({ id, name })) }))
    .sort((a, b) => b.projectCount - a.projectCount || a.label.localeCompare(b.label));
  return { projectCount: (projects ?? []).length, byCategory, recurring, withoutSwot };
}
