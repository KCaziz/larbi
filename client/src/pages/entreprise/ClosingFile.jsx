import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, FileCheck2, Lock, Paperclip, Send, Undo2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// complement 3, « Circuit de validation des dossiers comptables » (2026-12-19):
// one closing file per year. The same screen serves the organisation
// (`/fin/entreprise/cloture`) and the firm (its own route for the client): the
// server decides who may do what and returns it in `actor`.

const STEPS = ['saisie', 'revue', 'visa1', 'visa2', 'autorise', 'depose', 'archive'];

export function ClosingFile({ base, currency, run }) {
  const { t, i18n } = useTranslation();
  const [year, setYear] = useState(new Date().getUTCFullYear() - 1);
  const file = useApi(`${base}/${year}`);
  const c = file.data?.cloture;
  const [filing, setFiling] = useState({ reference: '', proof: '', filedAt: '' });
  const [payment, setPayment] = useState({ amount: '', paidAt: '', reference: '' });
  const [due, setDue] = useState('');
  const money = (v) => (v === null || v === undefined ? t('business.closing.notComputed') : formatAmount(i18n.language, v, currency));
  const step = async (name, body = {}, okKey = 'business.closing.saved') => {
    const done = await run(() => api.post(`${base}/${year}/${name}`, { ...body, version: c?.version ?? 0 }), okKey);
    if (done) file.reload();
    return done;
  };
  const ask = (key) => {
    const v = window.prompt(t(key), '');
    return v && v.trim().length >= 3 ? v.trim() : null;
  };
  const a = c?.actor ?? {};
  const org = a.cote === 'org';

  return (
    <section id="closing-file" aria-labelledby="closing-file-title">
      <h3 id="closing-file-title" className="pilot-subtitle">
        <FileCheck2 size={18} aria-hidden="true" /> {t('business.closing.title')}
      </h3>
      <p className="inv-muted inv-note">{t('business.closing.intro')}</p>
      <label className="pilot-inline">
        {fieldLabel(t('business.closing.year'))}
        <input id="closing-year" type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} />
      </label>
      {!c ? (
        <LoadingState />
      ) : (
        <>
          <ol className="closing-steps" id="closing-steps">
            {STEPS.map((s) => (
              <li key={s} data-step={s} className={s === c.statut ? 'is-on' : STEPS.indexOf(s) < STEPS.indexOf(c.statut) ? 'is-done' : ''}>
                {t(`business.closing.statuses.${s}`)}
              </li>
            ))}
          </ol>
          <p id="closing-status" data-status={c.statut}>
            {t('business.closing.current', { status: t(`business.closing.statuses.${c.statut}`), mode: t(`business.closing.modes.${c.mode}`) })}
          </p>
          <p className="inv-muted inv-note">
            {c.declaration ? t('business.closing.declaration', { form: c.declaration, regime: t(`tax.regimes.${c.regime}`) }) : t('business.closing.noRegime')}
          </p>
          {c.liasse && (
            <div id="closing-liasse" className="business-form">
              <h4 className="pilot-subtitle">{t('business.closing.liasse.title', { form: c.declaration })}</h4>
              {c.regimeConfirme && c.regimeConfirme !== c.regimeDeclare && <Notice variant="action-needed">{t('business.closing.liasse.differs', { declared: t(`tax.regimes.${c.regimeDeclare}`), confirmed: t(`tax.regimes.${c.regimeConfirme}`) })}</Notice>}
              <ul className="business-documents">
                {c.liasse.pieces.map((k) => (
                  <li key={k}>{t(`business.closing.liasse.pieces.${k}`)}</li>
                ))}
                {c.liasse.conditionnelles.map((k) => (
                  <li key={k} className="inv-muted">
                    {t(`business.closing.liasse.pieces.${k}`)} — {t('business.closing.liasse.ifLiable')}
                  </li>
                ))}
              </ul>
              {c.liasse.sansG4 && <p className="inv-muted inv-note">{t('business.closing.liasse.noG4')}</p>}
            </div>
          )}
          {c.mode === 'autonome' && <Notice variant="info">{t('business.closing.autonomous')}</Notice>}
          {c.empreinteModifiee && <Notice variant="action-needed">{t('business.closing.fingerprintChanged')}</Notice>}
          {c.statut === 'rejete' && c.rejet && <Notice variant="action-needed">{t('business.closing.rejected', { reason: c.rejet })}</Notice>}

          <h4 className="pilot-subtitle">{t('business.closing.precontrol')}</h4>
          {c.controle.blocking.length === 0 ? (
            <p id="closing-precontrol-ok" className="inv-muted inv-note">{t('business.closing.noBlocking', { n: c.controle.entries })}</p>
          ) : (
            <ul id="closing-blocking" className="business-document-warning">
              {c.controle.blocking.map((b) => (
                <li key={b.kind} data-kind={b.kind}>
                  {t(`business.closing.findings.${b.kind}`, { n: b.n ?? '', gap: b.ecart !== undefined ? money(b.ecart) : '' })}
                </li>
              ))}
            </ul>
          )}
          {c.controle.warnings.length > 0 && (
            <ul id="closing-warnings" className="trade-pieces">
              {c.controle.warnings.map((w) => (
                <li key={w.kind} data-kind={w.kind}>
                  <span>{t(`business.closing.findings.${w.kind}`, { n: w.n ?? '', gap: w.ecart !== undefined ? money(w.ecart) : '', accounts: (w.accounts ?? []).join(', ') })}</span>
                </li>
              ))}
            </ul>
          )}

          <h4 className="pilot-subtitle">{t('business.closing.cycles', { done: c.cyclesFaits, total: c.cycles.length })}</h4>
          <ul className="business-documents" id="closing-cycles">
            {c.cycles.map((cy) => (
              <Cycle key={cy.key} cycle={cy} editable={['saisie', 'revue'].includes(c.statut) && !a.lectureSeule && (a.peutEcrire !== false)} onSave={(body) => step('cycle', { key: cy.key, ...body })} />
            ))}
          </ul>

          <h4 className="pilot-subtitle">{t('business.closing.visas')}</h4>
          <ul className="trade-pieces" id="closing-visas">
            <li data-visa="1">
              <span>{t('business.closing.visa1')}</span>
              <span className="business-document-state">{c.visa1 ? t('business.closing.signedOn', { date: formatDate(i18n.language, c.visa1.le) }) : c.mode === 'autonome' ? t('business.closing.notApplicable') : t('business.closing.waiting')}</span>
            </li>
            <li data-visa="2">
              <span>{t('business.closing.visa2')}</span>
              <span className="business-document-state">{c.visa2 ? t('business.closing.signedOn', { date: formatDate(i18n.language, c.visa2.le) }) : c.mode === 'autonome' ? t('business.closing.notApplicable') : t('business.closing.waiting')}</span>
            </li>
            <li data-visa="holder">
              <span>{t('business.closing.approval')}</span>
              <span className="business-document-state">{c.approbation ? t('business.closing.signedOn', { date: formatDate(i18n.language, c.approbation.le) }) : t('business.closing.waiting')}</span>
            </li>
          </ul>

          {!a.lectureSeule && (
            <div className="inv-actions" id="closing-actions">
              {c.statut === 'saisie' && (org ? a.peutEcrire : true) && (
                <Button id="closing-submit" type="button" variant="secondary" disabled={c.controle.blocking.length > 0} onClick={() => step('soumettre', {}, 'business.closing.submitted')}>
                  <Send size={16} aria-hidden="true" />
                  {t('business.closing.submit')}
                </Button>
              )}
              {a.peutVisa1 && (
                <Button id="closing-visa1" type="button" variant="secondary" onClick={() => step('visa1', { comment: window.prompt(t('business.closing.visaComment'), '') || undefined }, 'business.closing.visaDone')}>
                  <Check size={16} aria-hidden="true" />
                  {t('business.closing.signVisa1')}
                </Button>
              )}
              {a.peutVisa2 && (
                <Button id="closing-visa2" type="button" variant="secondary" onClick={() => step('visa2', { comment: window.prompt(t('business.closing.visaComment'), '') || undefined }, 'business.closing.visaDone')}>
                  <Check size={16} aria-hidden="true" />
                  {t('business.closing.signVisa2')}
                </Button>
              )}
              {a.cote === 'firm' && c.statut === 'visa1' && !a.peutVisa2 && <span className="inv-muted">{t(a.expertVerifie ? 'business.closing.otherExpert' : 'business.closing.expertOnly')}</span>}
              {org && a.peutApprouver && ((c.mode === 'cabinet' && c.statut === 'visa2') || (c.mode === 'autonome' && c.statut === 'revue')) && (
                <Button id="closing-approve" type="button" variant="secondary" onClick={() => step('approuver', {}, 'business.closing.approved')}>
                  <Check size={16} aria-hidden="true" />
                  {t('business.closing.approve')}
                </Button>
              )}
              {['visa1', 'visa2', 'autorise'].includes(c.statut) && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    const reason = ask('business.closing.returnReason');
                    if (reason) step('retour', { reason }, 'business.closing.returned');
                  }}
                >
                  <Undo2 size={16} aria-hidden="true" />
                  {t('business.closing.sendBack')}
                </Button>
              )}
              {org && c.statut === 'depose' && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    const reason = ask('business.closing.rejectReason');
                    if (reason) step('rejeter', { reason }, 'business.closing.saved');
                  }}
                >
                  {t('business.closing.recordRejection')}
                </Button>
              )}
              {org && c.statut === 'rejete' && (
                <Button type="button" variant="secondary" onClick={() => step('reprendre', {}, 'business.closing.saved')}>
                  {t('business.closing.takeBack')}
                </Button>
              )}
              {org && a.peutApprouver && c.statut === 'depose' && (
                <Button id="closing-archive" type="button" variant="ghost" onClick={() => window.confirm(t('business.closing.archiveConfirm')) && step('archiver', {}, 'business.closing.archived')}>
                  <Lock size={16} aria-hidden="true" />
                  {t('business.closing.archive')}
                </Button>
              )}
            </div>
          )}

          {org && ['saisie', 'revue'].includes(c.statut) && a.peutEcrire && (
            <form
              className="business-form business-payment"
              onSubmit={async (e) => {
                e.preventDefault();
                const amount = due ? toMinorUnits(due, currency, { allowZero: true }) : null;
                if (await step('preparer', { dueAmount: amount }, 'business.closing.saved')) setDue('');
              }}
            >
              <AmountField id="closing-due" label={t('business.closing.dueAmount')} currency={currency} value={due} onChange={setDue} />
              <Button type="submit" variant="ghost">
                {t('business.closing.saveDue')}
              </Button>
            </form>
          )}

          {c.statut === 'autorise' && (org ? a.peutEcrire : a.peutDeposer) && (
            <form
              id="closing-filing"
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await step('deposer', { reference: filing.reference.trim(), proof: filing.proof.trim(), ...(filing.filedAt ? { filedAt: filing.filedAt } : {}) }, 'business.closing.filed')) setFiling({ reference: '', proof: '', filedAt: '' });
              }}
            >
              <p className="inv-muted inv-note">{t('business.closing.filingNote')}</p>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('business.closing.filingRef'))}
                  <input id="closing-filing-ref" value={filing.reference} onChange={(e) => setFiling((p) => ({ ...p, reference: e.target.value }))} maxLength={80} required />
                </label>
                <label>
                  {fieldLabel(t('business.closing.filingProof'))}
                  <input id="closing-filing-proof" value={filing.proof} onChange={(e) => setFiling((p) => ({ ...p, proof: e.target.value }))} maxLength={300} required={!(c.preuves ?? []).some((x) => x.type === 'depot')} />
                </label>
                <label>
                  {fieldLabel(t('business.closing.filedAt'))}
                  <DateInput value={filing.filedAt} onChange={(e) => setFiling((p) => ({ ...p, filedAt: e.target.value }))} />
                </label>
              </div>
              <Button type="submit" variant="secondary">
                <Send size={16} aria-hidden="true" />
                {t('business.closing.recordFiling')}
              </Button>
            </form>
          )}

          {c.depot && (
            <p className="inv-muted inv-note" id="closing-filed">
              {t('business.closing.filedInfo', { date: formatDate(i18n.language, c.depot.le), ref: c.depot.reference })}
            </p>
          )}
          {['autorise', 'depose', 'archive'].includes(c.statut) && <Proofs base={base} year={year} c={c} canWrite={Boolean(org ? a.peutEcrire : a.peutDeposer) && c.statut !== 'archive'} run={run} reload={file.reload} />}
          <h4 className="pilot-subtitle">{t('business.closing.payment')}</h4>
          <p id="closing-payment" data-paid={c.solde === null ? 'unknown' : String(c.solde)}>
            {t('business.closing.paymentState', { due: money(c.paiement.du), paid: money(c.paiement.paye), left: money(c.paiement.reste) })}
          </p>
          <p className="inv-muted inv-note">{t('business.closing.filedNotPaid')}</p>
          {org && a.peutEcrire && ['depose', 'archive'].includes(c.statut) && (
            <form
              className="business-form business-payment"
              onSubmit={async (e) => {
                e.preventDefault();
                const amount = toMinorUnits(payment.amount, currency);
                if (!amount) return;
                if (await step('payer', { amount, ...(payment.paidAt ? { paidAt: payment.paidAt } : {}), ...(payment.reference.trim() ? { reference: payment.reference.trim() } : {}) }, 'business.closing.paid')) setPayment({ amount: '', paidAt: '', reference: '' });
              }}
            >
              <AmountField id="closing-pay-amount" label={t('business.closing.payAmount')} currency={currency} value={payment.amount} onChange={(v) => setPayment((p) => ({ ...p, amount: v }))} />
              <label>
                {fieldLabel(t('business.closing.paidAt'))}
                <DateInput value={payment.paidAt} onChange={(e) => setPayment((p) => ({ ...p, paidAt: e.target.value }))} />
              </label>
              <label>
                {fieldLabel(t('business.closing.payRef'))}
                <input value={payment.reference} onChange={(e) => setPayment((p) => ({ ...p, reference: e.target.value }))} maxLength={80} />
              </label>
              <Button type="submit" variant="secondary">
                {t('business.closing.recordPayment')}
              </Button>
            </form>
          )}

          {c.historique.length > 0 && (
            <details>
              <summary>{t('business.closing.history', { n: c.historique.length })}</summary>
              <ul className="trade-pieces" id="closing-history">
                {c.historique.map((h, i) => (
                  <li key={i}>
                    <span>
                      {formatDate(i18n.language, h.le)} · {t(`business.closing.actions.${h.action}`, { defaultValue: h.action })} · {t(`business.closing.sides.${h.cote}`)}
                      {h.commentaire ? ` — ${h.commentaire}` : ''}
                    </span>
                    <span className="business-document-state">{t(`business.closing.statuses.${h.vers}`)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function Cycle({ cycle, editable, onSave }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ responsable: cycle.responsable ?? '', conclusion: cycle.conclusion ?? '', state: cycle.state });
  return (
    <li className="business-document" data-cycle={cycle.key} data-state={cycle.state}>
      <div className="business-document-head">
        <strong>{t(`business.closing.cycleNames.${cycle.key}`)}</strong>
        <span className="inv-muted">{t(`business.closing.cycleHints.${cycle.key}`)}</span>
        <span className="business-document-state">{t(`business.closing.cycleStates.${cycle.state}`)}</span>
      </div>
      {editable ? (
        <form
          className="business-form-row"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ state: form.state, responsable: form.responsable.trim() || null, conclusion: form.conclusion.trim() || null });
          }}
        >
          <label>
            {fieldLabel(t('business.closing.responsable'))}
            <input value={form.responsable} onChange={(e) => setForm((p) => ({ ...p, responsable: e.target.value }))} maxLength={120} />
          </label>
          <label>
            {fieldLabel(t('business.closing.conclusion'))}
            <input data-field="conclusion" value={form.conclusion} onChange={(e) => setForm((p) => ({ ...p, conclusion: e.target.value }))} maxLength={2000} />
          </label>
          <label>
            {fieldLabel(t('business.closing.cycleState'))}
            <select data-field="state" value={form.state} onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}>
              {['a_faire', 'fait', 'sans_objet'].map((s) => (
                <option key={s} value={s}>
                  {t(`business.closing.cycleStates.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="ghost">
            {t('business.closing.saveCycle')}
          </Button>
        </form>
      ) : (
        cycle.conclusion && <p className="inv-muted inv-note">{cycle.conclusion}</p>
      )}
    </li>
  );
}

// C12 — the acknowledgement of receipt of the return (DGI, CNAS) and the proof of payment are FILES attached to the year's
// closing, each with its fingerprint. A filing may rest on the file alone (no need to retype what it says).
function Proofs({ base, year, c, canWrite, run, reload }) {
  const { t, i18n } = useTranslation();
  const list = c.preuves ?? [];
  const send = (kind, chosen) => run(() => api.upload(`${base}/${year}/preuves`, chosen, { fields: { kind } }), 'business.closing.proofAdded').then((done) => done && reload());
  const kinds = ['depot', ...(['depose', 'archive'].includes(c.statut) ? ['paiement'] : [])];
  return (
    <div id="closing-proofs" className="business-form">
      <h4 className="pilot-subtitle">{t('business.closing.proofsTitle')}</h4>
      {list.length === 0 && <p className="inv-muted inv-note">{t('business.closing.proofsNone')}</p>}
      <ul className="business-documents">
        {list.map((x) => (
          <li key={x.id}>
            <strong>{t(`business.closing.proofKinds.${x.type}`)}</strong>
            <span className="inv-muted">
              {' '}
              — {x.libelle} · {formatDate(i18n.language, x.le)} · {x.empreinte.slice(0, 12)}…
            </span>
            <Button type="button" variant="ghost" onClick={() => api.openFile(`${base}/${year}/preuves/${x.id}`).catch(() => window.alert(t('business.closing.proofOpenFailed')))}>
              {t('business.closing.proofOpen')}
            </Button>
          </li>
        ))}
      </ul>
      {canWrite && (
        <p className="inv-actions">
          {kinds.map((kind) => (
            <label key={kind} className="btn btn-ghost inv-upload">
              <Paperclip size={14} aria-hidden="true" /> {t(`business.closing.proofAdd.${kind}`)}
              <input
                type="file"
                hidden
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  e.target.value = '';
                  if (chosen) send(kind, chosen);
                }}
              />
            </label>
          ))}
        </p>
      )}
    </div>
  );
}
