import { z } from 'zod';

// ECR-0084 / ECR-0122 (2026-12-07): the working capital.
const amount = z.number().int().min(0).max(1e15);

export const workingCapitalQuerySchema = z
  .object({
    // « Simuler baisse stock » (%), « Prévoir » with a sales growth (%): simulations, nothing is saved.
    baisseStock: z.coerce.number().min(0).max(100).optional(),
    croissanceVentes: z.coerce.number().min(-90).max(500).optional(),
  })
  .strict();

export const wcSnapshotSchema = z
  .object({
    // Only when no lot measures the stock: « confiance faible ».
    stockDeclare: amount.nullable().optional(),
    autresActifs: amount.optional(),
    autresPassifs: amount.optional(),
    note: z.string().trim().max(300).optional(),
  })
  .strict();
