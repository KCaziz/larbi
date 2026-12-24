import { Link, useLocation } from 'react-router-dom';
import { spaceOfPath } from '../../config/spaces.js';

// R60-68 (24/12, the client: « aucun espace ne doit communiquer avec un autre, il faut vraiment isoler »): a link
// that stays a link only inside the space it is shown in (or towards a page every space shares). Towards another
// space it is said, never followed — the only way to change space is the space switcher of the top bar.
export function crossesSpace(from, to) {
  const target = typeof to === 'string' ? to.split(/[?#]/)[0] : (to?.pathname ?? '');
  const here = spaceOfPath(from);
  const there = spaceOfPath(target);
  return Boolean(there && here !== there);
}

export default function SpaceLink({ to, children, className, ...rest }) {
  const { pathname } = useLocation();
  if (crossesSpace(pathname, to)) return <span className={className}>{children}</span>;
  return (
    <Link to={to} className={className} {...rest}>
      {children}
    </Link>
  );
}
