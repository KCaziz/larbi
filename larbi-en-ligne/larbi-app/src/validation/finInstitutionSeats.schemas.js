import { z } from 'zod';

// ECR-0143 (2026-12-07): offers and places bought by an institution. Amounts in centimes.
const text = (max) => z.string().trim().min(1).max(max);
const places = z.number().int().min(1).max(100000);

export const seatPurchaseSchema = z
  .object({
    offerId: z.string().uuid(),
    places,
    startsAt: z.coerce.date().optional(),
    contractRef: text(120),
    responsible: text(160),
    extendsId: z.string().uuid().optional(),
  })
  .strict();

export const seatAllocationSchema = z.object({ cohortId: z.string().uuid(), places: z.number().int().min(0).max(100000), version: z.number().int().min(1) }).strict();

export const seatOfferSchema = z
  .object({
    name: text(160),
    description: z.string().trim().max(1000).optional().nullable(),
    unitAmount: z.number().int().min(1).max(1e12),
    currency: z.string().trim().regex(/^[A-Z]{3}$/),
    durationMonths: z.number().int().min(1).max(60),
    active: z.boolean().optional(),
  })
  .strict();

export const seatOfferUpdateSchema = z
  .object({ name: text(160).optional(), description: z.string().trim().max(1000).optional().nullable(), active: z.boolean().optional() })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change' });

export const seatSettleSchema = z.object({ action: z.enum(['pay', 'cancel']), note: z.string().trim().min(3).max(300).optional() }).strict();
