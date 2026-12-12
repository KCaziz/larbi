import { AlertTriangle, Briefcase, Calculator, FileCheck2, FileSearch, History, Landmark, Users } from 'lucide-react';

// R23: the accounting firm's tabs.
// 2026-12-12: each tab also has its address in the accounting firms' space (/cabinet/<slug>).
export const FIRM_TABS = [
  { key: 'portfolio', slug: '', icon: Briefcase },
  { key: 'pieces', slug: 'pieces', icon: FileCheck2 },
  { key: 'anomalies', slug: 'anomalies', icon: AlertTriangle },
  { key: 'review', slug: 'revue', icon: FileSearch },
  // R24: the client's SCF books and its taxes, kept from the firm's space.
  { key: 'books', slug: 'dossiers', icon: Calculator },
  { key: 'financing', slug: 'financement', icon: Landmark },
  { key: 'journal', slug: 'journal', icon: History },
  { key: 'team', slug: 'equipe', icon: Users },
];
