import { HttpError } from '../utils/httpError.js';
import { journeyOf } from '../constants/finPublicJourneys.js';

// R22-03 (2026-12-08): the start guide of the organisation's public — its
// stages (tab 09_PARCOURS), those ticked as done, and how far it has gone.
// An organisation without a journey (no public, or the Start-uppeur, whose
// home is its creation path) has none: `etapes` is empty.

export async function businessJourney(prisma, { business }) {
  const row = await prisma.finBusiness.findUnique({ where: { id: business.id }, select: { publicKey: true, journeySteps: true } });
  const steps = journeyOf(row.publicKey) ?? [];
  const ticked = Array.isArray(row.journeySteps) ? row.journeySteps : [];
  const etapes = steps.map((step) => ({ key: step.key, tab: step.tab, done: ticked.includes(step.key) }));
  const faites = etapes.filter((step) => step.done).length;
  return { public: row.publicKey, etapes, faites, total: etapes.length, termine: etapes.length > 0 && faites === etapes.length };
}

export async function tickJourneyStep(prisma, ctx, key, done) {
  const row = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { publicKey: true, journeySteps: true } });
  if (!(journeyOf(row.publicKey) ?? []).some((step) => step.key === key)) throw new HttpError(404, 'Not found');
  const ticked = new Set(Array.isArray(row.journeySteps) ? row.journeySteps : []);
  if (done) ticked.add(key);
  else ticked.delete(key);
  await prisma.finBusiness.update({ where: { id: ctx.business.id }, data: { journeySteps: [...ticked] } });
  return businessJourney(prisma, ctx);
}
