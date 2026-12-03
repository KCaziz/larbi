import { z } from 'zod';
import { DATA_REQUEST_KINDS, DATA_REQUEST_STATUSES } from '../constants/dataRequests.js';

export const dataRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    kind: z.enum(DATA_REQUEST_KINDS),
    message: z.string().trim().min(10).max(5000),
  })
  .strict();

export const dataRequestsQuerySchema = z.object({ status: z.enum(DATA_REQUEST_STATUSES).or(z.literal('')).optional() }).strict();

export const dataRequestAnswerSchema = z
  .object({
    status: z.enum(DATA_REQUEST_STATUSES),
    answer: z.string().trim().max(5000).optional().nullable(),
  })
  .strict()
  .refine((body) => !['answered', 'rejected'].includes(body.status) || (body.answer && body.answer.length >= 5), { message: 'An answer is written', path: ['answer'] });
