import { useLayoutEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';

// 2026-12-09: a new screen opens at its top. Without this the window kept the
// scroll of the previous screen (a button at the bottom of a page opened the
// next page at its bottom). Back/forward (POP) keep the browser's own
// restoration; a change of the query alone (a tab, a filter) or an anchor
// (#section) does not move the page.
export default function ScrollReset() {
  const { pathname, hash } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type === 'POP' || hash) return;
    window.scrollTo(0, 0);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Outlet />;
}
