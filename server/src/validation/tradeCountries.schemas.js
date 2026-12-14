import { z } from 'zod';
import { EU_CHANGES, EU_SECTIONS, FATF_MEASURES, FATF_STATUSES, ZLECAF_DGD } from '../constants/tradeCountries.js';

// R45-A: a country of the register as an administrator enters it, and the dates of reference of the lists.
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((text) => !Number.isNaN(Date.parse(`${text}T00:00:00Z`)), 'Invalid date');
const optionalText = (max) => z.string().trim().max(max).optional().nullable();

export const countryIsoSchema = z.string().regex(/^[A-Z]{2}$/);

export const tradeCountrySchema = z
  .object({
    nameFr: optionalText(120),
    nameEn: optionalText(120),
    nameAr: optionalText(120),
    fatf: z.enum(FATF_STATUSES),
    fatfMeasure: z.enum(FATF_MEASURES).optional().nullable(),
    euListed: z.boolean(),
    euSection: z.enum(EU_SECTIONS).optional().nullable(),
    euChange: z.enum(EU_CHANGES),
    euAgreement: z.boolean(),
    gzale: z.boolean(),
    bilateral: z.boolean(),
    zlecafSigned: isoDay.optional().nullable(),
    zlecafRatified: isoDay.optional().nullable(),
    zlecafDgd: z.enum(ZLECAF_DGD).optional().nullable(),
    note: optionalText(500),
    source: optionalText(300),
    verifiedAt: isoDay.optional().nullable(),
    decision: optionalText(300),
  })
  .strict();


export const tradeListsSchema = z
  .object({ fatfDate: isoDay, euDate: isoDay, euAnnouncementDate: isoDay, auRegisterDate: isoDay, dgdDate: isoDay })
  .partial()
  .strict();
