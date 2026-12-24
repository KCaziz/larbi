// CAL-0678 (2026-12-24) — « Cours recommandés : filtre déterministe par profil et prérequis ». No AI: the same person, the
// same catalogue, the same list. The prerequisites of a formation are typed text, so the machine rule rests on the LEVEL:
// a formation of a level opens once the person has finished one of the level below, among those of their profile;
// a beginner formation is always open. Finished ones are not proposed again. Order: the profile's own first, then the
// level (beginner, intermediate, advanced), then the title.
export const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced'];
const rank = (level) => {
  const i = LEVEL_ORDER.indexOf(level);
  return i === -1 ? 0 : i;
};

/**
 * @param {Array<{slug:string,title:string,level:string|null,forProfile:boolean,termine:boolean}>} formations
 * @returns {{ recommended: Array, locked: Array<{slug:string,title:string,requiresLevel:string}> }}
 */
export function recommendCourses(formations) {
  const finishedLevels = new Set(formations.filter((f) => f.termine).map((f) => rank(f.level)));
  const recommended = [];
  const locked = [];
  for (const f of formations) {
    if (f.termine) continue;
    const r = rank(f.level);
    const open = r === 0 || finishedLevels.has(r - 1) || [...finishedLevels].some((done) => done >= r);
    if (open) recommended.push(f);
    else locked.push({ ...f, requiresLevel: LEVEL_ORDER[r - 1] });
  }
  const order = (a, b) => Number(b.forProfile) - Number(a.forProfile) || rank(a.level) - rank(b.level) || a.title.localeCompare(b.title);
  return { recommended: recommended.sort(order), locked: locked.sort(order).map(({ slug, title, requiresLevel }) => ({ slug, title, requiresLevel })) };
}
