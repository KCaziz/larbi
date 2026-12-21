// Budget Lab (E11) — pure helpers, kept out of the page so they can be tested without a screen.
export const SCENARIOS = [-15, 0, 15];

// The same illustrative lines recalculated for a variation of the resources, in whole dinars. The rounding
// remainder goes to the largest line so the lines always add up to the new resources.
export function scaleBudget(postes, ressources, variationPct) {
  const target = Math.round((ressources * (100 + variationPct)) / 100);
  const base = postes.reduce((s, p) => s + p.montant, 0);
  if (!base) return { total: target, lignes: [], ecart: target };
  const lignes = postes.map((p) => ({ ...p, montant: Math.round((p.montant * target) / base) }));
  const sum = lignes.reduce((s, p) => s + p.montant, 0);
  if (sum !== target) {
    const big = lignes.reduce((bi, p, i) => (p.montant > lignes[bi].montant ? i : bi), 0);
    lignes[big] = { ...lignes[big], montant: lignes[big].montant + (target - sum) };
  }
  return { total: target, lignes, ecart: target - lignes.reduce((s, p) => s + p.montant, 0) };
}
