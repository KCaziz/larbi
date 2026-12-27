import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { carrierProofFieldsSchema, insuranceFieldsSchema } from '../validation/finBusiness.schemas.js';
import { fields, withOptionalFile } from '../utils/optionalUpload.js';
import { listDisputes, openDispute, updateDispute } from '../services/finTradeDispute.service.js';
import { createBankItem, listBankItems, updateBankItem } from '../services/finTradeBank.service.js';
import {
  addInsurance,
  addMilestone,
  addProof,
  adminHandleQuote,
  adminListCovers,
  adminListQuotes,
  adminSaveCover,
  carrierProofFile,
  compareCovers,
  deleteInsurance,
  insuranceFile,
  inviteCarrier,
  listCarriers,
  listCovers,
  listInsurances,
  listQuotes,
  openCarrier,
  requestQuote,
  revokeCarrier,
  updateInsurance,
} from '../services/finTradePartners.service.js';

// test.txt F3 (2026-12-22): the carriers' and the insurers' light functions (services/finTradePartners.service.js).
const org = (req, action) => resolveOrganization(prisma, req, action);

// ---- F3b the policy of an operation ----
export const getInsurances = async (req, res) => res.json({ assurances: await listInsurances(prisma, await org(req, 'trade.read'), req.params.id) });
export const postInsurance = async (req, res) =>
  res.status(201).json({
    assurance: await withOptionalFile(
      req,
      async () => ({ ctx: await org(req, 'trade.write'), body: fields(insuranceFieldsSchema, req.body) }),
      ({ ctx, body }, stored, sha256) => addInsurance(prisma, ctx, req.params.id, body, stored, sha256),
    ),
  });
export const putInsurance = async (req, res) => res.json({ assurance: await updateInsurance(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub, req.body) });
export const removeInsurance = async (req, res) => {
  await deleteInsurance(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub);
  res.status(204).end();
};
export async function getInsuranceFile(req, res) {
  sendStoredMedia(res, await insuranceFile(prisma, await org(req, 'trade.read'), req.params.id, req.params.sub));
}

// ---- F3c the catalogue, the comparator, the quotes ----
export const getCovers = async (req, res) => {
  await org(req, 'trade.read');
  res.json(await listCovers(prisma));
};
export const postCoverCompare = async (req, res) => {
  await org(req, 'trade.read');
  res.json(await compareCovers(prisma, req.body));
};
export const getQuotes = async (req, res) => res.json({ devis: await listQuotes(prisma, await org(req, 'trade.read')) });
export const postQuote = async (req, res) => res.status(201).json({ devis: await requestQuote(prisma, await org(req, 'trade.write'), req.body) });
export const getAdminCovers = async (req, res) => res.json({ couvertures: await adminListCovers(prisma) });
export const postAdminCover = async (req, res) => res.status(201).json({ couverture: await adminSaveCover(prisma, req.body) });
export const putAdminCover = async (req, res) => res.json({ couverture: await adminSaveCover(prisma, req.body, req.params.id) });
export const getAdminQuotes = async (req, res) => res.json({ devis: await adminListQuotes(prisma) });
export const postAdminQuoteHandled = async (req, res) => res.json({ devis: await adminHandleQuote(prisma, req.params.id) });

// ---- F3a the carriers of an operation ----
export const getCarriers = async (req, res) => res.json({ transporteurs: await listCarriers(prisma, await org(req, 'trade.read'), req.params.id) });
export const postCarrier = async (req, res) => res.status(201).json(await inviteCarrier(prisma, await org(req, 'trade.write'), req.params.id, req.body));
export const deleteCarrier = async (req, res) => {
  await revokeCarrier(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub);
  res.status(204).end();
};
export async function getCarrierProof(req, res) {
  sendStoredMedia(res, await carrierProofFile(prisma, await org(req, 'trade.read'), req.params.id, req.params.sub, req.params.event));
}
// The carrier's side: no account, the link's secret only.
export const getCarrierPage = async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json(await openCarrier(prisma, req.params.secret));
};
export const postCarrierMilestone = async (req, res) => res.json(await addMilestone(prisma, req.params.secret, req.body));
export const postCarrierProof = async (req, res) =>
  res.json(
    await withOptionalFile(
      req,
      async () => {
        if (!req.file) throw new HttpError(422, 'A file is required', { reason: 'fileRequired' });
        return fields(carrierProofFieldsSchema, req.body);
      },
      (body, stored, sha256) => addProof(prisma, req.params.secret, body, stored, sha256),
    ),
  );

// TST-00250 (2026-12-24): the dispute dossier of an operation.
export const getDisputes = async (req, res) => res.json(await listDisputes(prisma, await org(req, 'trade.read'), req.params.id));
export const postDispute = async (req, res) => res.status(201).json({ litige: await openDispute(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const putDispute = async (req, res) => res.json({ litige: await updateDispute(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub, req.body) });
// TST-00198, TST-00199: the bank file of an international operation.
export const getBankItems = async (req, res) => res.json(await listBankItems(prisma, await org(req, 'trade.read'), req.params.id));
export const postBankItem = async (req, res) => res.status(201).json({ element: await createBankItem(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const putBankItem = async (req, res) => res.json({ element: await updateBankItem(prisma, await org(req, 'trade.write'), req.params.id, req.params.sub, req.body) });
