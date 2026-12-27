import { z } from 'zod';

// 2026-12-27 (/admin/incidents): a processor measure lasts 10, 30 or 60 seconds — nothing else.
export const profileStartSchema = z.object({ secondes: z.union([z.literal(10), z.literal(30), z.literal(60)]) }).strict();
