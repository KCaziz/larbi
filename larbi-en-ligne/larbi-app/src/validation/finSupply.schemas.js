import { z } from 'zod';

// ECR-0086 / ECR-0121 / ECR-0257. Amounts: integers in the smallest unit of the organisation's currency.
const amount = z.number().int().min(0).max(1e13);
const qty = z.number().min(0).max(1e9);
export const itemSettingsSchema = z
  .object({
    categorie: z.string().trim().max(60).nullable().optional(),
    coutStandard: amount.nullable().optional(),
    prixIndicatif: amount.nullable().optional(),
    stockSecurite: qty.nullable().optional(),
    ventesMoyennesJour: qty.nullable().optional(),
  })
  .strict();
export const supplyOfferSchema = z
  .object({
    articleId: z.string().uuid(),
    fournisseurId: z.string().uuid(),
    prix: amount,
    transport: amount.optional(),
    autresCouts: amount.optional(),
    delaiJours: z.number().int().min(0).max(730),
    quantiteMin: qty.nullable().optional(),
    valableJusquau: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    note: z.string().trim().max(300).nullable().optional(),
  })
  .strict();
export const proposeSchema = z.object({ articles: z.array(z.string().uuid()).min(1).max(100) }).strict();
