// R45-A (2026-12-14): the client's « Pays à risque et accords commerciaux de l'Algérie » (complement 2/,
// FINCLUDIA_PRO_Pays_Risque_GAFI_UE_Accords_Libre_Echange_Algerie.docx, état au 14 décembre 2026). The register keeps
// apart, per country: the FATF status, the EU list in force and its announced change, the agreements (EU association,
// GAFTA/GZALE, bilateral), the AfCFTA/ZLECAf signature, ratification and customs implementation, the source and the
// date of verification. The lists change several times a year: they are kept in the database and maintained by an
// administrator (« met une section ou un formulaire dans l'admin »); every change is kept (« les modifications ne
// doivent pas écraser l'historique »). This file is the starting state, written once into an empty register.

export const FATF_STATUSES = ['none', 'grey', 'call_action'];
export const FATF_MEASURES = ['countermeasures', 'vigilance'];
export const EU_SECTIONS = ['I', 'II', 'III', 'IV'];
export const EU_CHANGES = ['none', 'removal', 'addition'];
export const ZLECAF_DGD = ['cited', 'not_cited', 'divergence'];

// The dates of reference of each list (« Synthèse décisionnelle »), editable by an administrator.
export const TRADE_LISTS_SETTING = 'tradeCountryLists';
export const DEFAULT_TRADE_LISTS = {
  fatfDate: '2026-10-30',
  euDate: '2026-01-29',
  euAnnouncementDate: '2026-12-07',
  auRegisterDate: '2026-05-22',
  dgdDate: '2026-12-14',
};

const EU_MEMBERS = ['DE', 'AT', 'BE', 'BG', 'CY', 'HR', 'DK', 'ES', 'EE', 'FI', 'FR', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'SE', 'CZ'];
const GZALE = ['SA', 'BH', 'EG', 'AE', 'IQ', 'JO', 'KW', 'LB', 'LY', 'MA', 'OM', 'PS', 'QA', 'SD', 'SY', 'TN', 'YE'];
const BILATERAL = ['TN', 'JO'];
const FATF_CALL = { KP: 'countermeasures', IR: 'countermeasures', MM: 'vigilance' };
const FATF_GREY = ['AO', 'BO', 'BA', 'CM', 'HT', 'IQ', 'KE', 'KW', 'LA', 'LB', 'NP', 'PG', 'SS', 'SY', 'VE', 'VN', 'VG', 'YE'];
// Delegated regulation (EU) 2016/1675, consolidated 29/01/2026: section of its annex, and the announcement of 07/12/2026.
const EU_LIST = {
  AF: 'I', DZ: 'I', AO: 'I', BO: 'I', CM: 'I', KP: 'III', CI: 'I', HT: 'I', IR: 'II', KE: 'I', LA: 'I', LB: 'I', MC: 'I',
  MM: 'I', NA: 'I', NP: 'I', RU: 'IV', CD: 'I', SS: 'I', SY: 'I', TT: 'I', VU: 'I', VE: 'I', VN: 'I', YE: 'I', VG: 'I',
};
const EU_REMOVAL = ['DZ', 'CI', 'MC', 'NA', 'CD'];
const EU_ADDITION = ['IQ', 'KW', 'PG'];
// AU register of 22/05/2026 (signature, ratification) and the Algerian customs' implementation page (14/12/2026).
const D = (day) => (day ? day.split('/').reverse().join('-') : null);
const ZLECAF = {
  ZA: ['02/07/2018', '31/01/2019', 'cited'], DZ: ['21/03/2018', '07/06/2021', 'cited'], AO: ['21/03/2018', '06/10/2020', 'not_cited'],
  BW: ['10/02/2019', '16/02/2023', 'cited'], BF: ['21/03/2018', '27/05/2019', 'not_cited'], BI: ['02/07/2018', '17/06/2021', 'cited'],
  BJ: ['07/07/2019', null, 'not_cited'], CV: ['21/03/2018', '13/11/2020', 'not_cited'], CM: ['21/03/2018', '31/01/2020', 'cited'],
  KM: ['21/03/2018', '11/02/2023', 'not_cited'], CI: ['21/03/2018', '13/11/2018', 'not_cited'], DJ: ['21/03/2018', '05/02/2019', 'not_cited'],
  SZ: ['21/03/2018', '21/06/2018', 'cited'], GA: ['21/03/2018', '02/07/2019', 'not_cited'], GM: ['21/03/2018', '11/04/2019', 'cited'],
  GH: ['21/03/2018', '07/05/2018', 'cited'], GN: ['21/03/2018', '31/07/2018', 'not_cited'], GQ: ['21/03/2018', '28/06/2019', 'not_cited'],
  GW: ['08/02/2019', '08/08/2022', 'not_cited'], KE: ['21/03/2018', '06/05/2018', 'cited'], LS: ['02/07/2018', '20/10/2020', 'cited'],
  LY: ['21/03/2018', null, 'not_cited'], LR: ['21/03/2018', '04/09/2024', 'not_cited'], MG: ['21/03/2018', '18/04/2025', 'not_cited'],
  MW: ['21/03/2018', '01/11/2020', 'cited'], ML: ['21/03/2018', '11/01/2019', 'not_cited'], MA: ['21/03/2018', '24/02/2022', 'cited'],
  MU: ['21/03/2018', '30/09/2019', 'cited'], MR: ['21/03/2018', '31/01/2019', 'not_cited'], MZ: ['21/03/2018', '20/06/2023', 'not_cited'],
  NA: ['02/07/2018', '25/01/2019', 'cited'], NE: ['21/03/2018', '28/05/2018', 'not_cited'], NG: ['07/07/2019', '03/12/2020', 'not_cited'],
  UG: ['21/03/2018', '20/11/2018', 'cited'], EH: ['21/03/2018', '27/04/2019', 'not_cited'], RW: ['21/03/2018', '25/05/2018', 'cited'],
  CF: ['21/03/2018', '09/04/2020', 'not_cited'], CG: ['21/03/2018', '07/02/2019', 'not_cited'], CD: ['21/03/2018', '28/01/2022', 'not_cited'],
  ST: ['21/03/2018', '28/05/2019', 'not_cited'], SC: ['21/03/2018', '08/07/2021', 'cited'], SL: ['02/07/2018', '19/04/2019', 'not_cited'],
  SO: ['21/03/2018', null, 'not_cited'], SD: ['21/03/2018', null, 'not_cited'], SS: ['21/03/2018', null, 'divergence'],
  SN: ['21/03/2018', '12/03/2019', 'not_cited'], TZ: ['21/03/2018', '17/01/2022', 'cited'], TD: ['21/03/2018', '29/06/2018', 'not_cited'],
  TG: ['21/03/2018', '09/01/2019', 'not_cited'], TN: ['21/03/2018', '07/09/2020', 'cited'], ZM: ['10/02/2019', '28/01/2021', 'cited'],
  ZW: ['21/03/2018', '25/04/2019', 'not_cited'], EG: ['21/03/2018', '27/02/2019', 'cited'], ER: [null, null, 'not_cited'],
  ET: ['21/03/2018', '23/03/2019', 'cited'],
};
// The notes of the document, per country (French: an administrator edits them).
const NOTES = {
  DZ: 'Sortie de la liste grise du GAFI le 19/06/2026. Retrait de la liste UE annoncé le 07/12/2026, entrée en vigueur non confirmée : pour un contrôle soumis au droit de l’UE, conserver le statut du règlement en vigueur jusqu’à la date d’effet.',
  NA: 'Sortie de la liste grise du GAFI le 19/06/2026.',
  BG: 'Sortie de la liste grise du GAFI le 30/10/2026.',
  CI: 'Sortie de la liste grise du GAFI le 30/10/2026.',
  CD: 'Sortie de la liste grise du GAFI le 30/10/2026.',
  MC: 'Sortie de la liste grise du GAFI le 30/10/2026.',
  MR: 'A ratifié la convention GZALE mais a gelé sa participation au programme.',
  SS: 'Cité dans la liste opérationnelle des Douanes (ZLECAf), mais ratification non renseignée dans le registre UA du 22/05/2026 : décalage à résoudre avant tout traitement automatique.',
  ER: 'ZLECAf : signature non renseignée dans le registre UA.',
  EH: 'Dénomination UA : RASD.',
  GB: 'Ne pas traiter comme membre de l’UE après le Brexit ; un régime britannique unilatéral éventuel est distinct d’un accord de libre-échange.',
};
// Names the browser's own list does not give as the document does.
const NAMES = { EH: { nameFr: 'RASD (dénomination UA)', nameEn: 'SADR (AU name)', nameAr: 'الجمهورية العربية الصحراوية الديمقراطية (تسمية الاتحاد الإفريقي)' } };

