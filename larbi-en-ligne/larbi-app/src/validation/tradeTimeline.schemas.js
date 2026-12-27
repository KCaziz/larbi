import { z } from 'zod';
import { TIMELINE_STATUSES } from '../constants/tradeTimeline.js';

// R61-22: one activity of the sheet « Chronogrammes » — its status, and the reason when it is blocked.
export const tradeTimelineSchema = z
  .object({
    status: z.enum(TIMELINE_STATUSES),
    note: z.string().trim().max(300).nullable().optional(),
  })
  .strict();
