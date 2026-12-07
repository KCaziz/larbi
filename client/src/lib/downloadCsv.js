import { currentOrganisation } from './organisation.js';

// A CSV the server builds, downloaded with the organisation's header (the session cookie goes with it).
export async function downloadCsv(path, name) {
  const organisation = currentOrganisation();
  const res = await fetch(`${import.meta.env.VITE_API_URL || '/api'}${path}`, { credentials: 'include', cache: 'no-store', headers: organisation ? { 'X-Organisation': organisation } : {} });
  if (!res.ok) return false;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return true;
}
