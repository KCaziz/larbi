import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// 2026-12-27 (/admin/incidents, « flame graph »): the processor measure drawn as stacked bars. The top bar is the whole
// measure; under each function, the functions it called. The wider a bar, the more time it took (its own time plus the
// functions under it). A click zooms into a function; « Tout » comes back. Colours: the server code, the libraries, Node
// itself and the system (waiting, garbage collector).

const ROW = 22;
const MIN_SHARE = 0.002; // a bar under 0.2 % of the shown width is not drawn

function hue(name, kind) {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 360;
  const spread = h % 24;
  if (kind === 'app') return `hsl(${18 + spread} 85% 62%)`;
  if (kind === 'library') return `hsl(${200 + spread} 60% 66%)`;
  if (kind === 'node') return `hsl(${130 + spread} 40% 62%)`;
  if (kind === 'folded') return 'hsl(0 0% 80%)';
  return 'hsl(220 10% 72%)';
}

function layout(root, hideIdle) {
  const cells = [];
  const children = (node) => (hideIdle && node === root ? node.c.filter((c) => c.n !== '(idle)') : node.c);
  const width = children(root).reduce((s, c) => s + c.t, 0) + (root.s || 0) || root.t || 1;
  let depth = 0;
  const walk = (node, x, d) => {
    const w = (node === root ? width : node.t) / width;
    if (w < MIN_SHARE) return;
    cells.push({ node, x, w, d });
    depth = Math.max(depth, d);
    let at = x;
    for (const c of children(node)) {
      walk(c, at, d + 1);
      at += c.t / width;
    }
  };
  walk(root, 0, 0);
  return { cells, depth, width };
}

export default function FlameGraph({ tree }) {
  const { t } = useTranslation();
  const [path, setPath] = useState([]); // the zoomed functions, from the top
  const [hideIdle, setHideIdle] = useState(true);
  const [hover, setHover] = useState(null);
  const focus = path.at(-1) ?? tree;
  const { cells, depth, width } = useMemo(() => layout(focus, hideIdle && focus === tree), [focus, hideIdle, tree]);
  const ms = (v) => t('adminIncidents.profile.ms', { value: v.toLocaleString(undefined, { maximumFractionDigits: 1 }) });
  const label = (node) => (node === tree ? t('adminIncidents.profile.whole') : node.n);
  const shown = hover ?? focus;

  const zoom = (node) => {
    if (node === focus) return;
    if (node === tree) return setPath([]);
    // The path from the top to this function, through the current focus.
    const find = (from, trail) => {
      if (from === node) return trail;
      for (const c of from.c) {
        const found = find(c, [...trail, c]);
        if (found) return found;
      }
      return null;
    };
    setPath(find(tree, []) ?? [node]);
  };

  return (
    <div className="flame">
      <div className="flame-bar">
        <nav className="flame-crumbs" aria-label={t('adminIncidents.profile.zoomPath')}>
          <button type="button" onClick={() => setPath([])} disabled={path.length === 0}>
            {t('adminIncidents.profile.all')}
          </button>
          {path.map((node, i) => (
            <button type="button" key={`${node.n}-${i}`} onClick={() => setPath(path.slice(0, i + 1))} disabled={i === path.length - 1}>
              {node.n}
            </button>
          ))}
        </nav>
        <label className="flame-toggle">
          <input type="checkbox" checked={hideIdle} onChange={(e) => setHideIdle(e.target.checked)} disabled={focus !== tree} />
          {t('adminIncidents.profile.hideIdle')}
        </label>
      </div>
      <div className="flame-legend">
        {['app', 'library', 'node', 'system'].map((kind) => (
          <span key={kind}>
            <i style={{ background: hue('a', kind) }} aria-hidden="true" />
            {t(`adminIncidents.profile.kinds.${kind}`)}
          </span>
        ))}
      </div>
      <div className="flame-canvas" style={{ height: (depth + 1) * ROW }} onMouseLeave={() => setHover(null)}>
        {cells.map(({ node, x, w, d }, i) => (
          <button
            type="button"
            key={i}
            className="flame-cell"
            style={{ left: `${x * 100}%`, width: `${w * 100}%`, top: d * ROW, background: hue(node.n, node.k) }}
            title={`${label(node)}${node.u ? ` — ${node.u}${node.l ? `:${node.l}` : ''}` : ''} · ${ms(node === focus ? width : node.t)}`}
            onMouseEnter={() => setHover(node)}
            onFocus={() => setHover(node)}
            onClick={() => zoom(node)}
          >
            {w > 0.03 ? label(node) : ''}
          </button>
        ))}
      </div>
      <p className="flame-detail" aria-live="polite">
        <strong>{label(shown)}</strong>
        {shown.u && (
          <code>
            {shown.u}
            {shown.l ? `:${shown.l}` : ''}
          </code>
        )}
        <span>
          {t('adminIncidents.profile.detail', {
            total: ms(shown === focus ? width : shown.t),
            share: Math.round(((shown === focus ? width : shown.t) / width) * 1000) / 10,
            self: ms(shown.s || 0),
          })}
        </span>
      </p>
    </div>
  );
}
