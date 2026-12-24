import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Building2, Handshake, Inbox, Mail, Store, Ticket, Trash2, UserPlus, Users } from 'lucide-react';
import { InstitutionSeatsAdmin } from './InstitutionSeatsAdmin.jsx';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { formatDate } from '../../../lib/format.js';
import Button from '../../../components/ui/Button.jsx';
import DateInput from '../../../components/ui/DateInput.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import '../../entreprise/Business.css';
import './PartnersAdmin.css';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';

// P13-05, lot G (2026-11-24): the partners' offers the organisations can
// consult (ECR-0159, 0160), and the follow-up of the requests they send
// (ECR-0161, 0288). Commercial information, dated and sourced; never a
// recommendation.
//
// R21 (2026-11-29): the page says how it works (a space, its members, its
// offers), and is cut in three parts. A space without member says that nobody
// can open it yet; a member is added with an e-mail field, not a pop-up.

const TYPES = ['accountant', 'bank', 'leasing', 'insurance', 'microfinance', 'crowdfunding', 'support', 'training', 'institution', 'other'];
const PUBLICS = ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07', 'PUB-08', 'PUB-09', 'PUB-10'];
const STATUSES = ['sent', 'received', 'in_review', 'answered', 'closed'];
const PARTS = [
  { key: 'spaces', icon: Building2 },
  { key: 'offers', icon: Store },
  { key: 'requests', icon: Inbox },
  // ECR-0143 (2026-12-07): the institutional offers and their invoices.
  { key: 'seats', icon: Ticket },
  // complement 3 (2026-12-19): the professional qualities declared in the firms, verified here.
  { key: 'qualities', icon: BadgeCheck },
];
const empty = { partnerName: '', partnerType: 'bank', title: '', description: '', authorization: '', verifiedAt: '', wilayas: '', publics: [], conditions: '', fees: '', sourceUrl: '', contactEmail: '', validUntil: '', amountMin: '', amountMax: '', durationMaxMonths: '' };
const iso = (date) => new Date(`${date}T00:00:00.000Z`).toISOString();

export default function PartnersAdminPage() {
  const { t } = useTranslation();
  const offers = useApi('/admin/partenaires/offres');
  const requests = useApi('/admin/partenaires/demandes');
  const spaces = useApi('/admin/partenaires/espaces');
  const [part, setPart] = useState('spaces');
  const [message, setMessage] = useState(null);

  if (offers.status === 'loading' && !offers.data) return <LoadingState />;
  if (offers.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={offers.reload} />;

  const run = async (action, okKey, reload) => {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      reload();
      return true;
    } catch (err) {
      const reason = err?.details?.reason;
      setMessage({ kind: 'error', text: reason ? t(`adminPartners.errors.${reason}`, { ...err.details, defaultValue: t(errorKey(err)) }) : t(errorKey(err)) });
      return false;
    }
  };

  const counts = {
    spaces: spaces.data?.espaces?.length ?? 0,
    offers: offers.data?.offres?.length ?? 0,
    requests: requests.data?.demandes?.length ?? 0,
    seats: null,
  };

  return (
    <>
      <PageToolbar title={t('adminPartners.title')} subtitle={t('adminPartners.intro')} />

      <section className="partners-how" aria-labelledby="partners-how-title">
        <h2 id="partners-how-title">
          <Handshake size={20} aria-hidden="true" /> {t('adminPartners.howTitle')}
        </h2>
        <ol>
          <li>
            <strong>{t('adminPartners.how1Title')}</strong>
            <span>{t('adminPartners.how1')}</span>
          </li>
          <li>
            <strong>{t('adminPartners.how2Title')}</strong>
            <span>{t('adminPartners.how2')}</span>
          </li>
          <li>
            <strong>{t('adminPartners.how3Title')}</strong>
            <span>{t('adminPartners.how3')}</span>
          </li>
        </ol>
      </section>

      <div className="business-tabs partners-tabs" role="tablist" aria-label={t('adminPartners.title')}>
        {PARTS.map(({ key, icon: Icon }) => (
          <button key={key} type="button" role="tab" id={`partners-tab-${key}`} aria-selected={part === key} className={part === key ? 'business-tab is-on' : 'business-tab'} onClick={() => setPart(key)}>
            <Icon size={17} aria-hidden="true" />
            <span>{t(`adminPartners.parts.${key}`)}</span>
            {counts[key] !== null && <span className="partners-count">{counts[key]}</span>}
          </button>
        ))}
      </div>

      {message && (
        <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {message.text}
        </p>
      )}

      {part === 'spaces' && <Spaces spaces={spaces} run={run} />}
      {part === 'offers' && <Offers offers={offers} spaces={spaces} run={run} />}
      {part === 'requests' && <Requests requests={requests} run={run} />}
      {part === 'seats' && <InstitutionSeatsAdmin run={run} />}
      {part === 'qualities' && <Qualities run={run} />}
    </>
  );
}

