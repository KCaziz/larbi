import { ShieldCheck } from 'lucide-react';
import { FIRM_TABS } from '../partner/firmTabs.js';

// 2026-12-12 (the client): the accounting firms' space, « un espace à part » —
// the firm's tabs, each with its address, and the regulatory watch it validates (DRT-013).
export const CABINET_VIEWS = [...FIRM_TABS, { key: 'watch', slug: 'veille', icon: ShieldCheck }];
export const cabinetViewOfSlug = (slug) => CABINET_VIEWS.find((view) => view.slug === (slug ?? '')) ?? null;
