import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { countryIsoSchema } from '../validation/tradeCountries.schemas.js';
import { countryHistory, deleteCountry, listCountries, saveCountry, saveLists } from '../services/tradeCountries.service.js';

// R45-A: the register of countries — public reading, administrator writing.
const isoOf = (req) => {
  const parsed = countryIsoSchema.safeParse(String(req.params.iso ?? '').toUpperCase());
  if (!parsed.success) throw new HttpError(404, 'Not found');
  return parsed.data;
};

export async function getCountries(req, res) {
  res.json(await listCountries(prisma));
}

export async function putCountry(req, res) {
  res.json({ pays: await saveCountry(prisma, isoOf(req), req.body, req.user.id) });
}

export async function removeCountry(req, res) {
  const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim().slice(0, 300) : null;
  await deleteCountry(prisma, isoOf(req), decision, req.user.id);
  res.status(204).end();
}

export async function getCountryHistory(req, res) {
  res.json({ historique: await countryHistory(prisma, isoOf(req)) });
}

export async function putLists(req, res) {
  res.json({ listes: await saveLists(prisma, req.body) });
}
