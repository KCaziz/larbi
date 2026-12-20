import { useTranslation } from 'react-i18next';
import { FileSpreadsheet } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { TAB_SLUGS } from './businessTabs.js';

// test.txt C4 (2026-12-16): the financial statements one click away from the
// organisation's home and its steering, not only from Accounting → « États
// officiels ». Only what this organisation may open: the SCF statements
// (EF01 to EF07) when it keeps books, the small entities' ones (PE01 to PE04)
// for the publics without full books.
export function StatementsShortcut({ can, tabs, home }) {
  const { t } = useTranslation();
  const official = can('ledger.read');
  const small = can('smallbooks.read');
  // 2026-12-20 (the client: « lorsqu'on clique sur état financier », a standard report came first): a public keeping the
  // register (C01) goes straight to it, under Comptabilité.
  const tab = small && tabs.includes('accounting') ? 'accounting' : tabs.includes('reports') ? 'reports' : tabs.includes('accounting') ? 'accounting' : null;
  if (!tab || (!official && !small)) return null;
  const to = `${home}/${TAB_SLUGS[tab]}${small && tab === 'accounting' ? '#register' : ''}`;
  return (
    <section className="business-statements-shortcut" aria-labelledby="business-statements-shortcut">
      <h2 id="business-statements-shortcut">{t('business.statementsShortcut.title')}</h2>
      <p>{t(small ? 'business.statementsShortcut.introSmall' : 'business.statementsShortcut.introOfficial')}</p>
      <nav className="business-quick" aria-label={t('business.statementsShortcut.title')}>
        {small && (
          <Button to={to} variant="secondary">
            <FileSpreadsheet size={18} aria-hidden="true" /> {t('business.statementsShortcut.small')}
          </Button>
        )}
        {official && (
          <Button to={to} variant="secondary">
            <FileSpreadsheet size={18} aria-hidden="true" /> {t('business.statementsShortcut.official')}
          </Button>
        )}
      </nav>
    </section>
  );
}
