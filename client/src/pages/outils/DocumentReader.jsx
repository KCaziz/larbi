import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { matches } from './referentielData.js';

// R45-D (2026-12-15): reads a long reference text the client sent (the SCF published by the State, the manual of
// accounting schemes) — a table of contents, a search that keeps only the paragraphs and table rows that match, and
// the sections, with their tables as tables. Blocks: { p } paragraph, { h } sub-heading, { t } table (first row = head).

const textOf = (block) => block.p ?? block.h ?? block.t.flat().join(' ');

function filterSections(sections, query) {
  if (!query.trim()) return sections;
  return sections
    .map((section) => {
      if (matches(query, [section.title])) return section;
      const blocks = section.blocks
        .map((block) => (block.t ? { ...block, t: [block.t[0], ...block.t.slice(1).filter((row) => matches(query, row))] } : block))
        .filter((block) => (block.t ? block.t.length > 1 : matches(query, [textOf(block)])));
      return blocks.length ? { ...section, blocks } : null;
    })
    .filter(Boolean);
}

export function DocTable({ rows }) {
  return (
    <div className="doc-table-wrap">
      <table className="doc-table">
        <thead>
          <tr>
            {rows[0].map((cell, i) => (
              <th key={i} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DocumentReader({ idPrefix, sections, skip = () => false }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const found = useMemo(() => filterSections(sections, query), [sections, query]);
  return (
    <div className="doc-reader">
      <div className="activities-filters">
        <div className="form-field">
          <label htmlFor={`${idPrefix}-search`}>{fieldLabel(t('docReader.search'))}</label>
          <input id={`${idPrefix}-search`} type="search" value={query} placeholder={t('docReader.placeholder')} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <nav className="doc-toc" aria-label={t('docReader.toc')}>
        <ol>
          {found.map((s) => (
            <li key={s.id}>
              <a href={`#${idPrefix}-${s.id}`}>{s.title}</a>
            </li>
          ))}
        </ol>
      </nav>
      {found.length === 0 && <p className="business-empty">{t('docReader.none')}</p>}
      {found.map((s) => (
        <section key={s.id} id={`${idPrefix}-${s.id}`} aria-labelledby={`${idPrefix}-${s.id}-title`} className="doc-section">
          <h2 id={`${idPrefix}-${s.id}-title`} className="referentiel-subtitle">
            {s.title}
          </h2>
          {s.blocks.map((block, i) => {
            if (skip(block)) return null;
            if (block.h) return <h3 key={i}>{block.h}</h3>;
            if (block.t) return <DocTable key={i} rows={block.t} />;
            return /^https?:\/\//.test(block.p) ? (
              <p key={i}>
                <a href={block.p} target="_blank" rel="noopener noreferrer">
                  {block.p}
                </a>
              </p>
            ) : (
              <p key={i}>{block.p}</p>
            );
          })}
        </section>
      ))}
    </div>
  );
}
