import { z } from 'zod';
import { LEGAL_FORMS } from '../constants/proIdentity.js';
import { ACCOUNTING_REGIMES, ACTIVITY_NATURES, AE_STATUSES, CASNOS_STATUSES, DIASPORA_PROJECTS, FIRM_KINDS, HOLDER_SOCIAL, PROFILE_REGIMES, RESIDENCES, STARTUP_STAGES, TRADE_FLOWS, VAT_STATUSES } from '../constants/activityProfile.js';
import { optionalNif, optionalNis, optionalSocialSecurity, optionalTradeRegister } from './fieldRules.js';

const email = z.string().trim().toLowerCase().email().max(254);

// Shape only: account types are a real, admin-managed table (P3-15), not a
// fixed list known at schema-definition time. The controller checks the
// value against the current, active categories (accountTypes.service.js).
const accountType = z.string().trim().min(1).max(60);

// Strict objects: unknown keys (e.g. "role", "accessLevel") are rejected, so a
// client can never self-assign privileges at registration.
// 2026-12-12: first and last name for every account.
const personName = z.string().trim().min(1).max(60);

// The professional identity (constants/proIdentity.js). Its shape here; which
// fields are required depends on the account's space and on the legal form,
// and is checked by the controller (missingIdentity).
// R45-B: the activity profile (constants/activityProfile.js) — its shape; which fields are required depends on the
// account's public and is checked by the controller. Amounts in dinars (a declared estimate, not an entry).
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const shortText = (max) => z.string().trim().max(max).optional().nullable();
export const activityProfileSchema = z
  .object({
    // 2026-12-20: « pas d'entreprise » — the budget only, no company nor project.
    noCompany: z.boolean().optional(),
    residence: z.enum(RESIDENCES).optional(),
    wilaya: shortText(60),
    residenceCountry: shortText(60),
    activityNature: z.enum(ACTIVITY_NATURES).optional(),
    activityCode: z.string().trim().regex(/^[0-9A-Za-z.\-]{2,20}$/).optional().nullable(),
    annualRevenue: z.number().int().min(0).max(1_000_000_000_000).optional().nullable(),
    headcount: z.number().int().min(0).max(1_000_000).optional().nullable(),
    holderSocial: z.enum(HOLDER_SOCIAL).optional(),
    taxRegime: z.enum(PROFILE_REGIMES).optional(),
    vatStatus: z.enum(VAT_STATUSES).optional(),
    accountingRegime: z.enum(ACCOUNTING_REGIMES).optional(),
    startedAt: day.optional().nullable(),
    profession: shortText(100),
    orderNumber: shortText(40),
    aeCard: shortText(40),
    aeStatus: z.enum(AE_STATUSES).optional(),
    aeCardAt: day.optional().nullable(),
    aeCardEndAt: day.optional().nullable(),
    casnosStatus: z.enum(CASNOS_STATUSES).optional(),
    microImportCard: shortText(40),
    stage: z.enum(STARTUP_STAGES).optional(),
    innovativeLabel: z.boolean().optional(),
    startupLabel: z.boolean().optional(),
    startupLabelAt: day.optional().nullable(),
    startupLabelRenewed: z.boolean().optional(),
    tradeFlow: z.enum(TRADE_FLOWS).optional(),
    mainCountries: shortText(200),
    projectKind: z.enum(DIASPORA_PROJECTS).optional(),
    firmKind: z.enum(FIRM_KINDS).optional(),
  })
  .strict();

export const proIdentitySchema = z
  .object({
    profile: activityProfileSchema.optional(),
    companyCreated: z.boolean(),
    companyName: z.string().trim().max(160).optional().nullable(),
    legalForm: z.enum(LEGAL_FORMS).optional().nullable(),
    taxId: optionalNif,
    statisticalId: optionalNis,
    socialSecurityNumber: optionalSocialSecurity,
    tradeRegister: optionalTradeRegister,
  })
  .strict();

export const registerSchema = z
  .object({
    firstName: personName,
    lastName: personName,
    identity: proIdentitySchema.optional(),
    email,
    // bcrypt only uses the first 72 bytes, hence the upper bound.
    password: z.string().min(8).max(72),
    accountType,
  })
  .strict();

// Self-editable: name, e-mail (which needs the current password) and account
// type. accessLevel and role never are.
export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    firstName: personName.optional(),
    lastName: personName.optional(),
    email: email.optional(),
    accountType: accountType.optional(),
    currentPassword: z.string().min(1).max(72).optional(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.firstName !== undefined || v.lastName !== undefined || v.email !== undefined || v.accountType !== undefined, {
    message: 'Nothing to update',
  })
  .refine((v) => v.email === undefined || v.currentPassword !== undefined, {
    message: 'The current password is required to change the e-mail',
    path: ['currentPassword'],
  });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(72), newPassword: z.string().min(8).max(72) })
  .strict();

// R36: « mot de passe oublié ».
export const forgotPasswordSchema = z.object({ email, locale: z.enum(['fr', 'en', 'ar']).optional() }).strict();
export const resetPasswordSchema = z.object({ token: z.string().min(10).max(300), password: z.string().min(8).max(72) }).strict();

export const loginSchema = z.object({ email, password: z.string().min(1).max(72), code: z.string().regex(/^\d{6}$/).optional() }).strict();
// complement 3: two-factor sign-in.
export const mfaCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();
export const mfaDisableSchema = z.object({ password: z.string().min(1).max(72), code: z.string().regex(/^\d{6}$/) }).strict();

// R22: opening another space. 2026-12-26 (the client): the accounting firm's space too, like the others.
export const openSpaceSchema = z
  .object({
    space: z.enum(['particulier', 'professionnel', 'international', 'cabinet']),
    // R27: in the international space, the solution to open.
    solution: z.enum(['PUB-08', 'PUB-09', 'PUB-10']).optional(),
  })
  .strict()
  .refine((body) => !body.solution || body.space === 'international', { message: 'A solution belongs to the international space', path: ['solution'] });

// 2026-12-12: an account made before completes its identity (names, and the
// professional identity when its space asks for it).
export const identitySchema = z
  .object({
    firstName: personName,
    lastName: personName,
    identity: proIdentitySchema.optional(),
  })
  .strict();
