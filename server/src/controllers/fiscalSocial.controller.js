import { fiscalSocialOverview, fiscalSocialRules, simulateCasnos, simulateCnas, simulateIfu } from '../services/finFiscalSocial.service.js';

// Simulateurs IFU, CNAS et CASNOS (2026-12-12). Calcul seul : rien n'est lu
// de la personne, rien n'est écrit. La réponse dépend de ce qui a été saisi,
// elle n'est donc jamais mise en cache.
const noStore = (res) => res.set('Cache-Control', 'no-store');
const SIMULATE = { ifu: simulateIfu, cnas: simulateCnas, casnos: simulateCasnos };

export async function getFiscalSocial(req, res) {
  noStore(res);
  res.json(await fiscalSocialOverview());
}

export async function postFiscalSocial(req, res) {
  noStore(res);
  const rules = await fiscalSocialRules();
  res.json(SIMULATE[req.params.kind](req.body, rules));
}
