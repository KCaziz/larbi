import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Copy, FileCheck2, FolderLock, Link2, Scale, Trash2, Upload } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate, formatRatio } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './Watch.css';

// Startups — capital et investisseurs (2026-12-07): ECR-0068 / ECR-0218 valuation and dilution, ECR-0220 the
// data room, ECR-0070 the investor pack. Nothing here moves money: FINCLUDIA neither raises nor invests.
const pct = (v) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(1).replace('.0', '')} %`);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const yearAgo = () => new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);

export function InvestorsSection({ business, can, run }) {
  return (
    <>
      <RoundsSection business={business} can={can} run={run} />
      <DataRoomSection can={can} run={run} />
      <InvestorPackSection business={business} can={can} run={run} />
    </>
  );
}

// ---- ECR-0068 / ECR-0218 ---------------------------------------------------------------------

function RoundsSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/levees');
  const currency = business.currency;
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, currency));
  const [form, setForm] = useState({ libelle: '', avant: '', apport: '', options: '', plafond: '' });
  const [result, setResult] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const write = can('investors.write');
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;

  const body = () => {
    const avant = toMinorUnits(form.avant, currency, { allowZero: true });
    const apport = toMinorUnits(form.apport, currency);
    const options = form.options.trim() === '' ? 0 : Number(form.options.replace(',', '.')) / 100;
    const plafond = form.plafond.trim() === '' ? null : Number(form.plafond.replace(',', '.')) / 100;
    const bad = avant === null || apport === null || Number.isNaN(options) || options < 0 || options > 0.5 || (plafond !== null && (Number.isNaN(plafond) || plafond <= 0 || plafond > 1));
    setInvalid(bad);
    return bad ? null : { valorisationAvant: avant, apport, options, plafondDilution: plafond };
  };
  const simulate = async () => {
    const b = body();
    if (b) setResult(await api.post('/fin/entreprise/levees/simulation', b).catch(() => null));
  };
  const save = async () => {
    const b = body();
    if (!b || !form.libelle.trim()) return setInvalid(true);
    if (await run(() => api.post('/fin/entreprise/levees', { libelle: form.libelle.trim(), ...b }, { idempotencyKey: newIdempotencyKey() }), 'investors.rounds.saved')) {
      data.reload();
      setResult(null);
      setForm({ libelle: '', avant: '', apport: '', options: '', plafond: '' });
    }
  };

  return (
    <section className="startup-validation" aria-labelledby="rounds-title">
      <h2 id="rounds-title">
        <Scale size={18} aria-hidden="true" /> {t('investors.rounds.title')}
      </h2>
      <p className="business-blocked-intro">{t('investors.rounds.intro')}</p>
      {v.registre.partsEmises === 0 && <p className="business-document-warning">{t('investors.rounds.noCapTable')}</p>}

      <form className="business-form" onSubmit={(e) => e.preventDefault()}>
        <div className="business-form-row">
          <label className="regw-wide">
            {fieldLabel(t('investors.rounds.label'))}
            <input value={form.libelle} maxLength={120} onChange={(e) => setForm({ ...form, libelle: e.target.value })} placeholder={t('investors.rounds.labelPlaceholder')} />
          </label>
          <label>
            {fieldLabel(t('investors.rounds.preMoney'))}
            <input inputMode="decimal" value={form.avant} onChange={(e) => setForm({ ...form, avant: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('investors.rounds.amount'))}
            <input inputMode="decimal" value={form.apport} onChange={(e) => setForm({ ...form, apport: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('investors.rounds.pool'))}
            <input inputMode="decimal" value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} placeholder="0" />
          </label>
          <label>
            {fieldLabel(t('investors.rounds.cap'))}
            <input inputMode="decimal" value={form.plafond} onChange={(e) => setForm({ ...form, plafond: e.target.value })} placeholder="—" />
          </label>
        </div>
        <div className="business-form-row">
          <Button type="button" onClick={simulate}>
            {t('investors.rounds.simulate')}
          </Button>
          {write && (
            <Button type="button" variant="secondary" onClick={save}>
              {t('investors.rounds.save')}
            </Button>
          )}
        </div>
        {invalid && <p className="form-error" role="alert">{t('investors.invalid')}</p>}
      </form>

      {result && <RoundResult result={result} money={money} />}

      {v.scenarios.length > 0 && (
        <>
          <h3>{t('investors.rounds.compare')}</h3>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <thead>
                <tr>
                  <th scope="col">{t('investors.rounds.scenario')}</th>
                  <th scope="col">{t('investors.rounds.postMoney')}</th>
                  <th scope="col">{t('investors.rounds.investorShare')}</th>
                  <th scope="col">{t('investors.rounds.dilution')}</th>
                  <th scope="col">{t('investors.rounds.price')}</th>
                  <th scope="col">{t('investors.rounds.foundersAfter')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('investors.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {v.scenarios.map((s) => (
                  <tr key={s.id} className={s.resultat.alertes?.includes('aboveCap') ? 'is-over' : undefined}>
                    <th scope="row">{s.libelle}</th>
                    {s.resultat.calculable ? (
                      <>
                        <td>{money(s.resultat.valorisationApres)}</td>
                        <td>{pct(s.resultat.partInvestisseurs)}</td>
                        <td>
                          {pct(s.resultat.dilution)}
                          {s.resultat.alertes.includes('aboveCap') && <strong> · {t('investors.rounds.alerts.aboveCap')}</strong>}
                        </td>
                        <td>{money(s.resultat.prixParPart)}</td>
                        <td>{pct(s.resultat.partFondateursApres)}</td>
                      </>
                    ) : (
                      <td colSpan={5}>{t(`investors.rounds.alerts.${s.resultat.alertes[0]}`)}</td>
                    )}
                    <td className="inv-actions">
                      <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/levees/${s.id}/export`, 'capital-apres-tour.csv')}>
                        {t('investors.rounds.export')}
                      </Button>
                      {write && (
                        <button type="button" className="inv-icon" aria-label={t('investors.delete')} onClick={async () => (await askConfirm(t('investors.rounds.deleteConfirm'))) && run(() => api.delete(`/fin/entreprise/levees/${s.id}`), 'investors.deleted').then((ok) => ok && data.reload())}>
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="watch-ref">{t('investors.rounds.note')}</p>
    </section>
  );
}

