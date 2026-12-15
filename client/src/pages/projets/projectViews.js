import { AlertTriangle, BookOpen, CircleDollarSign, ClipboardList, FolderKanban, Gauge, Milestone, PlusCircle } from 'lucide-react';

// R42 (2026-12-09): the six screens of the project space (ECR-0177 to ECR-0182), their address and their icon.
export const PROJECT_VIEWS = [
  { key: 'portfolio', slug: '', icon: FolderKanban },
  { key: 'create', slug: 'nouveau', icon: PlusCircle },
  // R45-C: the project file (model, tools chosen and ordered by the person, SWOT, SMART, BMC, chronogram).
  { key: 'dossier', slug: 'dossier', icon: ClipboardList },
  { key: 'dashboard', slug: 'tableau-de-bord', icon: Gauge },
  { key: 'milestones', slug: 'jalons', icon: Milestone },
  { key: 'costs', slug: 'couts', icon: CircleDollarSign },
  { key: 'risks', slug: 'risques', icon: AlertTriangle },
  // R45-C: the client's référentiel of project management — GP01 to GP12 and the method.
  { key: 'guide', slug: 'referentiel', icon: BookOpen },
];
export const viewOfSlug = (slug) => PROJECT_VIEWS.find((view) => view.slug === (slug ?? '')) ?? null;
