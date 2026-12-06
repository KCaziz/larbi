// R35 (2026-12-06): who publishes FINCLUDIA, in ONE place. The legal notice, the privacy policy and the
// terms read it. A field left empty is simply not shown (never « [à compléter] » to the public): fill
// these with the company's real details (registre du commerce, NIF, NIS, address, director of the
// publication, host) before opening to the public.
export const LEGAL_IDENTITY = {
  brand: 'FINCLUDIA',
  site: 'fincludia.com',
  email: 'contact@fincludia.com',
  companyName: '',
  legalForm: '',
  capital: '',
  address: '',
  rc: '', // Registre du commerce
  nif: '', // Numéro d'identification fiscale
  nis: '', // Numéro d'identification statistique
  director: '', // Directeur de la publication
  host: { name: '', address: '', site: '' },
};

// The date the texts below were last changed, shown at the top of each page.
export const LEGAL_UPDATED = '2026-12-06';
