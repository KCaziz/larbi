import { z } from 'zod';

// MES-0026, 0125, 0177 (R60-52): the threshold is the person's own; no default value.
export const createIndicatorAlertSchema = z
  .object({
    indicatorKey: z.string().trim().min(1).max(80),
    direction: z.enum(['above', 'below']),
    threshold: z.number().finite(),
  })
  .strict();

export const updateIndicatorAlertSchema = z
  .object({
    direction: z.enum(['above', 'below']).optional(),
    threshold: z.number().finite().optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to change' });
