import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Clock, Plus, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { ClosingFile } from '../entreprise/ClosingFile.jsx';

// complement 3, « Espaces comptables et experts-comptables » (2026-12-19): the
// firm's home (deadlines at 7 and 30 days, missing pieces, visas waiting, team
// load), the professional quality, the missions with their time and fees, and
// the closing circuit of each client.

const nameOf = (business) => business?.tradeName || business?.name || '';
const MISSION_KINDS = ['tenue', 'revision', 'comptes', 'fiscalite', 'paie', 'conseil', 'audit'];
const MISSION_STATUSES = ['planned', 'in_progress', 'review', 'delivered', 'closed'];
const QUALITIES = ['comptable', 'expert_comptable', 'cac'];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function FirmHome({ p }) {
  const { t, i18n } = useTranslation();
  const h = p.accueil;
  if (!h) return null;
  const memberName = (id) => p.membres.find((m) => m.id === id)?.nom || p.membres.find((m) => m.id === id)?.email || '—';
  return (
    <div id="firm-home" className="trade-details">
      <h3 className="pilot-subtitle">{t('firm.home.title')}</h3>
      <ul className="trade-pieces">
        <li data-home="clients">
          <span>{t('firm.home.clients')}</span>
          <span className="business-document-state">{p.clients.length}</span>
        </li>
        <li data-home="deadlines7">
          <span>{t('firm.home.in7')}</span>
          <span className="business-document-state">{h.echeances7.length}</span>
        </li>
        <li data-home="deadlines30">
          <span>{t('firm.home.in30')}</span>
          <span className="business-document-state">{h.echeances30.length}</span>
        </li>
        <li data-home="late">
          <span>{t('firm.home.late')}</span>
          <span className="business-document-state">{h.enRetard}</span>
        </li>
        <li data-home="pieces">
          <span>{t('firm.home.missingPieces')}</span>
          <span className="business-document-state">{h.piecesManquantes}</span>
        </li>
        <li data-home="visas">
          <span>{t('firm.home.visas')}</span>
          <span className="business-document-state">{h.visasEnAttente.length}</span>
        </li>
      </ul>
      {h.echeances30.length > 0 && (
        <ul className="trade-pieces" id="firm-home-deadlines">
          {h.echeances30.map((d, i) => (
            <li key={i} className={d.date < today() ? 'dia-status-rejected' : ''}>
              <span>
                {d.client} · {t(`firm.home.kinds.${d.kind}`)} · {d.label}
              </span>
              <span className="business-document-state">{formatDate(i18n.language, d.date)}</span>
            </li>
          ))}
        </ul>
      )}
      {h.visasEnAttente.length > 0 && (
        <ul className="trade-pieces" id="firm-home-visas">
          {h.visasEnAttente.map((v) => (
            <li key={`${v.client}-${v.annee}`}>
              <span>
                {v.client} · {v.annee}
              </span>
              <span className="business-document-state">{t(`business.closing.statuses.${v.statut}`)}</span>
            </li>
          ))}
        </ul>
      )}
      {(h.tempsParClient ?? []).length > 0 && (
        <p className="inv-muted inv-note" id="firm-home-time">
          {t('firm.home.timeByClient')} : {h.tempsParClient.map((c) => t('firm.home.timeOf', { client: c.client, hours: c.heures })).join(' · ')}
        </p>
      )}
      {h.charge.length > 0 && (
        <p className="inv-muted inv-note" id="firm-home-load">
          {t('firm.home.load')} : {h.charge.map((c) => t('firm.home.loadOf', { name: memberName(c.memberId), done: c.validees, waiting: c.enAttente })).join(' · ')}
        </p>
      )}
    </div>
  );
}

