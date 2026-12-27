import { z } from 'zod';
import { ORDER_STATUS, PURCHASABLE_ACCESS_LEVELS } from '../constants/payments.js';

// The buyer only names an offer: amount, currency and access come from the server.
export const createOrderSchema = z.object({ offerId: z.string().uuid() }).strict();

// Offers, written by an administrator from the client's figures (P3-09).
// Amount in the smallest unit of the currency (centimes...), an integer.
const offerFields = {
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullable(),
  // 27/12: the same offer in English and Arabic; empty = the French text is shown.
  nameEn: z.string().trim().max(120).nullable(),
  nameAr: z.string().trim().max(120).nullable(),
  descriptionEn: z.string().trim().max(2000).nullable(),
  descriptionAr: z.string().trim().max(2000).nullable(),
  amount: z.number().int().min(1).max(1_000_000_000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  accessLevel: z.enum(PURCHASABLE_ACCESS_LEVELS),
  isActive: z.boolean(),
  position: z.number().int().min(0).max(1000),
};

export const createOfferSchema = z
  .object({ ...offerFields, description: offerFields.description.default(null), nameEn: offerFields.nameEn.default(null), nameAr: offerFields.nameAr.default(null), descriptionEn: offerFields.descriptionEn.default(null), descriptionAr: offerFields.descriptionAr.default(null), accessLevel: offerFields.accessLevel.default('premium'), isActive: offerFields.isActive.default(false) })
  .omit({ position: true })
  .strict();

export const updateOfferSchema = z.object(offerFields).partial().strict();

// 27/12: the free trial given at registration, in days (0 = none).
export const trialSettingSchema = z.object({ days: z.number().int().min(0).max(365) }).strict();

// An empty status ("?status=") means every status.
export const ordersQuerySchema = z.object({ status: z.union([z.enum(Object.values(ORDER_STATUS)), z.literal('')]).optional() }).strict();

// Simulated checkout page (development / tests only): what the buyer clicked.
export const fakeCheckoutSchema = z.object({ action: z.enum(['pay', 'cancel']) }).strict();
