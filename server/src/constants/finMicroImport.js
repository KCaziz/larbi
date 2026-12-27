// MI-01 to MI-12 (le client, 2026-12-26, « remarques statut micro importation » and the workbook
// FINCLUDIA_PRO_Micro_importation_Correctifs.xlsx): the regulatory values of the micro-importer, in one place.
//
//   R1  Décret exécutif n° 25-170 du 28 juin 2025 (JO n° 40): the holder, the authorisation, the trip, the goods.
//   R2  Loi de finances 2026, art. 143 (JO n° 88): duties at 5 %, no VAT at import, the IFU at 0,5 % on
//       (customs value + duties) × 1,30, paid at customs and in full discharge.
//   R3  Décret exécutif n° 26-257 du 15 juillet 2026 (JO n° 53): the CASNOS, 24 000 DA a year or 15 % of the base.
//
// Amounts are in centimes of DA (×100), like everywhere else.

import { IFU_MICRO_IMPORT } from './finFiscalSocialRules.js';

const DA = 100;

export const MI_GOODS_PER_TRIP = IFU_MICRO_IMPORT.goodsPerTrip; // 1 800 000 DA, included (R1 art. 2)
export const MI_TRIPS_PER_MONTH = IFU_MICRO_IMPORT.tripsPerMonth; // 2 (R1 art. 2)
export const MI_DUTY_RATE = 0.05; // R2 art. 143
export const MI_FLAT_MARGIN = IFU_MICRO_IMPORT.flatMargin; // 30 %, only to build the IFU base — never a price
export const MI_IFU_RATE = IFU_MICRO_IMPORT.rate; // 0,5 %
export const MI_IMPORT_VAT = 0; // R2: exempted

// R1 art. 3 and 5: the legal working age (Code du travail, art. 15: 16 years).
export const MI_MIN_AGE = 16;
// R1 art. 12: the authorisation lasts one year; the reminders proposed before its end (MI-04).
export const MI_AUTHORIZATION_MONTHS = 12;
export const MI_REMINDER_DAYS = [60, 30, 7];
// R1 art. 11: the authorisation is delivered within five working days (Sunday to Thursday) of the deposit.
export const MI_DELIVERY_WORKING_DAYS = 5;

// R1 art. 9: what may not be imported under the scheme. « incertain » sends the line to a review; « courant » is the rest.
export const MI_EXCLUDED_CATEGORIES = ['pharmaceutique', 'prohibe', 'sensible', 'equipement_sensible', 'autorisation_speciale', 'ordre_public'];
export const MI_GOODS_CATEGORIES = ['courant', 'incertain', ...MI_EXCLUDED_CATEGORIES];

// R3: the yearly CASNOS options — never per trip, never 15 % of a trip's turnover.
export const MI_CASNOS_FLAT = 24_000 * DA;
export const MI_CASNOS_GENERAL_RATE = 0.15;
export const MI_CASNOS_OPTIONS = ['forfait', 'general'];

// MI-07: the two accounts of the holder in foreign currency and the kinds of flow.
//   apport    personal contribution to the BEA account (never a sale)
//   retrait   BEA → cash in foreign currency (an internal transfer: nil when both are added)
//   paiement  payment of a supplier, from the BEA account or the cash, tied to a micro-import operation
//   frais     a bank fee
export const MI_ACCOUNTS = ['bea', 'caisse'];
export const MI_ACCOUNT_KINDS = ['apport', 'retrait', 'paiement', 'frais'];
// MI-07: the three rates kept apart — the purchase rate (the payment), the control rate (the quota), the customs rate.
export const MI_RATE_KINDS = ['achat', 'controle', 'douane'];

export const MI_AUTHORIZATION_STATUSES = ['deposited', 'granted', 'refused'];
