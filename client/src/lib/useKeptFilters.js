import { useEffect, useState } from 'react';

// test.txt R14 (2026-12-23) — the filters of a list screen kept for the tab of the browser: going to another page and
// coming back (back button, link, reload) shows the same list. The store is sessionStorage, read once at mount and
// written at every change; an unknown or broken value falls back to the defaults, never to an empty list by surprise.

export function readKept(storageKey, defaults) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (!saved || typeof saved !== 'object') return defaults;
    return Object.fromEntries(Object.entries(defaults).map(([name, value]) => [name, typeof saved[name] === typeof value ? saved[name] : value]));
  } catch {
    return defaults;
  }
}

export function useKeptFilters(storageKey, defaults) {
  const [filters, setFilters] = useState(() => readKept(storageKey, defaults));
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(filters));
    } catch {
      // a full or blocked store only loses the memory of the filters
    }
  }, [storageKey, filters]);
  const set = (name, value) => setFilters((f) => ({ ...f, [name]: value }));
  const reset = () => setFilters(defaults);
  const changed = Object.entries(defaults).some(([name, value]) => filters[name] !== value);
  return { filters, set, reset, changed };
}
