import { z } from 'zod';
import { LEGAL_FORMS } from '../constants/proIdentity.js';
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
export const proIdentitySchema = z
  .object({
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

export const loginSchema = z.object({ email, password: z.string().min(1).max(72) }).strict();

// R22: opening another space.
export const openSpaceSchema = z
  .object({
    space: z.enum(['particulier', 'professionnel', 'international']),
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
