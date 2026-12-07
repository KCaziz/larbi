import { z } from 'zod';

// ECR-0073. Amounts: integers in the smallest unit of the organisation's currency.
const amount = z.number().int().min(0).max(1e13);
export const openCashSchema = z.object({ jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), soldeOuverture: amount }).strict();
export const cashEntrySchema = z
  .object({
    sens: z.enum(['entree', 'sortie']).optional(),
    montant: amount.min(1).optional(),
    libelle: z.string().trim().min(1).max(200).optional(),
    corrige: z.string().min(1).max(40).optional(),
    motif: z.string().trim().min(3).max(300).optional(),
  })
  .strict()
  .refine((b) => b.corrige || (b.sens && b.montant && b.libelle), { message: 'sens, montant and libelle, or corrige' });
export const closeCashSchema = z.object({ soldeCompte: amount, explication: z.string().trim().min(3).max(300).optional(), version: z.number().int().min(1) }).strict();
