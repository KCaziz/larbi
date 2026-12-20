import { AlertTriangle, Briefcase, MessagesSquare, Calculator, ClipboardList, FileCheck2, FileSearch, History, Landmark, Stamp, Users } from 'lucide-react';

// R23: the accounting firm's tabs.
// 2026-12-12: each tab also has its address in the accounting firms' space (/cabinet/<slug>).
export const FIRM_TABS = [
  { key: 'portfolio', slug: '', icon: Briefcase },
  { key: 'pieces', slug: 'pieces', icon: FileCheck2 },
  // 2026-12-20: the client's vault (through the mandate) and the thread with the client.
  { key: 'exchange', slug: 'echanges', icon: MessagesSquare },
  { key: 'anomalies', slug: 'anomalies', icon: AlertTriangle },
  { key: 'review', slug: 'revue', icon: FileSearch },
  // R24: the client's SCF books and its taxes, kept from the firm's space.
  { key: 'books', slug: 'dossiers', icon: Calculator },
  { key: 'financing', slug: 'financement', icon: Landmark },
  { key: 'journal', slug: 'journal', icon: History },
  { key: 'team', slug: 'equipe', icon: Users },
  // complement 3 (2026-12-19): missions, time and fees; the closing circuit with its two visas.
  { key: 'missions', slug: 'missions', icon: ClipboardList },
  { key: 'closing', slug: 'cloture', icon: Stamp },
];
