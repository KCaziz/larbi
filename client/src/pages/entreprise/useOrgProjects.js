import { useApi } from '../../lib/useApi.js';

// test.txt B5 (2026-12-16): « associer commandes et écritures au projet via une clé analytique ». The projects of the
// organisation a purchase order or an entry may name; none when the space has no projects or the person may not read them.
export function useOrgProjects() {
  const { data } = useApi('/fin/entreprise/projets');
  return (data?.projets ?? []).map((p) => ({ id: p.id, name: p.name, code: p.code ?? null }));
}