/** The member's own professional quality: declared with a reference, verified by the platform. */
export function MyQuality({ base, p, act }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ quality: p.moi.qualite ?? 'comptable', ref: p.moi.qualiteRef ?? '' });
  return (
    <form
      id="firm-quality"
      className="business-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (form.ref.trim()) act(() => api.put(`${base}/qualite`, { quality: form.quality, ref: form.ref.trim() }), 'firm.quality.saved');
      }}
    >
      <h4>{t('firm.quality.title')}</h4>
      <p className="inv-muted inv-note" id="firm-quality-state">
        {p.moi.qualite ? t(p.moi.qualiteVerifiee ? 'firm.quality.verified' : 'firm.quality.pending', { quality: t(`firm.quality.kinds.${p.moi.qualite}`) }) : t('firm.quality.none')}
      </p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('firm.quality.kind'))}
          <select id="firm-quality-kind" value={form.quality} onChange={(e) => setForm((f) => ({ ...f, quality: e.target.value }))}>
            {QUALITIES.map((q) => (
              <option key={q} value={q}>
                {t(`firm.quality.kinds.${q}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('firm.quality.ref'))}
          <input id="firm-quality-ref" value={form.ref} onChange={(e) => setForm((f) => ({ ...f, ref: e.target.value }))} maxLength={80} required />
        </label>
      </div>
      <p className="inv-muted inv-note">{t('firm.quality.note')}</p>
      <Button type="submit" variant="secondary">
        {t('firm.quality.submit')}
      </Button>
    </form>
  );
}

export function FirmMissions({ base, p, clients, client, setClient, run }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/missions${client ? `?mandateId=${client}` : ''}`);
  const lead = ['manager', 'controller', 'expert'].includes(p.moi.role);
  const readOnly = p.moi.role === 'auditor';
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) list.reload();
    return done;
  };
  const memberName = (id) => p.membres.find((m) => m.id === id)?.nom || p.membres.find((m) => m.id === id)?.email || '—';
  const missions = list.data?.missions ?? [];
  return (
    <>
      <label className="pilot-inline">
        {fieldLabel(t('firm.client'))}
        <select id="firm-missions-client" value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">{t('firm.allClients')}</option>
          {clients.map((c) => (
            <option key={c.mandateId} value={c.mandateId}>
              {nameOf(c.entreprise)}
            </option>
          ))}
        </select>
      </label>
      <p className="inv-muted inv-note">{t('firm.missions.intro')}</p>
      <FirmBooks base={base} isManager={p.moi.role === 'manager'} run={run} />
      {lead && client && <NewMission base={base} mandateId={client} members={p.membres} act={act} />}
      {lead && !client && <p className="inv-muted">{t('firm.missions.pickClient')}</p>}
      {list.status === 'loading' && !list.data ? (
        <LoadingState />
      ) : missions.length === 0 ? (
        <p className="business-empty">{t('firm.missions.none')}</p>
      ) : (
        <ul className="business-documents" id="firm-missions">
          {missions.map((m) => (
            <Mission key={m.id} m={m} base={base} me={list.data.moi} lead={lead} readOnly={readOnly} memberName={memberName} act={act} lang={i18n.language} />
          ))}
        </ul>
      )}
    </>
  );
}

function NewMission({ base, mandateId, members, act }) {
  const { t } = useTranslation();
  const blank = { kind: 'tenue', title: '', leadMemberId: '', feeMode: 'forfait', feeAmount: '', hourlyRate: '', startsAt: '', endsAt: '', task: '', taskDue: '', taskHours: '' };
  const [form, setForm] = useState(blank);
  const [key, setKey] = useState(newIdempotencyKey);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <form
      id="firm-mission-new"
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = {
          mandateId,
          kind: form.kind,
          title: form.title.trim(),
          feeMode: form.feeMode,
          ...(form.leadMemberId ? { leadMemberId: form.leadMemberId } : {}),
          ...(form.startsAt ? { startsAt: form.startsAt } : {}),
          ...(form.endsAt ? { endsAt: form.endsAt } : {}),
          ...(form.feeMode === 'forfait' && form.feeAmount ? { feeAmount: toMinorUnits(form.feeAmount, 'DZD', { allowZero: true }) } : {}),
          ...(form.feeMode === 'temps' && form.hourlyRate ? { hourlyRate: toMinorUnits(form.hourlyRate, 'DZD', { allowZero: true }) } : {}),
          ...(form.task.trim() ? { tasks: [{ title: form.task.trim(), ...(form.taskDue ? { dueAt: form.taskDue } : {}), ...(form.taskHours ? { plannedHours: Number(form.taskHours) } : {}) }] } : {}),
        };
        if (await act(() => api.post(`${base}/missions`, body, { idempotencyKey: key }), 'firm.missions.created')) {
          setForm(blank);
          setKey(newIdempotencyKey());
        }
      }}
    >
      <h4>{t('firm.missions.new')}</h4>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('firm.missions.kind'))}
          <select id="firm-mission-kind" value={form.kind} onChange={set('kind')}>
            {MISSION_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`firm.missions.kinds.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('firm.missions.titleField'))}
          <input id="firm-mission-title" value={form.title} onChange={set('title')} maxLength={160} required />
        </label>
        <label>
          {fieldLabel(t('firm.missions.lead'))}
          <select id="firm-mission-lead" value={form.leadMemberId} onChange={set('leadMemberId')}>
            <option value="">—</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nom || m.email}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('firm.missions.from'))}
          <DateInput value={form.startsAt} onChange={set('startsAt')} />
        </label>
        <label>
          {fieldLabel(t('firm.missions.to'))}
          <DateInput value={form.endsAt} onChange={set('endsAt')} />
        </label>
        <label>
          {fieldLabel(t('firm.missions.feeMode'))}
          <select id="firm-mission-fee-mode" value={form.feeMode} onChange={set('feeMode')}>
            <option value="forfait">{t('firm.missions.feeModes.forfait')}</option>
            <option value="temps">{t('firm.missions.feeModes.temps')}</option>
          </select>
        </label>
        {form.feeMode === 'forfait' ? (
          <AmountField id="firm-mission-fee" label={t('firm.missions.feeAmount')} required currency="DZD" value={form.feeAmount} onChange={(v) => setForm((f) => ({ ...f, feeAmount: v }))} />
        ) : (
          <AmountField id="firm-mission-rate" label={t('firm.missions.hourlyRate')} currency="DZD" value={form.hourlyRate} onChange={(v) => setForm((f) => ({ ...f, hourlyRate: v }))} />
        )}
      </div>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('firm.missions.firstTask'))}
          <input id="firm-mission-task" value={form.task} onChange={set('task')} maxLength={200} />
        </label>
        <label>
          {fieldLabel(t('firm.missions.taskDue'))}
          <DateInput value={form.taskDue} onChange={set('taskDue')} />
        </label>
        <label>
          {fieldLabel(t('firm.missions.plannedHours'))}
          <input type="number" min="0" step="0.5" value={form.taskHours} onChange={set('taskHours')} />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        <Plus size={16} aria-hidden="true" />
        {t('firm.missions.create')}
      </Button>
    </form>
  );
}

function Mission({ m, base, me, lead, readOnly, memberName, act, lang }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState({ day: today(), hours: '', activity: '' });
  const [task, setTask] = useState('');
  const isLead = lead || m.leadMemberId === me.id;
  const closed = m.status === 'closed';
  const url = `${base}/missions/${m.id}`;
  const money = (v) => (v === null || v === undefined ? t('firm.missions.notComputed') : formatAmount(lang, v, 'DZD'));
  return (
    <li className="business-document" data-mission={m.id} data-status={m.status}>
      <div className="business-document-head">
        <strong>{m.title}</strong>
        <span>{m.client}</span>
        <span className="inv-badge">{t(`firm.missions.kinds.${m.kind}`)}</span>
        <span className="business-document-state">{t(`firm.missions.statuses.${m.status}`)}</span>
      </div>
      <p className="inv-muted inv-note" data-mission-figures>
        {t('firm.missions.figures', { lead: m.leadMemberId ? memberName(m.leadMemberId) : '—', done: m.heures.validees, waiting: m.heures.enAttente, planned: m.heures.prevues ?? '—', fees: money(m.honoraires), late: m.tachesEnRetard })}
      </p>
      {m.honoraires !== null && (
        <p className="inv-muted" data-mission-invoiced>
          {t('firm.books.invoiced', { done: money(m.facture ?? 0), left: money(m.aFacturer) })}
        </p>
      )}
      <div className="inv-actions">
        {isLead && !readOnly && m.aFacturer > 0 && (
          <Button type="button" variant="secondary" data-mission-invoice onClick={() => act(() => api.post(`${url}/facturer`, {}, { idempotencyKey: newIdempotencyKey() }), 'firm.books.drafted')}>
            {t('firm.books.invoice', { amount: money(m.aFacturer) })}
          </Button>
        )}
        <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('firm.missions.details', { tasks: m.tasks.length, entries: m.timeEntries.length })}
        </Button>
        {isLead && !closed && !readOnly && (
          <select aria-label={t('firm.missions.status')} value={m.status} onChange={(e) => {
            const status = e.target.value;
            if (status === 'closed') {
              const note = window.prompt(t('firm.missions.closingNote'), '');
              if (note && note.trim().length >= 3) act(() => api.put(url, { status, closingNote: note.trim(), version: m.version }), 'firm.missions.saved');
            } else act(() => api.put(url, { status, version: m.version }), 'firm.missions.saved');
          }}>
            {MISSION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`firm.missions.statuses.${s}`)}
              </option>
            ))}
          </select>
        )}
      </div>
      {closed && m.closingNote && <p className="inv-muted inv-note">{t('firm.missions.closedNote', { date: formatDate(lang, m.closedAt), note: m.closingNote })}</p>}
      {open && (
        <div className="trade-details">
          <h4 className="pilot-subtitle">{t('firm.missions.tasks')}</h4>
          <ul className="trade-pieces">
            {m.tasks.map((tk) => (
              <li key={tk.id} className={!tk.done && tk.dueAt && tk.dueAt < today() ? 'dia-status-rejected' : ''}>
                <label className="business-check">
                  <input
                    type="checkbox"
                    checked={tk.done}
                    disabled={closed || readOnly}
                    onChange={() => act(() => api.put(url, { tasks: m.tasks.map((x) => (x.id === tk.id ? { ...x, done: !x.done } : x)), version: m.version }), 'firm.missions.saved')}
                  />
                  {tk.title}
                </label>
                <span className="business-document-state">
                  {tk.dueAt ? formatDate(lang, tk.dueAt) : '—'}
                  {tk.plannedHours ? ` · ${t('firm.missions.hours', { n: tk.plannedHours })}` : ''}
                </span>
              </li>
            ))}
          </ul>
          {isLead && !closed && !readOnly && (
            <form
              className="business-form business-payment"
              onSubmit={(e) => {
                e.preventDefault();
                if (task.trim()) act(() => api.put(url, { tasks: [...m.tasks, { title: task.trim() }], version: m.version }), 'firm.missions.saved').then((ok) => ok && setTask(''));
              }}
            >
              <label>
                {fieldLabel(t('firm.missions.addTask'))}
                <input value={task} onChange={(e) => setTask(e.target.value)} maxLength={200} />
              </label>
              <Button type="submit" variant="ghost">
                <Plus size={16} aria-hidden="true" />
              </Button>
            </form>
          )}
          <h4 className="pilot-subtitle">{t('firm.missions.time')}</h4>
          <ul className="trade-pieces" data-mission-time>
            {m.timeEntries.map((e) => (
              <li key={e.id} className={`dia-status-${e.status === 'validated' ? 'validated' : e.status === 'submitted' ? 'submitted' : 'rejected'}`}>
                <span>
                  {formatDate(lang, e.day)} · {memberName(e.memberId)} · {t('firm.missions.hours', { n: e.hours })} · {e.activity}
                </span>
                <span className="dia-actions">
                  <span className="business-document-state">{t(`firm.missions.timeStatuses.${e.status}`)}</span>
                  {e.status === 'submitted' && (m.leadMemberId === me.id || me.role === 'manager') && e.memberId !== me.id && (
                    <>
                      <Button type="button" variant="ghost" onClick={() => act(() => api.post(`${url}/temps/${e.id}/valider`, {}), 'firm.missions.saved')} aria-label={t('firm.missions.validate')}>
                        <Check size={16} aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" onClick={() => act(() => api.post(`${url}/temps/${e.id}/rejeter`, {}), 'firm.missions.saved')} aria-label={t('firm.missions.reject')}>
                        <X size={16} aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {!closed && !readOnly && (
            <form
              className="business-form business-payment"
              onSubmit={async (e) => {
                e.preventDefault();
                const hours = Number(time.hours);
                if (!hours || !time.activity.trim()) return;
                if (await act(() => api.post(`${url}/temps`, { day: time.day, hours, activity: time.activity.trim() }, { idempotencyKey: newIdempotencyKey() }), 'firm.missions.timeRecorded')) setTime({ day: today(), hours: '', activity: '' });
              }}
            >
              <label>
                {fieldLabel(t('firm.missions.day'))}
                <DateInput value={time.day} onChange={(e) => setTime((x) => ({ ...x, day: e.target.value }))} required />
              </label>
              <label>
                {fieldLabel(t('firm.missions.hoursField'))}
                <input type="number" min="0.25" max="24" step="0.25" value={time.hours} onChange={(e) => setTime((x) => ({ ...x, hours: e.target.value }))} required />
              </label>
              <label>
                {fieldLabel(t('firm.missions.activity'))}
                <input value={time.activity} onChange={(e) => setTime((x) => ({ ...x, activity: e.target.value }))} maxLength={200} required />
              </label>
              <Button type="submit" variant="secondary">
                <Clock size={16} aria-hidden="true" />
                {t('firm.missions.recordTime')}
              </Button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

export function FirmClosing({ base, clients, client, setClient, run }) {
  const { t } = useTranslation();
  const withFinance = clients.filter((c) => c.portee.finance);
  const chosen = withFinance.find((c) => c.mandateId === client) ?? withFinance[0] ?? null;
  if (!chosen) return <p className="business-empty">{t('firm.closingNoClient')}</p>;
  return (
    <>
      <label className="pilot-inline">
        {fieldLabel(t('firm.client'))}
        <select id="firm-closing-client" value={chosen.mandateId} onChange={(e) => setClient(e.target.value)}>
          {withFinance.map((c) => (
            <option key={c.mandateId} value={c.mandateId}>
              {nameOf(c.entreprise)}
            </option>
          ))}
        </select>
      </label>
      {!chosen.portee.filing && <Notice variant="info">{t('firm.noFilingScope')}</Notice>}
      <ClosingFile key={chosen.mandateId} base={`${base}/clients/${chosen.mandateId}/cloture`} currency={chosen.entreprise.currency} run={run} />
    </>
  );
}

/** complement 3: the organisation whose books are the firm's own — where its fees are invoiced. */
function FirmBooks({ base, isManager, run }) {
  const { t } = useTranslation();
  const books = useApi(`${base}/livres`);
  const v = books.data;
  if (!v) return null;
  const current = v.choix.find((c) => c.id === v.livres);
  return (
    <div className="trade-details" id="firm-books">
      <p className="inv-muted">{current ? t('firm.books.current', { name: current.nom }) : v.livres ? t('firm.books.elsewhere') : t('firm.books.none')}</p>
      {isManager && (
        <label className="pilot-inline">
          {fieldLabel(t('firm.books.choose'))}
          <select
            id="firm-books-select"
            value={v.livres ?? ''}
            onChange={async (e) => {
              if (await run(() => api.put(`${base}/livres`, { businessId: e.target.value || null }), 'firm.saved')) books.reload();
            }}
          >
            <option value="">—</option>
            {v.choix.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/**
 * complement 3, espace cabinet partie 06: the tokens a software of the firm uses (each member makes their own, acting
 * with their own rights) and the webhooks the manager registers, with the log of their deliveries.
 */
export function FirmApi({ base, isManager, run }) {
  const { t, i18n } = useTranslation();
  const tokens = useApi(`${base}/api/jetons`);
  const hooks = useApi(isManager ? `${base}/api/webhooks` : null);
  const [form, setForm] = useState({ name: '', scopes: ['entities'], days: 90 });
  const [hookForm, setHookForm] = useState({ url: '', events: ['entry.validated'] });
  const [secret, setSecret] = useState(null);
  const v = tokens.data;
  if (!v) return null;
  const toggle = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const createToken = async (event) => {
    event.preventDefault();
    const done = await run(() => api.post(`${base}/api/jetons`, { name: form.name.trim(), scopes: form.scopes, days: form.days ? Number(form.days) : null }, { idempotencyKey: newIdempotencyKey() }), 'firm.api.tokenCreated');
    if (done?.secret) {
      setSecret({ kind: 'token', value: done.secret });
      setForm({ name: '', scopes: ['entities'], days: 90 });
      tokens.reload();
    }
  };
  const createHook = async (event) => {
    event.preventDefault();
    const done = await run(() => api.post(`${base}/api/webhooks`, { url: hookForm.url.trim(), events: hookForm.events }, { idempotencyKey: newIdempotencyKey() }), 'firm.api.webhookCreated');
    if (done?.secret) {
      setSecret({ kind: 'webhook', value: done.secret });
      setHookForm({ url: '', events: ['entry.validated'] });
      hooks.reload();
    }
  };
  const date = (value) => (value ? formatDate(i18n.language, value) : '—');
  return (
    <section className="trade-details" id="firm-api" aria-labelledby="firm-api-title">
      <h4 id="firm-api-title">{t('firm.api.title')}</h4>
      <p className="inv-muted">{t('firm.api.intro')}</p>
      {secret && (
        <Notice variant="action-needed">
          <p>{t(secret.kind === 'token' ? 'firm.api.secretOnceToken' : 'firm.api.secretOnceWebhook')}</p>
          <code id="firm-api-secret" className="firm-api-secret">
            {secret.value}
          </code>
        </Notice>
      )}
      <form className="business-form" onSubmit={createToken} id="firm-api-token-form">
        <h5>{t('firm.api.newToken')}</h5>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('firm.api.tokenName'))}
            <input id="firm-api-token-name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            {fieldLabel(t('firm.api.tokenDays'))}
            <input id="firm-api-token-days" type="number" min={1} max={730} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
          </label>
        </div>
        <fieldset className="business-fieldset">
          <legend>{t('firm.api.scopes')}</legend>
          <div className="firm-mandate-scopes">
          {v.portees.map((scope) => (
            <label key={scope} className="pilot-check">
              <input type="checkbox" data-scope={scope} checked={form.scopes.includes(scope)} onChange={() => setForm({ ...form, scopes: toggle(form.scopes, scope) })} />
              {fieldLabel(t(`firm.api.scope.${scope}`))}
            </label>
          ))}
          </div>
        </fieldset>
        <Button type="submit" variant="primary" id="firm-api-token-create" disabled={!form.name.trim() || form.scopes.length === 0}>
          <Plus size={14} aria-hidden="true" /> {t('firm.api.createToken')}
        </Button>
      </form>
      {v.jetons.length === 0 ? (
        <p className="inv-muted">{t('firm.api.noToken')}</p>
      ) : (
        <ul className="business-documents" id="firm-api-tokens">
          {v.jetons.map((tok) => (
            <li key={tok.id} className="business-document" data-token={tok.id} data-revoked={tok.revoqueLe ? 'true' : 'false'}>
              <div className="business-document-head">
                <strong>{tok.nom}</strong>
                <code>{tok.prefixe}…</code>
                {tok.auteur?.nom && <span className="inv-muted">{tok.auteur.nom}</span>}
                <span className="inv-badge">{tok.revoqueLe ? t('firm.api.revoked', { date: date(tok.revoqueLe) }) : tok.expireLe ? t('firm.api.expires', { date: date(tok.expireLe) }) : t('firm.api.noExpiry')}</span>
              </div>
              <p className="inv-muted">
                {tok.portees.map((s) => t(`firm.api.scope.${s}`)).join(' · ')} — {t('firm.api.lastUsed', { date: date(tok.utiliseLe) })}
              </p>
              {!tok.revoqueLe && (
                <Button type="button" variant="ghost" data-token-revoke={tok.id} onClick={async () => window.confirm(t('firm.api.revokeConfirm')) && (await run(() => api.delete(`${base}/api/jetons/${tok.id}`), 'firm.api.tokenRevoked')) && tokens.reload()}>
                  <X size={14} aria-hidden="true" /> {t('firm.api.revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="inv-muted">{t('firm.api.usage')}</p>

      {isManager && hooks.data && (
        <>
          <h5 id="firm-api-webhooks-title">{t('firm.api.webhooks')}</h5>
          <p className="inv-muted">{t('firm.api.webhooksIntro')}</p>
          <form className="business-form" onSubmit={createHook} id="firm-api-webhook-form">
            <label>
              {fieldLabel(t('firm.api.webhookUrl'))}
              <input id="firm-api-webhook-url" type="url" maxLength={500} placeholder="https://" value={hookForm.url} onChange={(e) => setHookForm({ ...hookForm, url: e.target.value })} />
            </label>
            <fieldset className="business-fieldset">
              <legend>{t('firm.api.events')}</legend>
              <div className="firm-mandate-scopes">
              {hooks.data.evenements.map((ev) => (
                <label key={ev} className="pilot-check">
                  <input type="checkbox" data-event={ev} checked={hookForm.events.includes(ev)} onChange={() => setHookForm({ ...hookForm, events: toggle(hookForm.events, ev) })} />
                  {t(`firm.api.event.${ev.replace('.', '_')}`)}
                </label>
              ))}
              </div>
            </fieldset>
            <Button type="submit" variant="primary" id="firm-api-webhook-create" disabled={!hookForm.url.trim() || hookForm.events.length === 0}>
              <Plus size={14} aria-hidden="true" /> {t('firm.api.createWebhook')}
            </Button>
          </form>
          <ul className="business-documents" id="firm-api-webhooks">
            {hooks.data.webhooks.map((h) => (
              <li key={h.id} className="business-document" data-webhook={h.id} data-active={h.actif ? 'true' : 'false'}>
                <div className="business-document-head">
                  <strong>{h.url}</strong>
                  <span className="inv-badge">{h.actif ? t('firm.api.active') : t('firm.api.paused')}</span>
                </div>
                <p className="inv-muted">{h.evenements.map((ev) => t(`firm.api.event.${ev.replace('.', '_')}`)).join(' · ')}</p>
                <div className="business-form-actions">
                  <Button type="button" variant="ghost" onClick={async () => (await run(() => api.put(`${base}/api/webhooks/${h.id}`, { active: !h.actif }), 'firm.saved')) && hooks.reload()}>
                    {h.actif ? t('firm.api.pause') : t('firm.api.resume')}
                  </Button>
                  <Button type="button" variant="ghost" onClick={async () => window.confirm(t('firm.api.deleteConfirm')) && (await run(() => api.delete(`${base}/api/webhooks/${h.id}`), 'firm.saved')) && hooks.reload()}>
                    <X size={14} aria-hidden="true" /> {t('firm.api.delete')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {hooks.data.envois.length > 0 && (
            <table className="doc-table" id="firm-api-deliveries">
              <caption>{t('firm.api.deliveries')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('firm.api.when')}</th>
                  <th scope="col">{t('firm.api.events')}</th>
                  <th scope="col">{t('firm.api.status')}</th>
                  <th scope="col">{t('firm.api.error')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('firm.api.retry')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {hooks.data.envois.map((d) => (
                  <tr key={d.id} data-delivery={d.id} data-status={d.statut}>
                    <td>{date(d.creeLe)}</td>
                    <td>{t(`firm.api.event.${d.evenement.replace('.', '_')}`)}</td>
                    <td>{t(`firm.api.deliveryStatus.${d.statut}`)}</td>
                    <td>{d.erreur ?? '—'}</td>
                    <td>
                      {d.statut !== 'ok' && (
                        <Button type="button" variant="ghost" onClick={async () => (await run(() => api.post(`${base}/api/envois/${d.id}/renvoyer`, {}), 'firm.api.retried')) && hooks.reload()}>
                          {t('firm.api.retry')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
