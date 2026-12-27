import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import {
  addShareholder,
  businessModels,
  cancelIssue,
  capTable,
  capTableCsv,
  createScenario,
  deleteScenario,
  issueShares,
  saveValueProposition,
  scenarioCsv,
  setCapital,
  simulateIssue,
  testPrice,
  updateScenario,
  validateScenario,
  valueProposition,
} from '../services/finStartupModel.service.js';

// Lot S (2026-12-07). The value proposition and the business model belong to the validation workshop
// (PUB-03, PUB-04): read by every member, written by those who carry the project. The shareholders'
// register is a funding matter: read by those who read the figures, kept by the owner and the finance manager.
const read = (req) => resolveOrganization(prisma, req, 'validation.read');
const write = (req) => resolveOrganization(prisma, req, 'validation.write');
const capRead = (req) => resolveOrganization(prisma, req, 'captable.read');
const capWrite = (req) => resolveOrganization(prisma, req, 'captable.write');

const sendCsv = (res, name, body) => {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.send(body);
};

export const getProposition = async (req, res) => res.json(await valueProposition(prisma, await read(req)));
export const postProposition = async (req, res) => res.status(201).json({ proposition: await saveValueProposition(prisma, await write(req), req.body) });

export const getModels = async (req, res) => res.json(await businessModels(prisma, await read(req)));
export const postModel = async (req, res) => res.status(201).json({ scenario: await createScenario(prisma, await write(req), req.body) });
export const putModel = async (req, res) => res.json({ scenario: await updateScenario(prisma, await write(req), req.params.id, req.body) });
export const postModelValidation = async (req, res) => res.json({ scenario: await validateScenario(prisma, await resolveOrganization(prisma, req, 'validation.approve'), req.params.id) });
export const removeModel = async (req, res) => res.json(await deleteScenario(prisma, await write(req), req.params.id));
export const postTestPrice = async (req, res) => res.json(await testPrice(prisma, await read(req), req.params.id, req.body));
export const getModelCsv = async (req, res) => sendCsv(res, 'modele-economique', await scenarioCsv(prisma, await read(req), req.params.id));

export const getCapTable = async (req, res) => res.json(await capTable(prisma, await capRead(req)));
export const putCapital = async (req, res) => res.json(await setCapital(prisma, await capWrite(req), req.body));
export const postShareholder = async (req, res) => res.status(201).json(await addShareholder(prisma, await capWrite(req), req.body));
export const postShareIssue = async (req, res) => res.status(201).json(await issueShares(prisma, await capWrite(req), req.body));
export const postCancelIssue = async (req, res) => res.json(await cancelIssue(prisma, await capWrite(req), req.params.id, req.body.motif));
export const postSimulateIssue = async (req, res) => res.json(await simulateIssue(prisma, await capRead(req), req.body));
export const getCapTableCsv = async (req, res) => sendCsv(res, 'registre-associes', await capTableCsv(prisma, await capRead(req)));
