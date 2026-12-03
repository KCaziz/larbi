// R25 (2026-12-01, the client insists): la veille réglementaire — tabs
// 02_ECRANS (ECR-0144 to ECR-0148, ECR-0295 to ECR-0300), 22_AUTORISATIONS
// (DRT-013, the regulatory validator) and 26_PRODUCTION (SRV-0134: « texte non
// approuvé invisible aux utilisateurs »).
//
// FINCLUDIA invents no rule: a rule is written by a person from an official
// source, validated by an administrator (R25, 2026-12-02: one is enough, the
// client found three administrators too many), then published. Until then it
// does not exist for the organisations.

export const REG_THEMES = ['fiscal', 'social', 'douane', 'change', 'commercial', 'bancaire', 'donnees', 'autre'];

export const REG_STATUSES = ['draft', 'submitted', 'approved', 'published', 'rejected', 'replaced', 'withdrawn'];
// What the author may still change.
export const REG_EDITABLE = ['draft', 'rejected'];

// The radar (ECR-0144) shows what is in force and what comes into force soon.
export const REG_UPCOMING_DAYS = 90;
// ECR-0300: a source not checked for longer than its frequency is « périmée ».
export const REG_SOURCE_FREQUENCIES = [7, 15, 30, 90, 180, 365];