const SOURCE = 'Pays à risque et accords commerciaux de l’Algérie, état au 14/12/2026 (GAFI R1–R3, UE R4–R5, Douanes et Commerce R6–R13)';

/** The register's starting state: every country the document names. */
export function seedCountries() {
  const isos = new Set([...EU_MEMBERS, ...GZALE, ...BILATERAL, ...Object.keys(FATF_CALL), ...FATF_GREY, ...Object.keys(EU_LIST), ...EU_ADDITION, ...Object.keys(ZLECAF), ...Object.keys(NOTES)]);
  return [...isos].sort().map((iso) => {
    const zlecaf = ZLECAF[iso];
    return {
      iso,
      ...(NAMES[iso] ?? {}),
      fatf: FATF_CALL[iso] ? 'call_action' : FATF_GREY.includes(iso) ? 'grey' : 'none',
      fatfMeasure: FATF_CALL[iso] ?? null,
      euListed: Boolean(EU_LIST[iso]),
      euSection: EU_LIST[iso] ?? null,
      euChange: EU_REMOVAL.includes(iso) ? 'removal' : EU_ADDITION.includes(iso) ? 'addition' : 'none',
      euAgreement: EU_MEMBERS.includes(iso),
      gzale: GZALE.includes(iso),
      bilateral: BILATERAL.includes(iso),
      zlecafSigned: zlecaf?.[0] ? new Date(`${D(zlecaf[0])}T00:00:00.000Z`) : null,
      zlecafRatified: zlecaf?.[1] ? new Date(`${D(zlecaf[1])}T00:00:00.000Z`) : null,
      zlecafDgd: zlecaf?.[2] ?? null,
      note: NOTES[iso] ?? null,
      source: SOURCE,
      verifiedAt: new Date('2026-12-14T00:00:00.000Z'),
    };
  });
}
