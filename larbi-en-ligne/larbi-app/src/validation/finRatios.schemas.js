import { z } from 'zod';

// test.txt E4 (2026-12-22) — ECR-0092. A limit is a plain number (a multiple, a share as 0.25 for 25 %, days or years).
const limit = z.number().min(-1_000_000).max(1_000_000).nullable();
export const ratioLimitSchema = z
  .object({ min: limit, max: limit })
  .strict();
