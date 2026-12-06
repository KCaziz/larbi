import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Printer } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Section from '../../components/ui/Section.jsx';
import { useLocalePath } from '../../i18n/useLocalePath.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { LEGAL_IDENTITY, LEGAL_UPDATED } from './legalIdentity.js';
import fr from './legalTexts.fr.js';
import en from './legalTexts.en.js';
import ar from './legalTexts.ar.js';
import '../Pages.css';
import './Legal.css';

// R35 (2026-12-06), the client: « crée les pages Mentions légales, Politique de confidentialité,
// Conditions d'utilisation, Paramètres des cookies, en t'inspirant de bridgchannel.app/fr/cookies ».
// One layout for the four: badges of the texts that apply, the date of the last change, « Imprimer »,
// a table of contents, numbered sections, and the other documents at the bottom.
const TEXTS = { fr, en, ar };
export const legalTexts = (language) => TEXTS[language] ?? TEXTS.fr;

export const LEGAL_DOCS = [
  { key: 'notice', to: '/mentions-legales' },
  { key: 'privacy', to: '/confidentialite' },
  { key: 'terms', to: '/conditions-utilisation' },
  { key: 'cookies', to: '/cookies' },
];

const fill = (text) =>
  String(text)
    .replaceAll('{{brand}}', LEGAL_IDENTITY.brand)
    .replaceAll('{{site}}', LEGAL_IDENTITY.site)
    .replaceAll('{{email}}', LEGAL_IDENTITY.email);

// The publisher's or the host's details: only the fields that are filled.
function Identity({ which, texts }) {
  const f = texts.common.fields;
  const id = LEGAL_IDENTITY;
  const rows =
    which === 'host'
      ? [
          [f.hostName, id.host.name],
          [f.hostAddress, id.host.address],
          [f.hostSite, id.host.site],
        ]
      : [
          [f.companyName, id.companyName || id.brand],
          [f.legalForm, id.legalForm],
          [f.capital, id.capital],
          [f.address, id.address],
          [f.rc, id.rc],
          [f.nif, id.nif],
          [f.nis, id.nis],
          [f.director, id.director],
          [f.site, id.site],
          [f.email, id.email],
        ];
  const shown = rows.filter(([, value]) => value);
  if (shown.length === 0) return null;
  return (
    <dl className="legal-identity">
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Block({ block, texts }) {
  const localePath = useLocalePath();
  if (typeof block === 'string') return <p>{fill(block)}</p>;
  if (block.h3) return <h3>{fill(block.h3)}</h3>;
  if (block.list)
    return (
      <ul>
        {block.list.map((item) => (
          <li key={item}>{fill(item)}</li>
        ))}
      </ul>
    );
  if (block.table)
    return (
      <div className="legal-table-wrap">
        <table className="legal-table">
          <thead>
            <tr>
              {block.table.head.map((cell) => (
                <th key={cell} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.table.rows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, index) => (index === 0 && block.table.head.length === 3 ? <td key={index}><code>{cell}</code></td> : <td key={index}>{fill(cell)}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (block.identity) return <Identity which={block.identity} texts={texts} />;
  if (block.link)
    return (
      <p>
        {fill(block.before ?? '')}
        <Link to={localePath(block.link.to)}>{block.link.label}</Link>
        {fill(block.after ?? '')}
      </p>
    );
  return null;
}

export default function LegalDocument({ docKey, icon, seoId, children }) {
  const { t, i18n } = useTranslation();
  const localePath = useLocalePath();
  const texts = legalTexts(i18n.language);
  const doc = texts[docKey];
  useDocumentMeta(t(`seo.pages.${seoId}.title`), t(`seo.pages.${seoId}.description`));
  const date = new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { dateStyle: 'long' }).format(new Date(`${LEGAL_UPDATED}T12:00:00`));

  return (
    <>
      <PageHeader icon={icon} title={doc.title} subtitle={fill(doc.subtitle)} />
      <Section>
        <article className="legal-doc">
          <ul className="legal-badges" aria-label={doc.title}>
            {doc.badges.map((badge) => (
              <li key={badge}>{badge}</li>
            ))}
          </ul>
          <div className="legal-meta">
            <p>
              <strong>{texts.common.updated.replace('{{date}}', date)}</strong>
            </p>
            <button type="button" className="legal-print" onClick={() => window.print()}>
              <Printer size={16} strokeWidth={1.75} aria-hidden="true" /> {texts.common.print}
            </button>
          </div>
          {doc.intro && <p className="legal-intro">{fill(doc.intro)}</p>}

          {/* The cookie choices, on the cookie page: before the details, as on the reference. */}
          {children}

          <nav className="legal-toc" aria-labelledby={`legal-toc-${docKey}`}>
            <h2 id={`legal-toc-${docKey}`}>{texts.common.toc}</h2>
            <ol>
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          {doc.sections.map((section, index) => (
            <section key={section.id} id={section.id} className="legal-section" aria-labelledby={`${section.id}-title`}>
              <h2 id={`${section.id}-title`}>
                <span className="legal-number">{index + 1}.</span> {section.title}
              </h2>
              {section.blocks.map((block, blockIndex) => (
                <Block key={blockIndex} block={block} texts={texts} />
              ))}
            </section>
          ))}

          <nav className="legal-others" aria-label={texts.common.otherDocs}>
            <h2>{texts.common.otherDocs}</h2>
            <ul>
              {LEGAL_DOCS.filter((other) => other.key !== docKey).map((other) => (
                <li key={other.key}>
                  <Link to={localePath(other.to)}>{texts[other.key].title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </article>
      </Section>
    </>
  );
}
