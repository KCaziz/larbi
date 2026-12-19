import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PenLine } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// 2026-12-19: simple electronic signatures of a document or a payslip (GET / POST /fin/entreprise/signatures). The
// signer proves it again (password, and the two-factor code when it is on); what is kept is the fingerprint of the
// content, the date, the address and the device. Anyone checks a signature at /signature/<identifier>.

const formatDateTime = (language, iso) => new Intl.DateTimeFormat(language === 'ar' ? 'ar-DZ' : language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

const REASONS = ['wrongPassword', 'mfaRequired', 'mfaInvalid', 'notSignable', 'alreadySigned', 'signatureImage'];

function DrawPad({ onChange }) {
  const canvas = useRef(null);
  const drawing = useRef(false);
  const drawn = useRef(false);
  useEffect(() => {
    const c = canvas.current;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.strokeStyle = '#111827';
  }, []);
  const at = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [((e.clientX - r.left) * canvas.current.width) / r.width, ((e.clientY - r.top) * canvas.current.height) / r.height];
  };
  const down = (e) => {
    drawing.current = true;
    canvas.current.setPointerCapture?.(e.pointerId);
    const g = canvas.current.getContext('2d');
    g.beginPath();
    g.moveTo(...at(e));
  };
  const move = (e) => {
    if (!drawing.current) return;
    const g = canvas.current.getContext('2d');
    g.lineTo(...at(e));
    g.stroke();
    drawn.current = true;
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (drawn.current) onChange(canvas.current.toDataURL('image/png'));
  };
  const clear = () => {
    const c = canvas.current;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    drawn.current = false;
    onChange('');
  };
  const { t } = useTranslation();
  return (
    <div className="signature-pad">
      <canvas ref={canvas} width={480} height={150} className="signature-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} aria-label={t('business.signature.drawHere')} />
      <Button type="button" variant="ghost" onClick={clear}>
        {t('business.signature.clear')}
      </Button>
    </div>
  );
}

function SignForm({ objet, id, onDone }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState('trace');
  const [trace, setTrace] = useState('');
  const [nom, setNom] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key] = useState(newIdempotencyKey);

  async function submit(ev) {
    ev.preventDefault();
    setError('');
    if (mode === 'trace' && !trace) return setError(t('business.signature.errors.signatureImage'));
    if (mode === 'nom' && nom.trim().length < 2) return setError(t('business.signature.errors.nameMissing'));
    setBusy(true);
    try {
      await api.post('/fin/entreprise/signatures', { objet, id, mode, ...(mode === 'trace' ? { trace } : { nom: nom.trim() }), password, ...(code ? { code } : {}) }, { idempotencyKey: key });
      onDone();
    } catch (err) {
      const reason = err?.details?.reason;
      setError(REASONS.includes(reason) ? t(`business.signature.errors.${reason}`) : t('business.signature.errors.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="business-form signature-form" onSubmit={submit} id={`signature-form-${id}`}>
      <fieldset className="firm-mandate-scopes">
        <legend>{t('business.signature.how')}</legend>
        {['trace', 'nom'].map((m) => (
          <label key={m} className="pilot-check">
            <input type="radio" name={`signature-mode-${id}`} value={m} checked={mode === m} onChange={() => setMode(m)} data-signature-mode={m} />
            {t(`business.signature.modes.${m}`)}
          </label>
        ))}
      </fieldset>
      {mode === 'trace' ? (
        <DrawPad onChange={setTrace} />
      ) : (
        <label>
          {fieldLabel(t('business.signature.typedName'))}
          <input id={`signature-name-${id}`} value={nom} maxLength={160} onChange={(e) => setNom(e.target.value)} />
        </label>
      )}
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.signature.password'))}
          <input id={`signature-password-${id}`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <label>
          {fieldLabel(t('business.signature.code'))}
          <input id={`signature-code-${id}`} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        </label>
      </div>
      <p className="inv-muted">{t('business.signature.consent')}</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={busy} id={`signature-submit-${id}`}>
        <PenLine size={16} aria-hidden="true" />
        {t('business.signature.sign')}
      </Button>
    </form>
  );
}

/** The signatures of an object, their validity, and the form to sign (when allowed). */
export function SignaturePanel({ objet, id, canSign }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const res = useApi(open ? `/fin/entreprise/signatures?objet=${objet}&id=${id}` : null);
  const d = res.data;
  return (
    <details className="trade-details signature-panel" id={`signatures-${id}`} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <PenLine size={16} aria-hidden="true" /> {t('business.signature.title')}
      </summary>
      {d && (
        <>
          {d.signatures.length === 0 ? (
            <p className="business-empty">{t('business.signature.none')}</p>
          ) : (
            <ul className="signature-list">
              {d.signatures.map((s) => (
                <li key={s.id} data-signature={s.id} data-valid={s.valide ? 'yes' : 'no'}>
                  {s.image && <img src={s.image} alt={t('business.signature.imageOf', { name: s.signataire })} className="signature-image" />}
                  <div>
                    <strong>{s.signataire}</strong> · {formatDateTime(i18n.language, s.signeLe)} · {t(`business.signature.confirmations.${s.confirmation}`)}
                    <div className={s.valide ? 'form-success' : 'form-error'}>{t(s.valide ? 'business.signature.valid' : 'business.signature.invalid')}</div>
                    <a href={`/signature/${s.id}`} target="_blank" rel="noreferrer" className="inv-muted">
                      {t('business.signature.verifyLink')}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {canSign && d.signable && !signing && (
            <Button type="button" variant="ghost" onClick={() => setSigning(true)} id={`signature-start-${id}`}>
              <PenLine size={16} aria-hidden="true" />
              {t('business.signature.signThis')}
            </Button>
          )}
          {canSign && !d.signable && <p className="inv-muted">{t(`business.signature.notSignable.${objet}`)}</p>}
          {signing && (
            <SignForm
              objet={objet}
              id={id}
              onDone={() => {
                setSigning(false);
                res.reload();
              }}
            />
          )}
          <p className="inv-muted">{t('business.signature.level')}</p>
        </>
      )}
    </details>
  );
}

/** The signatures printed under a document or a payslip, with how to check them. */
export function SignatureProof({ objet, id }) {
  const { t, i18n } = useTranslation();
  const res = useApi(`/fin/entreprise/signatures?objet=${objet}&id=${id}`);
  const list = res.data?.signatures ?? [];
  if (list.length === 0) return null;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return (
    <section className="print-small signature-proof" id={`signature-proof-${id}`}>
      {list.map((s) => (
        <div key={s.id} className="signature-proof-line">
          {s.image && <img src={s.image} alt="" className="signature-image" />}
          <div>
            {t('business.signature.printed', { name: s.signataire, date: formatDateTime(i18n.language, s.signeLe), how: t(`business.signature.confirmations.${s.confirmation}`) })}
            {!s.valide && <strong> — {t('business.signature.invalid')}</strong>}
            <br />
            {t('business.signature.printedCheck', { url: `${origin}/signature/${s.id}` })}
          </div>
        </div>
      ))}
    </section>
  );
}