function RoundResult({ result, money }) {
  const { t } = useTranslation();
  if (!result.calculable) return <p className="business-document-warning">{t(`investors.rounds.alerts.${result.alertes[0]}`)}</p>;
  const label = (l) => l.nom ?? t(`investors.rounds.lines.${l.categorie}`);
  return (
    <div>
      <ul className="startup-stats">
        <li>
          <span>{t('investors.rounds.postMoney')}</span>
          <strong>{money(result.valorisationApres)}</strong>
        </li>
        <li>
          <span>{t('investors.rounds.investorShare')}</span>
          <strong>{pct(result.partInvestisseurs)}</strong>
        </li>
        <li>
          <span>{t('investors.rounds.dilution')}</span>
          <strong>{pct(result.dilution)}</strong>
        </li>
        <li>
          <span>{t('investors.rounds.price')}</span>
          <strong>{money(result.prixParPart)}</strong>
        </li>
      </ul>
      {result.alertes
        .filter((a) => a !== 'noCapTable')
        .map((a) => (
          <p key={a} className="business-document-warning">
            <AlertTriangle size={14} aria-hidden="true" /> {t(`investors.rounds.alerts.${a}`)}
          </p>
        ))}
      {result.lignes.length > 0 && (
        <table className="pilot-table">
          <thead>
            <tr>
              <th scope="col">{t('investors.rounds.holder')}</th>
              <th scope="col">{t('investors.rounds.before')}</th>
              <th scope="col">{t('investors.rounds.after')}</th>
            </tr>
          </thead>
          <tbody>
            {result.lignes.map((l, i) => (
              <tr key={l.id ?? `${l.categorie}-${i}`}>
                <th scope="row">{label(l)}</th>
                <td>
                  {l.partsAvant} · {pct(l.pourcentageAvant)}
                </td>
                <td>
                  {l.partsApres} · {pct(l.pourcentageApres)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---- ECR-0220 --------------------------------------------------------------------------------

function DataRoomSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/salle-documentaire');
  const [form, setForm] = useState({ categorie: 'statuts', titre: '', confidentiel: false });
  const write = can('investors.write');
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };

  return (
    <section className="startup-validation" aria-labelledby="dataroom-title">
      <h2 id="dataroom-title">
        <FolderLock size={18} aria-hidden="true" /> {t('investors.room.title')}
      </h2>
      <p className="business-blocked-intro">{t('investors.room.intro')}</p>
      <ul className="startup-stats">
        <li>
          <span>{t('investors.room.completeness')}</span>
          <strong>
            {v.completude.complets} / {v.completude.attendus} · {pct(v.completude.taux)}
          </strong>
        </li>
      </ul>
      {v.completude.manquants.length > 0 && <p className="watch-ref">{t('investors.room.missing', { list: v.completude.manquants.map((c) => t(`investors.room.categories.${c}`)).join(', ') })}</p>}

      {v.documents.length === 0 ? (
        <p className="business-empty">{t('investors.room.empty')}</p>
      ) : (
        <ul className="business-late">
          {v.documents.map((d) => (
            <li key={d.id}>
              <span className="business-late-label">
                <strong>{d.titre}</strong> · {t(`investors.room.categories.${d.categorie}`)}
                {d.confidentiel && <span className="academy-tag"> {t('investors.room.confidential')}</span>}
                {' · '}
                {d.fichier ? t('investors.room.versionLine', { version: d.version, name: d.fichier.nom, date: formatDate(i18n.language, d.versions[0]?.le) }) : t('investors.room.noFile')}
                {d.statut === 'controle' && (
                  <span className="academy-tag">
                    <FileCheck2 size={12} aria-hidden="true" /> {t('investors.room.checked')}
                  </span>
                )}
              </span>
              <span className="inv-actions">
                {d.fichier && (
                  <Button type="button" variant="ghost" onClick={() => api.openFile(`/fin/entreprise/salle-documentaire/${d.id}/fichier`).catch(() => window.alert(t('investors.room.openFailed')))}>
                    {t('investors.room.open')}
                  </Button>
                )}
                {write && (
                  <label className="btn btn-ghost inv-upload">
                    <Upload size={14} aria-hidden="true" /> {t(d.fichier ? 'investors.room.newVersion' : 'investors.room.upload')}
                    <input
                      type="file"
                      className="sr-only"
                      accept="application/pdf,image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) act(() => api.upload(`/fin/entreprise/salle-documentaire/${d.id}/fichier`, file), 'investors.room.uploaded');
                      }}
                    />
                  </label>
                )}
                {write && d.fichier && d.statut !== 'controle' && (
                  <Button type="button" variant="ghost" onClick={() => act(() => api.post(`/fin/entreprise/salle-documentaire/${d.id}/controler`, {}), 'investors.room.checkedOk')}>
                    {t('investors.room.check')}
                  </Button>
                )}
                {write && (
                  <button type="button" className="inv-icon" aria-label={t('investors.delete')} onClick={async () => (await askConfirm(t('investors.room.deleteConfirm'))) && act(() => api.delete(`/fin/entreprise/salle-documentaire/${d.id}`), 'investors.deleted')}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </span>
              {d.versions.length > 1 && (
                <details>
                  <summary>{t('investors.room.history', { count: d.versions.length })}</summary>
                  <ul>
                    {d.versions.map((ver) => (
                      <li key={ver.version}>
                        {t('investors.room.historyLine', { version: ver.version, name: ver.nom, date: formatDate(i18n.language, ver.le) })} <code className="inv-muted">{ver.empreinte.slice(0, 12)}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}

      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => api.post('/fin/entreprise/salle-documentaire', { categorie: form.categorie, titre: form.titre.trim(), confidentiel: form.confidentiel }, { idempotencyKey: newIdempotencyKey() }), 'investors.room.added')) setForm({ ...form, titre: '', confidentiel: false });
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('investors.room.category'))}
              <select value={form.categorie} onChange={(e) => setForm({ ...form, categorie: e.target.value })}>
                {v.categories.map((c) => (
                  <option key={c} value={c}>
                    {t(`investors.room.categories.${c}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="regw-wide">
              {fieldLabel(t('investors.room.docTitle'))}
              <input value={form.titre} maxLength={160} required onChange={(e) => setForm({ ...form, titre: e.target.value })} />
            </label>
            <label className="pilot-check">
              <input type="checkbox" checked={form.confidentiel} onChange={(e) => setForm({ ...form, confidentiel: e.target.checked })} />
              {fieldLabel(t('investors.room.confidential'))}
            </label>
            <Button type="submit">{t('investors.room.add')}</Button>
          </div>
        </form>
      )}
    </section>
  );
}

// ---- ECR-0070 --------------------------------------------------------------------------------

function InvestorPackSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const packs = useApi('/fin/entreprise/dossiers-investisseurs');
  const room = useApi('/fin/entreprise/salle-documentaire');
  const rounds = useApi('/fin/entreprise/levees');
  const [form, setForm] = useState({ destinataire: '', du: yearAgo(), au: today(), documents: [], confidentiels: false, scenarioId: '', jours: 30, consentement: false });
  const [preview, setPreview] = useState(null);
  const [link, setLink] = useState(null);
  const write = can('investors.write');
  const money = (x) => (x === null || x === undefined ? t('fincludia.notComputed') : formatMoney(i18n.language, x, business.currency));
  const withFile = (room.data?.documents ?? []).filter((d) => d.fichier);
  const body = () => ({ du: form.du, au: form.au, documents: form.documents, autoriserConfidentiels: form.confidentiels, scenarioId: form.scenarioId || null });

  return (
    <section className="startup-validation" aria-labelledby="packs-title">
      <h2 id="packs-title">
        <Link2 size={18} aria-hidden="true" /> {t('investors.packs.title')}
      </h2>
      <p className="business-blocked-intro">{t('investors.packs.intro')}</p>
      {packs.data?.campagne && (
        <p className="business-hint" data-measure="campaignCoverage">
          {packs.data.campagne.couverture.resultat === null
            ? t('business.need.measures.campaignNone', { name: packs.data.campagne.nom })
            : t('business.need.measures.campaignCoverage', { name: packs.data.campagne.nom, done: packs.data.campagne.couverture.entrees.elementsValides, total: packs.data.campagne.couverture.entrees.elementsRequis, ratio: formatRatio(i18n.language, packs.data.campagne.couverture.resultat) })}{' '}
          {t(`business.need.measures.cip.${packs.data.campagne.couverture.statutCip}`)}
        </p>
      )}

      <form className="business-form" onSubmit={(e) => e.preventDefault()}>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('investors.packs.from'))}
            <DateInput value={form.du} onChange={(e) => setForm({ ...form, du: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('investors.packs.to'))}
            <DateInput value={form.au} onChange={(e) => setForm({ ...form, au: e.target.value })} required />
          </label>
          <label>
            {fieldLabel(t('investors.packs.round'))}
            <select value={form.scenarioId} onChange={(e) => setForm({ ...form, scenarioId: e.target.value })}>
              <option value="">{t('investors.packs.noRound')}</option>
              {(rounds.data?.scenarios ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.libelle}
                </option>
              ))}
            </select>
          </label>
        </div>
        {withFile.length > 0 && (
          <fieldset className="business-form-row">
            <legend>{fieldLabel(t('investors.packs.documents'))}</legend>
            {withFile.map((d) => (
              <label key={d.id} className="pilot-check">
                <input type="checkbox" checked={form.documents.includes(d.id)} onChange={(e) => setForm({ ...form, documents: e.target.checked ? [...form.documents, d.id] : form.documents.filter((x) => x !== d.id) })} />
                {d.titre}
                {d.confidentiel && ` (${t('investors.room.confidential')})`}
              </label>
            ))}
            <label className="pilot-check">
              <input type="checkbox" checked={form.confidentiels} onChange={(e) => setForm({ ...form, confidentiels: e.target.checked })} />
              {fieldLabel(t('investors.packs.allowConfidential'))}
            </label>
          </fieldset>
        )}
        <div className="business-form-row">
          <Button type="button" variant="secondary" onClick={async () => setPreview((await api.post('/fin/entreprise/dossiers-investisseurs/apercu', body()).catch(() => null))?.apercu ?? null)}>
            {t('investors.packs.preview')}
          </Button>
        </div>
      </form>

      {preview && <PackContent content={preview} money={money} />}

      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            let answer = null;
            const ok = await run(async () => {
              answer = await api.post('/fin/entreprise/dossiers-investisseurs', { ...body(), destinataire: form.destinataire.trim(), joursValidite: Number(form.jours), consentement: true }, { idempotencyKey: newIdempotencyKey() });
              return answer;
            }, 'investors.packs.generated');
            if (ok && answer?.secret) {
              setLink(`${window.location.origin}/dossier-investisseur/${answer.secret}`);
              setForm({ ...form, consentement: false });
              packs.reload();
            }
          }}
        >
          <h3>{t('investors.packs.generateTitle')}</h3>
          <div className="business-form-row">
            <label className="regw-wide">
              {fieldLabel(t('investors.packs.recipient'))}
              <input value={form.destinataire} maxLength={160} required onChange={(e) => setForm({ ...form, destinataire: e.target.value })} placeholder={t('investors.packs.recipientPlaceholder')} />
            </label>
            <label>
              {fieldLabel(t('investors.packs.validity'))}
              <select value={form.jours} onChange={(e) => setForm({ ...form, jours: e.target.value })}>
                {[7, 15, 30, 60, 90].map((n) => (
                  <option key={n} value={n}>
                    {t('investors.packs.days', { n })}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="pilot-check">
            <input type="checkbox" required checked={form.consentement} onChange={(e) => setForm({ ...form, consentement: e.target.checked })} />
            {fieldLabel(t('investors.packs.consent'))}
          </label>
          <div className="business-form-row">
            <Button type="submit" disabled={!form.consentement}>
              {t('investors.packs.generate')}
            </Button>
          </div>
        </form>
      )}

      {link && (
        <div className="business-document-warning" role="status">
          <p>{t('investors.packs.linkOnce')}</p>
          <p className="inv-link-line">
            <code>{link}</code>{' '}
            <Button type="button" variant="ghost" onClick={() => navigator.clipboard?.writeText(link)}>
              <Copy size={14} aria-hidden="true" /> {t('investors.packs.copy')}
            </Button>
          </p>
        </div>
      )}

      {(packs.data?.dossiers ?? []).length > 0 && (
        <table className="pilot-table">
          <thead>
            <tr>
              <th scope="col">{t('investors.packs.number')}</th>
              <th scope="col">{t('investors.packs.recipient')}</th>
              <th scope="col">{t('investors.packs.status')}</th>
              <th scope="col">{t('investors.packs.views')}</th>
              <th scope="col">
                <span className="sr-only">{t('investors.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {packs.data.dossiers.map((p) => (
              <tr key={p.id}>
                <td>{p.numero}</td>
                <td>{p.destinataire}</td>
                <td>
                  {t(`investors.packs.statuses.${p.statut}`)}
                  {p.statut === 'actif' && ` · ${t('investors.packs.until', { date: formatDate(i18n.language, p.expireLe) })}`}
                </td>
                <td>{t('investors.packs.viewsLine', { views: p.consultations, downloads: p.telechargements })}</td>
                <td>
                  {write && p.statut === 'actif' && (
                    <Button type="button" variant="ghost" onClick={async () => (await askConfirm(t('investors.packs.revokeConfirm'))) && run(() => api.post(`/fin/entreprise/dossiers-investisseurs/${p.id}/revoquer`, {}), 'investors.packs.revoked').then((ok) => ok && packs.reload())}>
                      {t('investors.packs.revoke')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="watch-ref">{t('investors.packs.never')}</p>
    </section>
  );
}

/** The pack as its recipient reads it — used in the preview and on the recipient's page. */
export function PackContent({ content, money, fileUrl = null }) {
  const { t, i18n } = useTranslation();
  const c = content;
  return (
    <div className="investor-pack">
      <h3>{t('investors.pack.market')}</h3>
      {c.marche ? (
        <ul>
          {c.marche.segment && <li>{t('investors.pack.segment', { text: c.marche.segment })}</li>}
          {c.marche.probleme && <li>{t('investors.pack.problem', { text: c.marche.probleme })}</li>}
          {c.marche.benefice && <li>{t('investors.pack.benefit', { text: c.marche.benefice })}</li>}
          {c.marche.tailleMarche && <li>{t('investors.pack.marketSize', { text: c.marche.tailleMarche })}</li>}
          {c.marche.statut && <li>{t(`investors.pack.vpStatus.${c.marche.statut}`)}</li>}
        </ul>
      ) : (
        <p className="business-empty">{t('investors.pack.noMarket')}</p>
      )}

      <h3>{t('investors.pack.traction')}</h3>
      {c.traction.etat === 'avantRevenus' ? (
        <p>{t('investors.pack.preRevenue')}</p>
      ) : (
        <ul>
          <li>{t('investors.pack.revenue', { amount: money(c.traction.chiffreAffaires), clients: c.traction.clients })}</li>
          {c.traction.revenuRecurrentMensuel !== null && <li>{t('investors.pack.mrr', { amount: money(c.traction.revenuRecurrentMensuel) })}</li>}
        </ul>
      )}
      {c.prevision && <p className="watch-ref">{t('investors.pack.forecastVsActual', { scenario: c.prevision.scenario, months: c.prevision.moisCompares, planned: money(c.prevision.ventesPrevues), actual: money(c.prevision.ventesReelles) })}</p>}

      <h3>{t('investors.pack.cash')}</h3>
      <ul>
        <li>{t('investors.pack.cashAvailable', { amount: money(c.tresorerie.disponible) })}</li>
        <li>{t('investors.pack.burn', { amount: money(c.tresorerie.consommationMensuelle) })}</li>
        <li>{c.tresorerie.autonomieMois === null ? t('investors.pack.runwayNone') : t('investors.pack.runway', { n: c.tresorerie.autonomieMois })}</li>
      </ul>

      {c.montantRecherche && (
        <>
          <h3>{t('investors.pack.amount')}</h3>
          {c.montantRecherche.calculable ? (
            <p>{t('investors.pack.amountLine', { amount: money(c.montantRecherche.apport), pre: money(c.montantRecherche.valorisationAvant), share: pct(c.montantRecherche.partInvestisseurs) })}</p>
          ) : (
            <p>{t(`investors.rounds.alerts.${c.montantRecherche.alertes[0]}`)}</p>
          )}
        </>
      )}

      {c.capital && (
        <>
          <h3>{t('investors.pack.capital')}</h3>
          <ul>
            {c.capital.map((r) => (
              <li key={r.categorie}>
                {t(`investors.pack.holderCategories.${r.categorie}`)} : {pct(r.pourcentage)}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>{t('investors.pack.proofs')}</h3>
      {c.preuves.length === 0 ? (
        <p className="business-empty">{t('investors.pack.noProof')}</p>
      ) : (
        <ul>
          {c.preuves.map((p, i) => (
            <li key={i}>
              {p.enonce}
              {p.resultat ? ` — ${p.resultat}` : ''}
              {p.le ? ` (${formatDate(i18n.language, p.le)})` : ''}
            </li>
          ))}
        </ul>
      )}

      <h3>{t('investors.pack.annexes')}</h3>
      {c.annexes.length === 0 ? (
        <p className="business-empty">{t('investors.pack.noAnnex')}</p>
      ) : (
        <ul>
          {c.annexes.map((a) => (
            <li key={a.id}>
              {fileUrl ? (
                <a href={fileUrl(a.id)} target="_blank" rel="noreferrer">
                  {a.titre}
                </a>
              ) : (
                a.titre
              )}{' '}
              · {t('investors.pack.annexLine', { version: a.version, date: a.le ? formatDate(i18n.language, a.le) : '—' })}
              {a.controle && ` · ${t('investors.room.checked')}`}
            </li>
          ))}
        </ul>
      )}
      {c.exclues?.length > 0 && <p className="watch-ref">{t('investors.pack.excluded', { list: c.exclues.map((x) => x.titre).join(', ') })}</p>}

      <h3>{t('investors.pack.verification')}</h3>
      <p className="watch-ref">{t('investors.pack.verificationLine', { invoices: c.verification.facturesEmises, payments: c.verification.reglements, checked: c.verification.documentsControles })}</p>
      <p className="watch-ref">{t('investors.pack.never')}</p>
    </div>
  );
}
