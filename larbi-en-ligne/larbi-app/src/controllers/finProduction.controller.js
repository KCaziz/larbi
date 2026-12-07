import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { closeWorkOrderSchema, simulationQuerySchemas, workOrderStepSchema } from '../validation/finProduction.schemas.js';
import { capacityCsv, createDowntime, createProject, setCapacityPlan, setEnergyReading, setQualityCost, steeringOverview, steeringSimulation, updateProject } from '../services/finProductionSteer.service.js';
import { HttpError } from '../utils/httpError.js';
import { createBom, createSite, createWorkOrder, moveWorkOrder, productionOverview, recordConsumption, recordQualityCheck, updateSite, validateBom } from '../services/finProduction.service.js';

// Lot P (2026-12-06): the PMI's production (public_cible, ECR-0110 to ECR-0115, ECR-0234/0235/0239).
const resolve = (req, action) => resolveOrganization(prisma, req, action);

export async function getProduction(req, res) {
  res.json(await productionOverview(prisma, await resolve(req, 'production.read')));
}

export async function postSite(req, res) {
  res.status(201).json({ site: await createSite(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function putSite(req, res) {
  res.json({ site: await updateSite(prisma, await resolve(req, 'production.write'), req.params.id, req.body) });
}

export async function postBom(req, res) {
  res.status(201).json({ nomenclature: await createBom(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function postBomValidation(req, res) {
  res.json({ nomenclature: await validateBom(prisma, await resolve(req, 'production.write'), req.params.id) });
}

export async function postWorkOrder(req, res) {
  res.status(201).json({ ordre: await createWorkOrder(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function postWorkOrderStep(req, res) {
  const step = req.params.step;
  const parsed = (step === 'clore' ? closeWorkOrderSchema : workOrderStepSchema).safeParse(req.body ?? {});
  if (!parsed.success) throw new HttpError(422, 'Invalid body', { reason: step === 'clore' ? 'closeNeedsQuantityAndProof' : 'invalidBody', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  res.json({ ordre: await moveWorkOrder(prisma, await resolve(req, 'production.write'), req.params.id, step, parsed.data) });
}

export async function postConsumption(req, res) {
  res.status(201).json({ mouvement: await recordConsumption(prisma, await resolve(req, 'production.write'), req.params.id, req.body) });
}

export async function postQualityCheck(req, res) {
  res.status(201).json({ controle: await recordQualityCheck(prisma, await resolve(req, 'production.write'), req.params.id, req.body) });
}

// ---- Lot P, 2nd part (2026-12-06): steering ----

export async function getSteering(req, res) {
  res.json(await steeringOverview(prisma, await resolve(req, 'production.read'), req.query));
}

export async function getSimulation(req, res) {
  const schema = simulationQuerySchemas[req.params.kind];
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, 'Invalid query', { reason: 'invalidQuery', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  res.json(await steeringSimulation(prisma, await resolve(req, 'production.read'), req.params.kind, parsed.data));
}

export async function getCapacityCsv(req, res) {
  const csv = await capacityCsv(prisma, await resolve(req, 'production.read'), req.query);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="capacite-${req.query.mois ?? 'mois'}.csv"`);
  res.send(csv);
}

export async function postDowntime(req, res) {
  res.status(201).json({ arret: await createDowntime(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function putCapacityPlan(req, res) {
  res.json({ capacite: await setCapacityPlan(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function putQualityCost(req, res) {
  res.json({ nonQualite: await setQualityCost(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function putEnergyReading(req, res) {
  res.json({ releve: await setEnergyReading(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function postCapexProject(req, res) {
  res.status(201).json({ projet: await createProject(prisma, await resolve(req, 'production.write'), req.body) });
}

export async function putCapexProject(req, res) {
  res.json({ projet: await updateProject(prisma, await resolve(req, 'production.write'), req.params.id, req.body) });
}
