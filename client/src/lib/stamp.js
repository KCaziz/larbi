import { useEffect, useState } from 'react';
import { api } from './api.js';

// G1 (2026-12-21): the stamp of the organisation. The server keeps every stamp ever uploaded with its dates, so a
// document already issued prints the stamp of ITS date (never a later one); a draft or a simulation prints none.
export const STAMP_PATH = '/fin/entreprise/cachet';

/** The stamp that was valid at this date, or null (no stamp yet at that date, or it had been removed). */
export function stampAt(history, date) {
  const at = new Date(date ?? Date.now()).getTime();
  if (Number.isNaN(at)) return null;
  return (history ?? []).find((s) => new Date(s.validFrom).getTime() <= at && (!s.validTo || new Date(s.validTo).getTime() > at)) ?? null;
}

/** The address of the image to print (an object URL), or null. Nothing is requested when `enabled` is false. */
export function useStampUrl({ at, enabled = true }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!enabled) {
      setUrl(null);
      return undefined;
    }
    let alive = true;
    let objectUrl = null;
    (async () => {
      try {
        const { history } = await api.get(STAMP_PATH);
        const stamp = stampAt(history, at);
        if (!stamp) return;
        const blob = await api.getFile(`${STAMP_PATH}/${stamp.id}/image`);
        objectUrl = URL.createObjectURL(blob);
        if (alive) setUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      } catch {
        // No right to read it, or no network: the signature zone simply stays empty.
      }
    })();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [at, enabled]);
  return url;
}
