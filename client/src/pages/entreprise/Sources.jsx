import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plug } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { AgeText, BankGapText } from './FreshnessMeasures.jsx';

// ECR-0193 (2026-12-07): where the figures come from, and who receives them.
// No automatic connection is claimed: the sources are typing, imported files
// and bank statements; a source can be switched off, an access withdrawn.

const REVOKE_PATH = {
  mandat: (id) => `/fin/entreprise/mandats/${id}`,
  cabinet: (id) => `/fin/entreprise/cabinets/mandats/${id}`,
  financeur: (id) => `/fin/entreprise/partages-financeur/${id}`,
};

export function SourcesSection({ run }) {
  const { t, i18n } = useTranslation();
  const view = useApi('/fin/entreprise/sources');
  const [disabling, setDisabling] = useState(null);
  const [reason, setReason] = useState('');
  if (view.status === 'loading' && !view.data) return <LoadingState />;
  if (!view.data) return null;
  const { saisie, sources, acces, seuilAncienneteJours } = view.data;
  const date = (value) => (value ? formatDate(i18n.language, value) : '—');
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) view.reload();
    return done;
  };
  const nothingYet = saisie.pieces + saisie.tiers === 0 && sources.every((s) => !s.derniere);

  return (
    <section className="startup-validation" aria-labelledby="sources-title">
      <h2 id="sources-title">
        <Plug size={18} aria-hidden="true" /> {t('sources.title')}
      </h2>
      <p className="business-blocked-intro">{t('sources.intro', { days: seuilAncienneteJours })}</p>
      {nothingYet && <p className="watch-ref">{t('sources.empty')}</p>}
      <div className="pilot-table-wrap">
        <table className="pilot-table sources-table">
          <thead>
            <tr>
              <th scope="col">{t('sources.origin')}</th>
              <th scope="col">{t('sources.lastSync')}</th>
              <th scope="col">{t('sources.status')}</th>
              <th scope="col">{t('sources.incidents')}</th>
              <th scope="col">
                <span className="sr-only">{t('sources.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t('sources.manual')}</th>
              <td>
                {date(saisie.derniere)}
                {saisie.derniere && (
                  <small className="inv-muted" data-measure="fraicheur">
                    {' · '}
                    <AgeText age={saisie.age} />
                  </small>
                )}
              </td>
              <td>{t('sources.manualCount', { documents: saisie.pieces, contacts: saisie.tiers })}</td>
              <td>—</td>
              <td />
            </tr>
            {sources.map((s) => (
              <tr key={s.cle}>
                <th scope="row">{t(`sources.keys.${s.cle}`)}</th>
                <td>
                  {date(s.derniere)}
                  {s.derniere && (
                    <small className="inv-muted" data-measure="fraicheur">
                      {' · '}
                      <AgeText age={s.age} />
                    </small>
                  )}
                  {s.fraicheur === 'ancienne' && <span className="academy-tag vault-tag-soon">{t('sources.stale')}</span>}
                </td>
                <td>
                  {!s.actif ? (
                    <span className="academy-tag vault-tag-late">{t('sources.off', { date: date(s.desactiveLe) })}</span>
                  ) : s.statut ? (
                    t(`sources.statuses.${s.statut}`)
                  ) : (
                    t('sources.never')
                  )}
                  {!s.actif && s.motif && <small className="inv-muted"> · {s.motif}</small>}
                  {s.rapprochement && (
                    <small className="inv-muted" data-measure="ecartRapprochement">
                      {' · '}
                      {t('freshness.bankGapLabel')} <BankGapText gap={s.rapprochement} />
                    </small>
                  )}
                </td>
                <td>{s.cle === 'releve_banque' ? (s.lots ? t('sources.unmatched', { count: s.incidents }) : '—') : s.incidents || s.lignesEcartees ? t('sources.importIncidents', { count: s.incidents, rows: s.lignesEcartees }) : '—'}</td>
                <td>
                  {s.modifiable &&
                    (s.actif ? (
                      <Button type="button" variant="ghost" onClick={() => setDisabling(disabling === s.cle ? null : s.cle)} aria-expanded={disabling === s.cle}>
                        {t('sources.disable')}
                      </Button>
                    ) : (
                      <Button type="button" variant="ghost" onClick={() => act(() => api.put(`/fin/entreprise/sources/${s.cle}`, { actif: true }), 'sources.enabled')}>
                        {t('sources.enable')}
                      </Button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {disabling && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => api.put(`/fin/entreprise/sources/${disabling}`, { actif: false, ...(reason.trim() ? { motif: reason.trim() } : {}) }), 'sources.disabled')) {
              setDisabling(null);
              setReason('');
            }
          }}
        >
          <p className="inv-note">{t('sources.disableIntro', { source: t(`sources.keys.${disabling}`) })}</p>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('sources.reason'))}
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
            </label>
          </div>
          <div className="inv-actions">
            <Button type="submit" variant="secondary">
              {t('sources.confirmDisable')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDisabling(null)}>
              {t('sources.cancel')}
            </Button>
          </div>
        </form>
      )}
      <p className="watch-ref">{t('sources.noPartner')}</p>

      <h3>{t('sources.accessTitle')}</h3>
      {acces.length === 0 ? (
        <p className="business-empty">{t('sources.noAccess')}</p>
      ) : (
        <ul className="business-late">
          {acces.map((a) => (
            <li key={`${a.nature}-${a.id}`}>
              <span className="business-late-label">
                <strong>{a.qui}</strong> · {t(`sources.natures.${a.nature}`)}
                {a.role && ` · ${t(`business.org.roles.${a.role}`)}`}
                {a.perimetre.length > 0 && ` · ${a.perimetre.map((p) => t(`sources.scopes.${p}`)).join(', ')}`}
                {` · ${t('sources.since', { date: date(a.depuis) })}`}
                {a.jusquAu && ` · ${t('sources.until', { date: date(a.jusquAu) })}`}
              </span>
              {a.retirable && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={async () => {
                    if (await askConfirm(t('sources.revokeConfirm', { who: a.qui }))) act(() => api.delete(REVOKE_PATH[a.nature](a.id)), 'sources.revoked');
                  }}
                >
                  {t('sources.revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
