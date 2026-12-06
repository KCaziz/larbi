// Lot P (2026-12-06): the PMI's production, from the client's public_cible files (07_FINCLUDIA_PMI.xlsx,
// screens ECR-0110 to ECR-0115, ECR-0234, ECR-0235, ECR-0239).

// ECR-0110: « Arborescence site > atelier > ligne ».
export const SITE_KINDS = ['site', 'workshop', 'line'];
export const SITE_PARENT_KIND = { site: null, workshop: 'site', line: 'workshop' };

// ECR-0110 « Calendrier : choix appartenant à une liste versionnée autorisée » — the référentiel does not
// give the list. DEFAULT, modifiable by the client: the usual shift patterns of a plant, with the hours a
// day they open (used for the capacity, lot P2).
export const CALENDARS_VERSION = 1;
export const PRODUCTION_CALENDARS = { '1x8': 8, '2x8': 16, '3x8': 24, continu: 24 };

// ECR-0115 « Cause : choix » — the référentiel does not give the list. DEFAULT, modifiable by the client:
// the five families of the cause-and-effect analysis (5M), plus « autre ».
export const QUALITY_CAUSES_VERSION = 1;
export const QUALITY_CAUSES = ['matiere', 'machine', 'methode', 'main_oeuvre', 'milieu', 'autre'];

// ECR-0112 « Disponibilité matière insuffisante : avertissement/blocage selon politique » — the policy is
// not given. DEFAULT, modifiable: warn (the order is created, the shortage is shown), never block.
export const MATERIAL_SHORTAGE_POLICY = 'warn';

export const WORK_ORDER_STATUSES = ['planned', 'running', 'done', 'cancelled'];
export const OPEN_WORK_ORDER = ['planned', 'running'];
export const BOM_STATUSES = ['draft', 'active', 'archived'];

// ---- Lot P, 2nd part (2026-12-06) ----

// ECR-0236 « Ajouter arrêt » — the kinds of stop are not given. DEFAULT, modifiable: a breakdown, a
// preventive or corrective maintenance, a changeover, other. Preventive maintenance and changeover are
// planned stops (excluded from availability: « exclure arrêts planifiés selon définition »).
export const DOWNTIME_KINDS = ['panne', 'preventive', 'corrective', 'reglage', 'autre'];
export const PLANNED_DOWNTIME_KINDS = ['preventive', 'reglage'];

// ECR-0114 « Heures disponibles » is typed by the person. To help, a proposal: the calendar's hours a day ×
// working days of a month — 22 by DEFAULT (modifiable), never used as a figure without being confirmed.
export const WORKING_DAYS_DEFAULT = 22;

// ECR-0240 / ECR-0126: investment projects. DEFAULT lists, modifiable.
export const CAPEX_KINDS = ['machine', 'energie', 'capacite', 'qualite', 'autre'];
export const CAPEX_STATUSES = ['etude', 'engage', 'realise', 'abandonne'];

// ECR-0119 « Coût retenu : choix »: the real cost of the lots drawn by the invoices, or the standard cost
// of the active bill of materials.
export const MARGIN_COST_BASES = ['reel', 'standard'];
