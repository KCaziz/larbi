import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BarChart3, Copy, Download, FileSpreadsheet, History, Plus, Share2, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// ECR-0149 « Choisir un rapport de gestion », ECR-0150 « Sélectionner indicateurs et présentation », ECR-0151
// « Suivre les rapports produits et partagés » (2026-12-07). Only pre-approved columns: the server checks again.
const MONEY = new Set(['montantHT', 'tva', 'montantTTC', 'encaisse', 'resteDu', 'montant']);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const yearStart = () => `${new Date().getUTCFullYear()}-01-01`;
const PERIMETER = {
  ventes: 'client',
  creances: 'client',
  achats: 'supplier',
  dettes: 'supplier',
};

/** A value of a grouping, in words. */
function useGroupLabel() {
  const { t } = useTranslation();
  return (dim, value) => {
    if (value === null || value === undefined) return t(`reports.none.${dim}`, { defaultValue: '—' });
    if (dim === 'sens' || dim === 'etat' || dim === 'anciennete') return t(`reports.values.${value}`);
    if (dim === 'mode') return t(`business.pilot.methods.${value}`, { defaultValue: value });
    if (dim === 'famille') return t(`business.pilot.categories.${value}`, { defaultValue: value });
    return value;
  };
}

/** The table, its totals, a bar for the first measure, its source and quality (also the recipient's page). */
export function ReportTable({ result, currency }) {
  const { t, i18n } = useTranslation();
  const label = useGroupLabel();
  const { groupements, mesures } = result.colonnes;
  const cell = (m, v) =>
    v === null || v === undefined
      ? t('fincludia.notComputed')
      : m.agregation !== 'nombre' && MONEY.has(m.champ)
        ? formatMoney(i18n.language, v, currency)
        : m.agregation === 'moyenne'
          ? v.toLocaleString(i18n.language)
          : v;
  const first = result.lignes.map((l) => Math.abs(l.valeurs[0] ?? 0));
  const max = Math.max(1, ...first);
  const header = (m) =>
    m.agregation === 'nombre'
      ? t('reports.fields.nombre')
      : t('reports.measureHeader', {
          field: t(`reports.fields.${m.champ}`),
          aggregation: t(`reports.aggregations.${m.agregation}`),
        });
  if (result.lignes.length === 0) return <p className="business-empty">{t('reports.noData')}</p>;
  return (
    <>
      <table className="pilot-table">
        <thead>
          <tr>
            {groupements.map((g) => (
              <th key={g} scope="col">
                {t(`reports.dimensions.${g}`)}
              </th>
            ))}
            {mesures.map((m, i) => (
              <th key={`${m.champ}-${i}`} scope="col">
                {header(m)}
              </th>
            ))}
            {groupements.length > 0 && <th scope="col" aria-hidden="true" className="report-bar-col" />}
          </tr>
        </thead>
        <tbody>
          {result.lignes.map((l, row) => (
            <tr key={row}>
              {l.groupes.map((g, i) => (
                <th key={i} scope="row">
                  {label(groupements[i], g)}
                </th>
              ))}
              {l.valeurs.map((v, i) => (
                <td key={i}>{cell(mesures[i], v)}</td>
              ))}
              {groupements.length > 0 && (
                <td className="report-bar-col" aria-hidden="true">
                  <span
                    className="report-bar"
                    style={{
                      width: `${Math.round((Math.abs(l.valeurs[0] ?? 0) / max) * 100)}%`,
                    }}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
        {groupements.length > 0 && (
          <tfoot>
            <tr>
              <th scope="row" colSpan={groupements.length}>
                {t('reports.total')}
              </th>
              {result.totaux.map((v, i) => (
                <td key={i}>
                  <strong>{cell(mesures[i], v)}</strong>
                </td>
              ))}
              <td className="report-bar-col" aria-hidden="true" />
            </tr>
          </tfoot>
        )}
      </table>
      <p className="watch-ref">
        {t('reports.sourceLine', {
          count: result.source.lignesSource,
          source: t(`reports.sources.${result.source.type}`),
          from: formatDate(i18n.language, result.source.periode.du),
          to: formatDate(i18n.language, result.source.periode.au),
          currency: result.source.devise,
          date: formatDate(i18n.language, result.source.calculeLe),
        })}
      </p>
      {result.qualite.manquants.length > 0 && (
        <ul className="pilot-notes" role="status">
          {result.qualite.manquants.map((q) => (
            <li key={q.raison}>
              <AlertTriangle size={14} aria-hidden="true" /> {t(`reports.quality.${q.raison}`, { count: q.nombre })}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function ReportsSection({ business, can, run }) {
  const home = useApi('/fin/entreprise/rapports');
  const history = useApi('/fin/entreprise/rapports/historique');
  const [draft, setDraft] = useState(null);
  if (home.status === 'loading' && !home.data) return <LoadingState />;
  if (!home.data) return null;
  const generated = () => history.reload();
  return (
    <>
      <CatalogueSection business={business} home={home.data} can={can} run={run} onConfigure={setDraft} onGenerated={generated} />
      <BuilderSection key={draft ? JSON.stringify(draft) : 'blank'} business={business} home={home.data} initial={draft} can={can} run={run} onSaved={home.reload} onGenerated={generated} />
      <HistorySection business={business} history={history} can={can} run={run} />
    </>
  );
}

// ---- ECR-0149: the catalogue -------------------------------------------------------------------------

function CatalogueSection({ business, home, can, run, onConfigure, onGenerated }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState('activite');
  const [period, setPeriod] = useState({ du: yearStart(), au: today() });
  const [tiersId, setTiersId] = useState('');
  const [result, setResult] = useState(null);
  const contacts = useApi('/fin/entreprise/tiers');
  const kind = PERIMETER[chosen];
  const scope = (contacts.data?.tiers ?? []).filter((c) => c.kind === kind);
  const body = () => ({
    ...period,
    devise: business.currency,
    rapport: chosen,
    ...(kind && tiersId ? { tiersId } : {}),
  });

  const preview = async () => {
    let answer = null;
    if (await run(async () => (answer = await api.post('/fin/entreprise/rapports/apercu', body())), 'reports.previewed')) setResult(answer.resultat);
  };
  const generate = async () => {
    let answer = null;
    if (
      await run(
        async () => (answer = await api.post('/fin/entreprise/rapports/generes', { ...body(), titre: t(`reports.catalogue.${chosen}.title`) }, { idempotencyKey: newIdempotencyKey() })),
        'reports.generated',
      )
    ) {
      setResult(answer.rapport.resultat);
      onGenerated();
    }
  };
  const entry = home.catalogue.find((c) => c.cle === chosen);

  return (
    <section className="startup-validation" aria-labelledby="reports-catalogue-title">
      <h2 id="reports-catalogue-title">
        <FileSpreadsheet size={18} aria-hidden="true" /> {t('reports.catalogueTitle')}
      </h2>
      <p className="business-blocked-intro">{t('reports.catalogueIntro')}</p>
      {home.aucunHistorique && <p className="watch-ref">{t('reports.firstTime')}</p>}
      <div className="report-cards" role="radiogroup" aria-label={t('reports.catalogueTitle')}>
        {home.catalogue.map((c) => (
          <button
            key={c.cle}
            type="button"
            role="radio"
            aria-checked={chosen === c.cle}
            className={`report-card${chosen === c.cle ? ' active' : ''}`}
            onClick={() => {
              setChosen(c.cle);
              setTiersId('');
              setResult(null);
            }}
          >
            <strong>{t(`reports.catalogue.${c.cle}.title`)}</strong>
            <span>{t(`reports.catalogue.${c.cle}.summary`)}</span>
          </button>
        ))}
      </div>
      <div className="business-form">
        <div className="business-form-row">
          <label>
            {fieldLabel(t('reports.from'))}
            <DateInput value={period.du} onChange={(e) => setPeriod({ ...period, du: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('reports.to'))}
            <DateInput value={period.au} onChange={(e) => setPeriod({ ...period, au: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('reports.currency'))}
            <select value={business.currency} disabled>
              <option value={business.currency}>{business.currency}</option>
            </select>
          </label>
          {kind && (
            <label>
              {fieldLabel(t('reports.scope'))}
              <select value={tiersId} onChange={(e) => setTiersId(e.target.value)}>
                <option value="">{t(kind === 'client' ? 'reports.allCustomers' : 'reports.allSuppliers')}</option>
                {scope.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="watch-ref">{t('reports.currencyNote')}</p>
      </div>
      <div className="inv-actions">
        <Button type="button" variant="ghost" onClick={preview}>
          {t('reports.preview')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            onConfigure({
              name: t(`reports.catalogue.${chosen}.title`),
              definition: {
                source: entry.source,
                mesures: entry.mesures,
                groupements: entry.groupements,
                filtres: {
                  ...entry.filtres,
                  ...(kind && tiersId ? { tiersId } : {}),
                },
              },
            })
          }
        >
          {t('reports.configure')}
        </Button>
        {can('reports.write') && <Button onClick={generate}>{t('reports.generate')}</Button>}
      </div>
      {result && <ReportTable result={result} currency={business.currency} />}
    </section>
  );
}

// ---- ECR-0150: the builder -----------------------------------------------------------------------------

const blank = (source = 'documents') => ({
  source,
  mesures: [
    {
      champ: source === 'documents' ? 'montantHT' : 'montant',
      agregation: 'somme',
    },
  ],
  groupements: ['mois'],
  filtres: {},
});

function BuilderSection({ business, home, initial, can, run, onSaved, onGenerated }) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [editing, setEditing] = useState(initial?.id ?? null);
  const [version, setVersion] = useState(initial?.version ?? null);
  const [def, setDef] = useState(initial?.definition ?? blank());
  const [period, setPeriod] = useState({ du: yearStart(), au: today() });
  const [control, setControl] = useState(null);
  const [result, setResult] = useState(null);
  const contacts = useApi('/fin/entreprise/tiers');
  const source = home.sources[def.source];
  const write = can('reports.write');
  const change = (next) => {
    setDef(next);
    setControl(null);
    setResult(null);
  };
  const setMeasure = (i, patch) =>
    change({
      ...def,
      mesures: def.mesures.map((m, j) =>
        j === i
          ? {
              ...m,
              ...patch,
              ...(patch.champ === 'nombre' ? { agregation: 'nombre' } : {}),
            }
          : m,
      ),
    });
  const setGroup = (i, value) => {
    const groups = [...(def.groupements ?? [])];
    groups[i] = value;
    change({ ...def, groupements: groups.filter(Boolean) });
  };
  const setFilter = (key, value) => {
    const filtres = { ...(def.filtres ?? {}) };
    if (value) filtres[key] = value;
    else delete filtres[key];
    change({ ...def, filtres });
  };
  const applyTemplate = (m) => {
    setName(m.nom);
    setEditing(m.id);
    setVersion(m.version);
    change({ source: m.source, ...m.definition });
  };

  const check = async () => {
    let answer = null;
    if (
      await run(
        async () =>
          (answer = await api.post('/fin/entreprise/rapports/controle', {
            definition: def,
          })),
        'reports.checked',
      )
    )
      setControl(answer);
  };
  const preview = async () => {
    let answer = null;
    if (
      await run(
        async () =>
          (answer = await api.post('/fin/entreprise/rapports/apercu', {
            ...period,
            devise: business.currency,
            definition: def,
          })),
        'reports.previewed',
      )
    )
      setResult(answer.resultat);
  };
  const save = async () => {
    let answer = null;
    const body = {
      nom: name.trim(),
      definition: def,
      ...(editing && version ? { version } : {}),
    };
    const done = await run(
      async () =>
        (answer = editing
          ? await api.put(`/fin/entreprise/rapports/modeles/${editing}`, body)
          : await api.post('/fin/entreprise/rapports/modeles', body, {
              idempotencyKey: newIdempotencyKey(),
            })),
      'reports.saved',
    );
    if (done) {
      setEditing(answer.modele.id);
      setVersion(answer.modele.version);
      onSaved();
    }
  };
  const generate = async () => {
    let answer = null;
    const body = {
      ...period,
      devise: business.currency,
      ...(editing ? { modeleId: editing } : { definition: def }),
      titre: name.trim() || t('reports.untitled'),
    };
    if (
      await run(
        async () =>
          (answer = await api.post('/fin/entreprise/rapports/generes', body, {
            idempotencyKey: newIdempotencyKey(),
          })),
        'reports.generated',
      )
    ) {
      setResult(answer.rapport.resultat);
      onGenerated();
    }
  };

  return (
    <section className="startup-validation" aria-labelledby="reports-builder-title">
      <h2 id="reports-builder-title">
        <BarChart3 size={18} aria-hidden="true" /> {t('reports.builderTitle')}
      </h2>
      <p className="business-blocked-intro">{t('reports.builderIntro')}</p>
      {home.modeles.length > 0 && (
        <ul className="business-late">
          {home.modeles.map((m) => (
            <li key={m.id}>
              <span className="business-late-label">
                <strong>{m.nom}</strong> · {t(`reports.sources.${m.source}`)} · {t('reports.versionShort', { version: m.version })}
              </span>
              <span className="inv-actions">
                <Button type="button" variant="ghost" onClick={() => applyTemplate(m)}>
                  {t('reports.use')}
                </Button>
                {write && (
                  <button
                    type="button"
                    className="inv-icon"
                    aria-label={t('reports.deleteModel')}
                    onClick={async () =>
                      (await askConfirm(t('reports.deleteModelConfirm'))) && run(() => api.delete(`/fin/entreprise/rapports/modeles/${m.id}`), 'reports.deleted').then((ok) => ok && onSaved())
                    }
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="business-form">
        <div className="business-form-row">
          <label className="regw-wide">
            {fieldLabel(t('reports.modelName'))}
            <input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            {fieldLabel(t('reports.source'))}
            <select
              value={def.source}
              onChange={(e) => {
                setEditing(null);
                change(blank(e.target.value));
              }}
            >
              {Object.keys(home.sources).map((s) => (
                <option key={s} value={s}>
                  {t(`reports.sources.${s}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <h3>{t('reports.measuresTitle')}</h3>
        {def.mesures.map((m, i) => (
          <div className="business-form-row" key={i}>
            <label>
              {fieldLabel(t('reports.field'))}
              <select value={m.champ} onChange={(e) => setMeasure(i, { champ: e.target.value })}>
                {source.mesures.map((f) => (
                  <option key={f} value={f}>
                    {t(`reports.fields.${f}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('reports.aggregation'))}
              <select value={m.agregation} disabled={m.champ === 'nombre'} onChange={(e) => setMeasure(i, { agregation: e.target.value })}>
                {home.agregations
                  .filter((a) => (m.champ === 'nombre' ? a === 'nombre' : a !== 'nombre'))
                  .map((a) => (
                    <option key={a} value={a}>
                      {t(`reports.aggregations.${a}`)}
                    </option>
                  ))}
              </select>
            </label>
            {def.mesures.length > 1 && (
              <button
                type="button"
                className="inv-icon"
                aria-label={t('reports.removeMeasure')}
                onClick={() =>
                  change({
                    ...def,
                    mesures: def.mesures.filter((_, j) => j !== i),
                  })
                }
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {def.mesures.length < 6 && (
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              change({
                ...def,
                mesures: [...def.mesures, { champ: 'nombre', agregation: 'nombre' }],
              })
            }
          >
            <Plus size={14} aria-hidden="true" /> {t('reports.addMeasure')}
          </Button>
        )}
        <h3>{t('reports.groupsTitle')}</h3>
        <div className="business-form-row">
          {[0, 1].map((i) => (
            <label key={i}>
              {fieldLabel(t(i === 0 ? 'reports.groupBy' : 'reports.thenBy'))}
              <select value={def.groupements?.[i] ?? ''} disabled={i === 1 && !def.groupements?.[0]} onChange={(e) => setGroup(i, e.target.value)}>
                <option value="">{t('reports.noGroup')}</option>
                {source.dimensions
                  .filter((d) => !(def.groupements ?? []).includes(d) || def.groupements[i] === d)
                  .map((d) => (
                    <option key={d} value={d}>
                      {t(`reports.dimensions.${d}`)}
                    </option>
                  ))}
              </select>
            </label>
          ))}
        </div>
        <h3>{t('reports.filtersTitle')}</h3>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('reports.dimensions.sens'))}
            <select value={def.filtres?.sens ?? ''} onChange={(e) => setFilter('sens', e.target.value)}>
              <option value="">{t('reports.all')}</option>
              <option value="vente">{t('reports.values.vente')}</option>
              <option value="achat">{t('reports.values.achat')}</option>
            </select>
          </label>
          {source.filtres.includes('etat') && (
            <label>
              {fieldLabel(t('reports.dimensions.etat'))}
              <select value={def.filtres?.etat ?? ''} onChange={(e) => setFilter('etat', e.target.value)}>
                <option value="">{t('reports.all')}</option>
                {['payee', 'partielle', 'impayee'].map((v) => (
                  <option key={v} value={v}>
                    {t(`reports.values.${v}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(contacts.data?.tiers ?? []).length > 0 && (
            <label>
              {fieldLabel(t('reports.dimensions.tiers'))}
              <select value={def.filtres?.tiersId ?? ''} onChange={(e) => setFilter('tiersId', e.target.value)}>
                <option value="">{t('reports.all')}</option>
                {contacts.data.tiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {fieldLabel(t('reports.from'))}
            <DateInput value={period.du} onChange={(e) => setPeriod({ ...period, du: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('reports.to'))}
            <DateInput value={period.au} onChange={(e) => setPeriod({ ...period, au: e.target.value })} required />
          </label>
        </div>
        {control && (
          <p className={control.valide ? 'form-status' : 'business-document-warning'} role="status">
            {control.valide
              ? t('reports.controlOk')
              : control.problemes
                  .map((p) =>
                    t(`reports.problems.${p.raison}`, {
                      value: p.valeur ?? '',
                    }),
                  )
                  .join(' ')}
          </p>
        )}
        <div className="inv-actions">
          <Button type="button" variant="ghost" onClick={check}>
            {t('reports.control')}
          </Button>
          <Button type="button" variant="ghost" onClick={preview}>
            {t('reports.preview')}
          </Button>
          {write && (
            <Button type="button" variant="ghost" disabled={!name.trim()} onClick={save}>
              {t(editing ? 'reports.saveChanges' : 'reports.saveModel')}
            </Button>
          )}
          {write && <Button onClick={generate}>{t('reports.generate')}</Button>}
        </div>
      </div>
      {result && <ReportTable result={result} currency={business.currency} />}
    </section>
  );
}

// ---- ECR-0151: what was produced and shared --------------------------------------------------------------

function HistorySection({ business, history, can, run }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(null);
  const [detail, setDetail] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [share, setShare] = useState({ destinataire: '', jours: 7 });
  const [link, setLink] = useState(null);
  const [audit, setAudit] = useState(null);
  const write = can('reports.write');
  if (history.status === 'loading' && !history.data) return <LoadingState />;
  const rows = history.data?.rapports ?? [];

  const show = async (id) => {
    if (open === id) return setOpen(null);
    setAudit(null);
    const answer = await api.get(`/fin/entreprise/rapports/generes/${id}`).catch(() => null);
    setDetail(answer?.rapport ?? null);
    setOpen(id);
  };
  const showAudit = async (id) => {
    const answer = await api.get(`/fin/entreprise/rapports/generes/${id}/audit`).catch(() => null);
    setAudit(answer ? { id, evenements: answer.evenements } : null);
  };
  const doShare = async (e, id) => {
    e.preventDefault();
    let answer = null;
    if (
      await run(
        async () =>
          (answer = await api.post(
            `/fin/entreprise/rapports/generes/${id}/partages`,
            {
              destinataire: share.destinataire.trim(),
              joursValidite: Number(share.jours),
            },
            { idempotencyKey: newIdempotencyKey() },
          )),
        'reports.shared',
      )
    ) {
      setLink({
        id,
        url: `${window.location.origin}/rapport-partage/${answer.secret}`,
      });
      setSharing(null);
      setShare({ destinataire: '', jours: 7 });
      history.reload();
    }
  };

  return (
    <section className="startup-validation" aria-labelledby="reports-history-title">
      <h2 id="reports-history-title">
        <History size={18} aria-hidden="true" /> {t('reports.historyTitle')}
      </h2>
      <p className="business-blocked-intro">{t('reports.historyIntro')}</p>
      {rows.length === 0 ? (
        <p className="business-empty">{t('reports.historyEmpty')}</p>
      ) : (
        <ul className="business-late">
          {rows.map((r) => (
            <li key={r.id} className="report-history-item">
              <span className="business-late-label">
                <strong>
                  {t('reports.numberLine', { number: r.numero })} — {r.titre}
                </strong>{' '}
                · {t('reports.versionShort', { version: r.version })} ·{' '}
                {t('reports.periodLine', {
                  from: formatDate(i18n.language, r.periode.du),
                  to: formatDate(i18n.language, r.periode.au),
                })}{' '}
                ·{' '}
                {t('reports.generatedOn', {
                  date: formatDate(i18n.language, r.creeLe),
                })}
                {r.partiel && <span className="academy-tag vault-tag-soon">{t('reports.partial')}</span>}
              </span>
              <span className="inv-actions">
                <Button type="button" variant="ghost" onClick={() => show(r.id)}>
                  {t(open === r.id ? 'reports.hide' : 'reports.view')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/rapports/generes/${r.id}/export`, `rapport-${r.numero}-v${r.version}.csv`)}>
                  <Download size={14} aria-hidden="true" /> {t('reports.download')}
                </Button>
                {write && (
                  <Button type="button" variant="ghost" onClick={() => setSharing(sharing === r.id ? null : r.id)}>
                    <Share2 size={14} aria-hidden="true" /> {t('reports.share')}
                  </Button>
                )}
                <Button type="button" variant="ghost" onClick={() => showAudit(r.id)}>
                  {t('reports.audit')}
                </Button>
              </span>
              {sharing === r.id && (
                <form className="business-form" onSubmit={(e) => doShare(e, r.id)}>
                  <div className="business-form-row">
                    <label className="regw-wide">
                      {fieldLabel(t('reports.recipient'))}
                      <input
                        required
                        minLength={2}
                        maxLength={160}
                        value={share.destinataire}
                        onChange={(e) => setShare({ ...share, destinataire: e.target.value })}
                        placeholder={t('reports.recipientPlaceholder')}
                      />
                    </label>
                    <label>
                      {fieldLabel(t('reports.validity'))}
                      <select value={share.jours} onChange={(e) => setShare({ ...share, jours: e.target.value })}>
                        {[1, 7, 15, 30].map((n) => (
                          <option key={n} value={n}>
                            {t('reports.days', { count: n })}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <Button type="submit">{t('reports.createLink')}</Button>
                </form>
              )}
              {link?.id === r.id && (
                <p className="inv-link-line" role="status">
                  {t('reports.linkOnce')} <code>{link.url}</code>{' '}
                  <Button type="button" variant="ghost" onClick={() => navigator.clipboard?.writeText(link.url)}>
                    <Copy size={14} aria-hidden="true" /> {t('reports.copy')}
                  </Button>
                </p>
              )}
              {r.partages.length > 0 && (
                <ul className="report-shares">
                  {r.partages.map((s) => (
                    <li key={s.id}>
                      {s.destinataire} · {t(`reports.shareStatuses.${s.statut}`)} ·{' '}
                      {s.statut === 'actif'
                        ? t('reports.until', {
                            date: formatDate(i18n.language, s.expireLe),
                          })
                        : ''}{' '}
                      · {t('reports.views', { count: s.consultations })}
                      {write && s.statut === 'actif' && (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={async () =>
                            (await askConfirm(t('reports.unshareConfirm'))) &&
                            run(() => api.post(`/fin/entreprise/rapports/generes/${r.id}/partages/${s.id}/annuler`, {}), 'reports.unshared').then((ok) => ok && history.reload())
                          }
                        >
                          {t('reports.unshare')}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {audit?.id === r.id && (
                <details open>
                  <summary>{t('reports.auditTitle')}</summary>
                  <ul>
                    {audit.evenements.map((e, i) => (
                      <li key={i}>
                        {formatDate(i18n.language, e.le)} —{' '}
                        {t(`reports.events.${e.action}`, {
                          who: e.qui ?? '—',
                          recipient: e.destinataire ?? '—',
                        })}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {open === r.id && detail && <ReportTable result={detail.resultat} currency={detail.devise ?? business.currency} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
