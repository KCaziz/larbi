import { useEffect, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';

// 2026-12-09: a new screen opens at its top. Without this the window kept the
// scroll of the previous screen (a button at the bottom of a page opened the
// next page at its bottom). A change of the query alone (a tab, a filter) or an
// anchor (#section) does not move the page.
//
// 2026-12-20 (the client: « lorsque je reviens en arrière, elle ne me renvoie pas là où j'étais »): the browser's own
// restoration ran before the data of the screen had loaded, so the page was still short and « back » landed at its top.
// The position of each history entry is kept, and given back on back/forward once the page is long enough (or after 3 s).
const KEY = 'fincludia.scroll';
const read = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};
const save = (key, y) => {
  try {
    const all = read();
    all[key] = y;
    const keys = Object.keys(all);
    if (keys.length > 200) delete all[keys[0]];
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage full or blocked: the position is simply not kept
  }
};

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';

export default function ScrollReset() {
  const location = useLocation();
  const { pathname, hash, key } = location;
  const type = useNavigationType();
  const lastPath = useRef(pathname);

  // Keep the position of the current entry while the user scrolls.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => save(key, window.scrollY));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [key]);

  useLayoutEffect(() => {
    if (type === 'POP') {
      lastPath.current = pathname;
      const target = read()[key];
      if (!target) return undefined;
      const started = Date.now();
      let timer = 0;
      const attempt = () => {
        const reachable = document.documentElement.scrollHeight - window.innerHeight >= target;
        if (reachable || Date.now() - started > 3000) {
          window.scrollTo(0, target);
          return;
        }
        timer = window.setTimeout(attempt, 80);
      };
      attempt();
      return () => window.clearTimeout(timer);
    }
    const moved = lastPath.current !== pathname;
    lastPath.current = pathname;
    if (hash || !moved) return undefined;
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Outlet />;
}
