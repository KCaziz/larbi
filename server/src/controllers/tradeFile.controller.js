import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import * as base from '../services/tradeBase.service.js';
import * as money from '../services/tradeMoney.service.js';
import * as commit from '../services/tradeCommit.service.js';
import * as closing from '../services/tradeClose.service.js';
import { addClock, addMember, closeClock, getFile, moveAxis, qualifiedOperation, qualifyFile, removeMember, updateTask } from '../services/tradeFile.service.js';
import { setTimelineStep } from '../services/tradeTimeline.service.js';

// plan.txt lot L0 (2026-12-24): the international-trade file of an operation.
const org = (req, action) => resolveOrganization(prisma, req, action);

export const getTradeFile = async (req, res) => res.json(await getFile(prisma, await org(req, 'trade.read'), req.params.id));
export const postQualify = async (req, res) => res.json(await qualifyFile(prisma, await org(req, 'trade.write'), req.params.id, req.body));
export const postMove = async (req, res) => res.json({ axe: await moveAxis(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const putTask = async (req, res) => res.json({ tache: await updateTask(prisma, await org(req, 'trade.write'), req.params.id, req.params.code, req.body) });
export const postMember = async (req, res) => res.status(201).json({ membre: await addMember(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const deleteMember = async (req, res) => res.json(await removeMember(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub));
export const postClock = async (req, res) => res.status(201).json({ echeance: await addClock(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const postCloseClock = async (req, res) => res.json({ echeance: await closeClock(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub) });
// R61-22: one activity of the sheet « Chronogrammes ».
export const putTimelineStep = async (req, res) => {
  const ctx = await org(req, 'trade.write');
  const operation = await qualifiedOperation(prisma, ctx, req.params.id);
  res.json({ activite: await setTimelineStep(prisma, ctx, operation, req.params.activity, req.body) });
};

// plan.txt lot L1 (2026-12-24): the common base of the file.
export const getSignatories = async (req, res) => res.json(await base.listSignatories(prisma, await org(req, 'trade.read')));
export const postSignatory = async (req, res) => res.status(201).json({ signataire: await base.addSignatory(prisma, await org(req, 'trade.write'), req.body) });
export const postRevokeSignatory = async (req, res) => res.json({ signataire: await base.revokeSignatory(prisma, await org(req, 'trade.write'), req.params.id) });
export const postFileSignatory = async (req, res) => res.json({ signataire: await base.setSignatory(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const getBankAccounts = async (req, res) => res.json(await base.listBankAccounts(prisma, await org(req, 'trade.read'), req.params.id));
export const postBankAccount = async (req, res) => res.status(201).json({ compte: await base.addBankAccount(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const postVerifyAccount = async (req, res) => res.json({ compte: await base.verifyBankAccount(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub, req.body) });
export const postContract = async (req, res) => res.status(201).json({ contrat: await base.addContract(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const putContract = async (req, res) => res.json({ contrat: await base.updateContract(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub, req.body) });
export const postValidateContract = async (req, res) => res.json({ contrat: await base.validateContract(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub) });
export const postScreening = async (req, res) => res.status(201).json({ filtrage: await base.addScreening(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const postScreenCountries = async (req, res) => res.status(201).json({ filtrages: await base.screenCountries(prisma, await org(req, 'trade.write'), req.params.id) });
export const postDecideScreening = async (req, res) => res.json({ filtrage: await base.decideScreening(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub, req.body) });
export const postTax = async (req, res) => res.json({ taxe: await base.computeTax(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const postTaxDeclare = async (req, res) => res.json({ taxe: await base.declareTax(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const postTaxPay = async (req, res) => res.json({ taxe: await base.payTax(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const postCapacity = async (req, res) => res.status(201).json({ capacite: await base.checkCapacity(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const getTradeBoard = async (req, res) => res.json(await base.tradeBoard(prisma, await org(req, 'trade.read')));

// plan.txt lot L2 (2026-12-24): orders, flows, bank messages, credits and collections, covers, guarantees.
const w = (req) => org(req, 'trade.write');
const P = (req) => [req.params.id, req.params.sub];
export const postOrder = async (req, res) => res.status(201).json({ ordre: await money.addOrder(prisma, await w(req), req.params.id, req.body) });
export const postOrderSign = async (req, res) => res.json({ ordre: await money.signOrder(prisma, await w(req), ...P(req), req.body) });
export const postOrderSend = async (req, res) => res.json({ ordre: await money.sendOrder(prisma, await w(req), ...P(req)) });
export const postOrderCancel = async (req, res) => res.json({ ordre: await money.cancelOrder(prisma, await w(req), ...P(req), req.body) });
export const postFlow = async (req, res) => {
  const out = await money.addFlow(prisma, await w(req), req.params.id, req.body);
  res.status(out.doublon ? 200 : 201).json(out);
};
export const postAllocation = async (req, res) => {
  const out = await money.allocateFlow(prisma, await w(req), ...P(req), req.body);
  res.status(out.doublon ? 200 : 201).json(out);
};
export const postMessage = async (req, res) => {
  const out = await money.importMessage(prisma, await w(req), req.params.id, req.body);
  res.status(out.doublon ? 200 : 201).json(out);
};
export const postInstrument = async (req, res) => res.status(201).json({ instrument: await commit.addInstrument(prisma, await w(req), req.params.id, req.body) });
export const postInstrumentRequest = async (req, res) => res.json({ instrument: await commit.requestInstrument(prisma, await w(req), ...P(req)) });
export const postInstrumentIssue = async (req, res) => res.json({ instrument: await commit.issueInstrument(prisma, await w(req), ...P(req), req.body) });
export const postInstrumentConfirm = async (req, res) => res.json({ instrument: await commit.confirmInstrument(prisma, await w(req), ...P(req), req.body) });
export const postAmendment = async (req, res) => res.status(201).json({ instrument: await commit.proposeAmendment(prisma, await w(req), ...P(req), req.body) });
export const postAmendmentDecision = async (req, res) => res.json({ instrument: await commit.decideAmendment(prisma, await w(req), ...P(req), req.body) });
export const postPresentation = async (req, res) => res.status(201).json({ instrument: await commit.addPresentation(prisma, await w(req), ...P(req), req.body) });
export const postPresentationDecision = async (req, res) => res.json({ instrument: await commit.decidePresentation(prisma, await w(req), ...P(req), req.body) });
export const postReserveDecision = async (req, res) => res.json({ instrument: await commit.decideReserve(prisma, await w(req), ...P(req), req.body) });
export const postBill = async (req, res) => res.status(201).json({ instrument: await commit.addBill(prisma, await w(req), ...P(req), req.body) });
export const postBillFate = async (req, res) => res.json({ instrument: await commit.settleBill(prisma, await w(req), ...P(req), req.body) });
export const postInstrumentClose = async (req, res) => res.json({ instrument: await commit.closeInstrument(prisma, await w(req), ...P(req), req.body) });
export const postSecurity = async (req, res) => res.status(201).json({ couverture: await commit.addSecurity(prisma, await w(req), req.params.id, req.body) });
export const postSecurityRelease = async (req, res) => res.json({ couverture: await commit.releaseSecurity(prisma, await w(req), ...P(req), req.body) });
export const postGuarantee = async (req, res) => res.status(201).json({ garantie: await commit.addGuarantee(prisma, await w(req), req.params.id, req.body) });
export const postGuaranteeRequest = async (req, res) => res.json({ garantie: await commit.requestGuarantee(prisma, await w(req), ...P(req)) });
export const postGuaranteeAct = async (req, res) => res.json({ garantie: await commit.addGuaranteeAct(prisma, await w(req), ...P(req), req.body) });
export const postCall = async (req, res) => res.status(201).json({ garantie: await commit.addCall(prisma, await w(req), ...P(req), req.body) });
export const postCallDecision = async (req, res) => res.json({ garantie: await commit.decideCall(prisma, await w(req), ...P(req), req.body) });

// plan.txt lot L3 (2026-12-24): incidents, the audit of the clearance, the repatriation limits, the 17 indicators.
export const postIncident = async (req, res) => res.status(201).json({ incident: await closing.addIncident(prisma, await w(req), req.params.id, req.body) });
export const postIncidentRegularise = async (req, res) => res.json({ incident: await closing.regulariseIncident(prisma, await w(req), ...P(req), req.body) });
export const postIncidentClose = async (req, res) => res.json({ incident: await closing.closeIncident(prisma, await w(req), ...P(req)) });
export const postClearanceAudit = async (req, res) => res.json({ cloture: await closing.auditClearance(prisma, await w(req), req.params.id, req.body) });
export const postRepatriation = async (req, res) => res.status(201).json({ echeance: await closing.addRepatriation(prisma, await w(req), req.params.id, req.body) });
export const getTradeKpis = async (req, res) => res.json(await closing.tradeKpis(prisma, await org(req, 'trade.read')));

// Mise en service: withholdings of an import of services.
export const postWithholding = async (req, res) => res.status(201).json({ retenue: await money.addWithholding(prisma, await w(req), req.params.id, req.body) });
export const postWithholdingJustify = async (req, res) => res.json({ retenue: await money.justifyWithholding(prisma, await w(req), req.params.id, req.params.sub, req.body) });
export const deleteWithholding = async (req, res) => res.json(await money.removeWithholding(prisma, await w(req), req.params.id, req.params.sub));
