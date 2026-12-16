import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { useOpenEntry } from './entryProposal.js';

// test.txt A5: « Comptabiliser » on the operation — opens the entry form with the manual's scheme and the operation's
// figures. Shown only to whom may write entries, and only where the operation proposes one.
export function PostEntryButton({ proposal, can, className = '' }) {
  const { t } = useTranslation();
  const open = useOpenEntry();
  if (!proposal || !open || !can('ledger.write')) return null;
  return (
    <Button type="button" variant="ghost" className={className} onClick={() => open(proposal)} title={t('business.ledger.proposal.buttonHint', { scheme: proposal.schemeId })}>
      <BookOpen size={16} aria-hidden="true" />
      {t('business.ledger.proposal.button', { scheme: proposal.schemeId })}
    </Button>
  );
}
