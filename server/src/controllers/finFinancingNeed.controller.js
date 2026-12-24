import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { financingNeed } from '../services/finFinancingNeed.service.js';

// test.txt E5 (2026-12-22): nothing is stored; read by the members who read the finances.
export const getFinancingNeed = async (req, res) => {
  const ctx = await resolveOrganization(prisma, req, 'financingneed.read');
  const pick = (key) => (typeof req.query[key] === 'string' ? req.query[key].slice(0, 20) : undefined);
  res.json(await financingNeed(prisma, ctx, { need: pick('besoin'), mois: pick('mois'), marge: pick('marge'), croissance: pick('croissance'), taux: pick('taux'), valorisation: pick('valorisation'), apport: pick('apport'), subvention: pick('subvention'), subventionObtenue: pick('subventionObtenue'), garantie: pick('garantie') }));
};