// ---- the offers -------------------------------------------------------------------

function Offers({ offers, spaces, run }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(empty);
  const set = (f) => (e) => setForm((p) => ({ ...p, [f]: e.target.value }));
  const list = offers.data?.offres ?? [];
  const financers = (spaces.data?.espaces ?? []).filter((sp) => sp.kind === 'financer');
  return (
    <section className="partners-part" aria-labelledby="partners-offers-title">
      <h2 id="partners-offers-title">{t('adminPartners.offersTitle')}</h2>
      <p className="partners-intro">{t('adminPartners.offersIntro')}</p>
      {list.length === 0 ? (
        <p className="business-empty">{t('adminPartners.noOffer')}</p>
      ) : (
        <div className="cms-table-wrap">
          <table className="cms-table partners-table">
            <caption className="sr-only">{t('adminPartners.offersTitle')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('adminPartners.partner')}</th>
                <th scope="col">{t('adminPartners.offerTitle')}</th>
                <th scope="col">{t('adminPartners.receivingSpace')}</th>
                <th scope="col">{t('adminPartners.requests')}</th>
                <th scope="col">{t('adminPartners.state')}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id}>
                  <th scope="row">
                    <span className="partners-name">{o.partnerName}</span>
                    <span className="partners-type">{t(`business.g.types.${o.partnerType}`)}</span>
                  </th>
                  <td>{o.title}</td>
                  <td>
                    {/* Lot I: the financer's space that answers this offer's requests. */}
                    <select
                      aria-label={t('adminPartners.spaceOf', { name: o.partnerName })}
                      value={o.spaceId ?? ''}
                      onChange={(e) => run(() => api.patch(`/admin/partenaires/offres/${o.id}`, { spaceId: e.target.value || null }), 'adminPartners.saved', offers.reload)}
                    >
                      <option value="">{t('adminPartners.noSpace')}</option>
                      {financers.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span className="partners-number">{o._count.requests}</span>
                  </td>
                  <td>
                    <div className="partners-state">
                      <span className={o.active ? 'partners-badge is-on' : 'partners-badge'}>{o.active ? t('adminPartners.active') : t('adminPartners.inactive')}</span>
                      {/* SRV-0161: a regulated partner is reachable only with an agrément checked within the year. */}
                      {o.agrement && o.agrement !== 'not_required' && <span className={o.agrement === 'valid' ? 'partners-badge is-on' : 'partners-badge'}>{t(`adminPartners.agrement.${o.agrement}`)}</span>}
                      <Button type="button" variant="secondary" onClick={() => run(() => api.patch(`/admin/partenaires/offres/${o.id}`, { active: !o.active }), 'adminPartners.saved', offers.reload)}>
                        {o.active ? t('adminPartners.deactivate') : t('adminPartners.activate')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 className="partners-subtitle">{t('adminPartners.newOffer')}</h3>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const opt = (v) => (v.trim() ? v.trim() : undefined);
          const body = {
            partnerName: form.partnerName.trim(),
            partnerType: form.partnerType,
            title: form.title.trim(),
            description: form.description.trim(),
            wilayas: form.wilayas.split(',').map((w) => w.trim()).filter(Boolean),
            publics: form.publics,
            ...(opt(form.authorization) ? { authorization: opt(form.authorization) } : {}),
            ...(form.verifiedAt ? { verifiedAt: iso(form.verifiedAt) } : {}),
            ...(opt(form.conditions) ? { conditions: opt(form.conditions) } : {}),
            ...(opt(form.fees) ? { fees: opt(form.fees) } : {}),
            ...(opt(form.sourceUrl) ? { sourceUrl: opt(form.sourceUrl) } : {}),
            ...(opt(form.contactEmail) ? { contactEmail: opt(form.contactEmail) } : {}),
            ...(form.validUntil ? { validUntil: iso(form.validUntil) } : {}),
            // REC-007: the declared range (in dinars, sent in centimes) and the longest duration.
            ...(Number(form.amountMin) > 0 ? { amountMin: Math.round(Number(form.amountMin) * 100), currency: 'DZD' } : {}),
            ...(Number(form.amountMax) > 0 ? { amountMax: Math.round(Number(form.amountMax) * 100), currency: 'DZD' } : {}),
            ...(Number(form.durationMaxMonths) > 0 ? { durationMaxMonths: Math.round(Number(form.durationMaxMonths)) } : {}),
          };
          if (await run(() => api.post('/admin/partenaires/offres', body), 'adminPartners.created', offers.reload)) setForm(empty);
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('adminPartners.partner'))}
            <input value={form.partnerName} onChange={set('partnerName')} maxLength={160} required />
          </label>
          <label>
            {fieldLabel(t('business.g.partnerType'))}
            <select value={form.partnerType} onChange={set('partnerType')}>
              {TYPES.map((k) => (
                <option key={k} value={k}>
                  {t(`business.g.types.${k}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('adminPartners.offerTitle'))}
            <input value={form.title} onChange={set('title')} maxLength={200} required />
          </label>
        </div>
        <label>
          {fieldLabel(t('adminPartners.description'))}
          <textarea className="inv-preview" rows={3} value={form.description} onChange={set('description')} maxLength={5000} required />
        </label>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('adminPartners.authorization'))}
            <input value={form.authorization} onChange={set('authorization')} maxLength={160} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.verifiedAt'))}
            <DateInput value={form.verifiedAt} onChange={set('verifiedAt')} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.validUntil'))}
            <DateInput value={form.validUntil} onChange={set('validUntil')} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.wilayas'))}
            <input value={form.wilayas} onChange={set('wilayas')} placeholder={t('adminPartners.wilayasHint')} />
          </label>
        </div>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('adminPartners.conditions'))}
            <input value={form.conditions} onChange={set('conditions')} maxLength={5000} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.fees'))}
            <input value={form.fees} onChange={set('fees')} maxLength={300} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.amountMin'))}
            <input type="number" min="0" value={form.amountMin} onChange={set('amountMin')} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.amountMax'))}
            <input type="number" min="0" value={form.amountMax} onChange={set('amountMax')} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.durationMax'))}
            <input type="number" min="1" max="600" value={form.durationMaxMonths} onChange={set('durationMaxMonths')} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.source'))}
            <input type="url" value={form.sourceUrl} onChange={set('sourceUrl')} maxLength={300} />
          </label>
          <label>
            {fieldLabel(t('adminPartners.contact'))}
            <input type="email" value={form.contactEmail} onChange={set('contactEmail')} maxLength={254} />
          </label>
        </div>
        <fieldset className="business-fieldset partners-publics">
          <legend>{fieldLabel(t('adminPartners.publics'))}</legend>
          {PUBLICS.map((p) => (
            <label key={p} className="pilot-check">
              <input type="checkbox" checked={form.publics.includes(p)} onChange={() => setForm((f) => ({ ...f, publics: f.publics.includes(p) ? f.publics.filter((x) => x !== p) : [...f.publics, p] }))} />
              {fieldLabel(t(`business.org.publics.${p}`))}
            </label>
          ))}
        </fieldset>
        <div className="business-form-actions">
          <Button type="submit" variant="primary">
            {t('adminPartners.add')}
          </Button>
        </div>
      </form>
    </section>
  );
}

// ---- the requests -----------------------------------------------------------------

function Requests({ requests, run }) {
  const { t, i18n } = useTranslation();
  const list = requests.data?.demandes ?? [];
  return (
    <section className="partners-part" aria-labelledby="partners-requests-title">
      <h2 id="partners-requests-title">{t('adminPartners.requestsTitle')}</h2>
      <p className="partners-intro">{t('adminPartners.requestsIntro')}</p>
      {list.length === 0 ? (
        <p className="business-empty">{t('adminPartners.noRequest')}</p>
      ) : (
        <ul className="trade-pieces partners-requests">
          {list.map((r) => (
            <li key={r.id}>
              <span>
                <strong>{r.business.name}</strong> → {r.offer.partnerName} · {r.motive}
                <span className="inv-muted">
                  {' '}
                  · {formatDate(i18n.language, r.createdAt)} · {t('adminPartners.shared', { items: r.sharedItems.map((i) => t(`business.g.shareable.${i}`)).join(', ') || '—' })}
                </span>
              </span>
              <span className="dia-actions">
                {r.status === 'withdrawn' ? (
                  <span className="business-document-state">{t('business.g.requestStatuses.withdrawn')}</span>
                ) : (
                  <select
                    aria-label={t('adminPartners.state')}
                    value={r.status}
                    onChange={(e) => {
                      const note = window.prompt(t('adminPartners.note')) ?? undefined;
                      run(() => api.patch(`/admin/partenaires/demandes/${r.id}`, { status: e.target.value, ...(note ? { note } : {}) }), 'adminPartners.saved', requests.reload);
                    }}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`business.g.requestStatuses.${s}`)}
                      </option>
                    ))}
                  </select>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- the partners' spaces ---------------------------------------------------------
// Lot I (2026-11-25): the partners' own spaces (financer, institution,
// crowdfunding platform), their members and licences.
// R23: 'accounting' — an accounting firm, with its manager, controllers and collaborators.
const KINDS = ['financer', 'institution', 'cip', 'accounting'];
const FIRM_ROLES = ['manager', 'controller', 'member'];
const INSTITUTION_ROLES = ['member', 'trainer'];

function Spaces({ spaces, run }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: '', kind: 'financer', licences: '0', anonymityThreshold: '5' });
  const list = spaces.data?.espaces ?? [];
  return (
    <section className="partners-part" aria-labelledby="partners-spaces-title">
      <h2 id="partners-spaces-title">{t('adminPartners.spacesTitle')}</h2>
      <p className="partners-intro">{t('adminPartners.spacesIntro')}</p>

      {list.length === 0 ? (
        <p className="business-empty">{t('adminPartners.noSpaceYet')}</p>
      ) : (
        <ul className="business-documents partners-spaces">
          {list.map((sp) => (
            <SpaceCard key={sp.id} space={sp} run={run} reload={spaces.reload} />
          ))}
        </ul>
      )}

      <h3 className="partners-subtitle">{t('adminPartners.newSpace')}</h3>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = { name: form.name.trim(), kind: form.kind, licences: Number(form.licences || 0), anonymityThreshold: Number(form.anonymityThreshold || 5) };
          if (await run(() => api.post('/admin/partenaires/espaces', body), 'adminPartners.spaceCreated', spaces.reload)) setForm((p) => ({ ...p, name: '' }));
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('adminPartners.spaceName'))}
            <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} maxLength={160} placeholder={t('adminPartners.spaceNameHint')} required />
          </label>
          <label>
            {fieldLabel(t('adminPartners.spaceKind'))}
            <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`adminPartners.kinds.${k}`)}
                </option>
              ))}
            </select>
          </label>
          {form.kind === 'institution' && (
            <>
              <label>
                {fieldLabel(t('adminPartners.licences'))}
                <input type="number" min="0" value={form.licences} onChange={(e) => setForm((p) => ({ ...p, licences: e.target.value }))} />
              </label>
              <label>
                {fieldLabel(t('adminPartners.threshold'))}
                <input type="number" min="1" max="100" value={form.anonymityThreshold} onChange={(e) => setForm((p) => ({ ...p, anonymityThreshold: e.target.value }))} />
              </label>
            </>
          )}
        </div>
        <p className="fin-hint">{t(`adminPartners.kindHelp.${form.kind}`)}</p>
        <div className="business-form-actions">
          <Button type="submit" variant="primary">
            <Building2 size={16} aria-hidden="true" />
            {t('adminPartners.createSpace')}
          </Button>
        </div>
      </form>
    </section>
  );
}

function SpaceCard({ space: sp, run, reload }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const firm = sp.kind === 'accounting';
  const institution = sp.kind === 'institution';
  const [role, setRole] = useState(firm ? 'manager' : 'member');
  return (
    <li className={`business-document partners-space partners-space-${sp.kind}${sp.active ? '' : ' is-off'}`}>
      <div className="business-document-head">
        <strong className="partners-space-name">{sp.name}</strong>
        <span className="inv-badge">{t(`adminPartners.kinds.${sp.kind}`)}</span>
        {sp.kind === 'institution' && <span className="inv-muted">{t('adminPartners.licencesOf', { n: sp.licences || t('adminPartners.unlimited') })}</span>}
        <span className={sp.active ? 'partners-badge is-on' : 'partners-badge'}>{sp.active ? t('adminPartners.active') : t('adminPartners.inactive')}</span>
      </div>
      <p className="partners-kind-help">{t(`adminPartners.kindHelp.${sp.kind}`)}</p>

      <div className="partners-members">
        <h4>
          <Users size={16} aria-hidden="true" /> {t('adminPartners.membersTitle', { count: sp.members.length })}
        </h4>
        {sp.members.length === 0 ? (
          <p className="partners-no-member">{t('adminPartners.noMember')}</p>
        ) : (
          <ul className="trade-pieces">
            {sp.members.map((m) => (
              <li key={m.id}>
                <span>
                  <Mail size={14} aria-hidden="true" /> {m.user.email}
                  {firm && <span className="inv-badge">{t(`firm.roles.${m.role}`)}</span>}
                  {institution && m.role === 'trainer' && <span className="inv-badge">{t('institution.roles.trainer')}</span>}
                </span>
                <Button type="button" variant="secondary" className="inv-danger" onClick={() => run(() => api.delete(`/admin/partenaires/espaces/${sp.id}/membres/${m.id}`), 'adminPartners.saved', reload)}>
                  <Trash2 size={15} aria-hidden="true" />
                  {t('adminPartners.removeMember')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="partners-add-member"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api.post(`/admin/partenaires/espaces/${sp.id}/membres`, { email: email.trim(), ...(firm || institution ? { role } : {}) }), 'adminPartners.memberAdded', reload)) setEmail('');
          }}
        >
          <label>
            {fieldLabel(t('adminPartners.memberEmail'))}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} placeholder="nom@exemple.dz" required />
          </label>
          {firm && (
            <label>
              {fieldLabel(t('firm.roleLabel'))}
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {FIRM_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`firm.roles.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {institution && (
            <label>
              {fieldLabel(t('institution.roleLabel'))}
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {INSTITUTION_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`institution.roles.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button type="submit" variant="primary">
            <UserPlus size={16} aria-hidden="true" />
            {t('adminPartners.addMember')}
          </Button>
        </form>
        <p className="fin-hint">{t('adminPartners.memberWhere')}</p>
      </div>

      <div className="inv-actions">
        {sp.kind === 'institution' && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const value = window.prompt(t('adminPartners.licencesPrompt'), String(sp.licences));
              if (value !== null && /^\d+$/.test(value.trim())) run(() => api.patch(`/admin/partenaires/espaces/${sp.id}`, { licences: Number(value.trim()) }), 'adminPartners.saved', reload);
            }}
          >
            {t('adminPartners.changeLicences')}
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={() => run(() => api.patch(`/admin/partenaires/espaces/${sp.id}`, { active: !sp.active }), 'adminPartners.saved', reload)}>
          {sp.active ? t('adminPartners.deactivateSpace') : t('adminPartners.activateSpace')}
        </Button>
      </div>
    </li>
  );
}

// ---- complement 3: the professional qualities to verify ------------------------------------

function Qualities({ run }) {
  const { t } = useTranslation();
  const list = useApi('/admin/partenaires/qualites');
  const rows = list.data?.qualites ?? [];
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  return (
    <section className="partners-part" aria-labelledby="partners-qualities-title">
      <h2 id="partners-qualities-title">{t('adminPartners.qualities.title')}</h2>
      <p className="inv-muted">{t('adminPartners.qualities.intro')}</p>
      {rows.length === 0 ? (
        <p className="business-empty">{t('adminPartners.qualities.none')}</p>
      ) : (
        <ul className="business-documents" id="admin-qualities">
          {rows.map((q) => (
            <li key={q.id} className="business-document">
              <div className="business-document-head">
                <strong>{q.nom || q.email}</strong>
                <span>{q.cabinet}</span>
                <span className="inv-badge">{t(`firm.quality.kinds.${q.qualite}`)}</span>
                <span className="inv-muted">{t('adminPartners.qualities.ref', { ref: q.reference })}</span>
              </div>
              <div className="inv-actions">
                <Button type="button" variant="secondary" onClick={() => run(() => api.post(`/admin/partenaires/qualites/${q.id}`, { approve: true }), 'adminPartners.qualities.verified', list.reload)}>
                  {t('adminPartners.qualities.approve')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => run(() => api.post(`/admin/partenaires/qualites/${q.id}`, { approve: false }), 'adminPartners.qualities.refused', list.reload)}>
                  {t('adminPartners.qualities.refuse')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
