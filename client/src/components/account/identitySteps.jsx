import ProIdentityFields from './ProIdentityFields.jsx';
import { hasSpecificFields } from './ActivityProfileFields.jsx';
import { companyChoice, elementIdOfField, missingIdentityFields, partOfField } from './proIdentity.js';

// 2026-12-20 (the client): « découpe le formulaire en thèmes ». The steps of the professional identity, after the
// page's own first step: the company (created, not yet, or none), then — unless there is no company — the activity,
// the figures and status, and what the account's public adds. Each step names its missing fields (element ids).
export function proIdentitySteps({ identity, setIdentity, kind, cabinet, t, idPrefix = 'identity' }) {
  const choice = companyChoice(identity);
  const missingOf = (part) => () =>
    missingIdentityFields(identity, kind)
      .filter((key) => partOfField(key) === part)
      .map((key) => elementIdOfField(key, idPrefix));
  const fields = (part) => <ProIdentityFields value={identity} onChange={setIdentity} cabinet={cabinet} kind={kind} idPrefix={idPrefix} part={part} />;
  const steps = [{ key: 'company', title: t(cabinet ? 'identity.steps.cabinet' : 'identity.steps.company'), content: fields('company'), missing: missingOf('company') }];
  if (choice === 'none') return steps;
  steps.push({ key: 'activity', title: t('identity.steps.activity'), content: fields('activity'), missing: missingOf('activity') });
  steps.push({ key: 'figures', title: t('identity.steps.figures'), content: fields('figures'), missing: missingOf('figures') });
  if (hasSpecificFields(kind)) steps.push({ key: 'specific', title: t(`identity.profile.kinds.${kind}`), content: fields('specific'), missing: missingOf('specific') });
  return steps;
}
