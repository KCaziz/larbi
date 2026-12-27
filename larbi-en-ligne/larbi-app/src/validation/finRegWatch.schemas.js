import { z } from 'zod';
import { REG_SOURCE_FREQUENCIES, REG_STATUSES, REG_THEMES } from '../constants/finRegWatch.js';
import { ORGANIZATION_PUBLICS } from '../constants/finOrganization.js';

// R25 (2026-12-01): la veille réglementaire.
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null));
const url = z.string().trim().url().max(500);

export const regSourceSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    authority: z.string().trim().min(2).max(120),
    url: url.refine((value) => /^https:\/\//i.test(value), { message: 'https only' }),
    frequencyDays: z.number().int().refine((value) => REG_SOURCE_FREQUENCIES.includes(value)),
    active: z.boolean().optional(),
  })
  .strict();
export const regSourceUpdateSchema = regSourceSchema.partial().strict();

export const regRuleSchema = z
  .object({
    reference: z.string().trim().min(2).max(200),
    article: optionalText(120),
    title: z.string().trim().min(3).max(200),
    summary: z.string().trim().min(10).max(5000),
    theme: z.enum(REG_THEMES),
    sourceId: z.string().uuid().optional().nullable(),
    sourceUrl: url.optional().nullable(),
    publishedOn: day.optional().nullable(),
    effectiveFrom: day.optional().nullable(),
    effectiveTo: day.optional().nullable(),
    publics: z.array(z.enum(ORGANIZATION_PUBLICS)).max(ORGANIZATION_PUBLICS.length).default([]),
    wilayas: z.array(z.string().trim().min(1).max(60)).max(58).default([]),
    // CAL-0487: the conditions beyond the public and the wilaya; each one is checked one by one.
    conditions: z
      .object({
        regimes: z.array(z.enum(['ifu', 'bnc', 'reel'])).max(3).optional(),
        activities: z.array(z.enum(['production', 'btph_tourisme', 'autres'])).max(3).optional(),
        minHeadcount: z.number().int().min(0).max(100000).optional(),
        maxHeadcount: z.number().int().min(0).max(100000).optional(),
      })
      .strict()
      .refine((c) => c.minHeadcount === undefined || c.maxHeadcount === undefined || c.maxHeadcount >= c.minHeadcount, { message: 'maxHeadcount below minHeadcount', path: ['maxHeadcount'] })
      .optional()
      .nullable(),
  })
  .strict()
  .refine((rule) => !rule.effectiveFrom || !rule.effectiveTo || rule.effectiveTo >= rule.effectiveFrom, { message: 'effectiveTo before effectiveFrom', path: ['effectiveTo'] });

export const regRulesQuerySchema = z.object({ status: z.enum(REG_STATUSES).or(z.literal('')).optional() }).strict();
export const regCommentSchema = z.object({ comment: optionalText(500) }).strict();
export const regReasonSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();

export const regBulletinSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    intro: optionalText(2000),
    ruleIds: z.array(z.string().uuid()).min(1).max(50),
  })
  .strict();

export const regSubscriptionSchema = z
  .object({
    themes: z.array(z.enum(REG_THEMES)).max(REG_THEMES.length),
    email: z.boolean(),
    consent: z.boolean().optional(),
  })
  .strict();

// R25: a firm's decision — a comment to validate, a reason (3 characters at least) to reject.
export const regDecisionSchema = z
  .object({ comment: z.string().trim().max(500).optional().nullable(), reason: z.string().trim().min(3).max(500).optional() })
  .strict();

