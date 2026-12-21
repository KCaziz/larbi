import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { discardTemp, ingestUpload, pathForKey, removeStored } from '../services/storage.service.js';
import {
  answerInvitation,
  answerPieceWithFile,
  attachEngagementLetter,
  cancelInvitation,
  depositPiece,
  firmClientVault,
  firmInvitations,
  firmMessage,
  firmPieceFile,
  firmThread,
  firmVaultFile,
  invitationsFor,
  inviteClient,
  orgMessage,
  orgThread,
  ownPieceFile,
} from '../services/finFirmDossier.service.js';
import { linkProof } from '../services/finFirmProof.service.js';
import { entryDiagnostic } from '../services/finFirmDiagnostic.service.js';
import { endEngagement, firmHandovers, organisationHandover, organisationHandovers } from '../services/finFirmHandover.service.js';
import { addClosingProof, closingProofFile } from '../services/finClosing.service.js';
import { firmMember, mandateFor } from '../services/finAccountingFirm.service.js';
import { closingProofFieldsSchema, firmDepositFieldsSchema, firmPieceFileFieldsSchema } from '../validation/finBusiness.schemas.js';

// 2026-12-20 — the firm receives its clients' files (services/finFirmDossier.service.js).

const org = (req, action) => resolveOrganization(prisma, req, action);

// The multipart text fields, checked like a JSON body (422 with the same shape as validateBody).
function fields(schema, body) {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) throw new HttpError(422, 'Validation failed', { reason: 'validation', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  return parsed.data;
}

/**
 * The file of the request, stored like a file of the vault: content sniffed (PDF or image only), size capped by
 * ingestUpload, its sha256 computed. `work` receives (stored, sha256); if it fails, the stored file is removed.
 */
async function withStoredFile(req, before, work) {
  let ready;
  try {
    if (!req.file) throw new HttpError(422, 'A file is required', { reason: 'fileRequired' });
    ready = await before();
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  const stored = await ingestUpload(req.file, ['image', 'document']);
  const sha256 = createHash('sha256').update(await readFile(pathForKey(stored.storageKey))).digest('hex');
  try {
    return await work(ready, stored, sha256);
  } catch (err) {
    await removeStored([stored.storageKey]);
    throw err;
  }
}

// ---- the organisation ----
export const postOrgPieceFile = async (req, res) =>
  res.status(201).json({
    piece: await withStoredFile(
      req,
      async () => ({ ctx: await org(req, 'documents.write'), body: fields(firmPieceFileFieldsSchema, req.body) }),
      ({ ctx, body }, stored, sha256) => answerPieceWithFile(prisma, ctx, req.params.id, body, stored, sha256),
    ),
  });

export const postOrgDeposit = async (req, res) =>
  res.status(201).json({
    piece: await withStoredFile(
      req,
      async () => ({ ctx: await org(req, 'documents.write'), body: fields(firmDepositFieldsSchema, req.body) }),
      ({ ctx, body }, stored, sha256) => depositPiece(prisma, ctx, req.params.id, body, stored, sha256),
    ),
  });

export const postOrgEngagementLetter = async (req, res) =>
  res.status(201).json({
    mandat: await withStoredFile(
      req,
      async () => org(req, 'mandates.manage'),
      (ctx, stored, sha256) => attachEngagementLetter(prisma, ctx, req.params.id, stored, sha256),
    ),
  });

export async function getOrgPieceFile(req, res) {
  sendStoredMedia(res, await ownPieceFile(prisma, await org(req, 'vault.read'), req.params.id));
}
export const getOrgThread = async (req, res) => res.json(await orgThread(prisma, await org(req, 'org.read'), req.params.id));
export const postOrgMessage = async (req, res) => res.status(201).json({ message: await orgMessage(prisma, await org(req, 'documents.write'), req.params.id, req.body) });
export const getMyFirmInvitations = async (req, res) => res.json({ invitations: await invitationsFor(prisma, req.user) });
export const postFirmInvitationAnswer = async (req, res) => res.json({ invitation: await answerInvitation(prisma, await org(req, 'mandates.manage'), req.user, req.params.id, req.params.step, req.body) });

// ---- the firm ----
const space = (req) => req.params.id;
export async function getFirmPieceFile(req, res) {
  sendStoredMedia(res, await firmPieceFile(prisma, req.user, space(req), req.params.sub));
}
export const getFirmClientVault = async (req, res) => res.json({ documents: await firmClientVault(prisma, req.user, space(req), req.params.sub) });
export async function getFirmVaultFile(req, res) {
  sendStoredMedia(res, await firmVaultFile(prisma, req.user, space(req), req.params.sub, req.params.doc));
}
export const getFirmThread = async (req, res) => res.json(await firmThread(prisma, req.user, space(req), req.params.sub));
export const postFirmMessage = async (req, res) => res.status(201).json({ message: await firmMessage(prisma, req.user, space(req), req.params.sub, req.body) });
export const getFirmInvitations = async (req, res) => res.json({ invitations: await firmInvitations(prisma, req.user, space(req)) });
export const postFirmInvitation = async (req, res) => res.status(201).json({ invitation: await inviteClient(prisma, req.user, space(req), req.body) });
export const deleteFirmInvitation = async (req, res) => res.json({ invitation: await cancelInvitation(prisma, req.user, space(req), req.params.sub) });

// C11: the end of an engagement.
export const postEndEngagement = async (req, res) => res.status(201).json(await endEngagement(prisma, req.user, req.params.id, req.params.sub, req.body));
export const getFirmHandovers = async (req, res) => res.json({ remises: await firmHandovers(prisma, req.user, req.params.id) });
export const getOrgHandovers = async (req, res) => res.json({ remises: await organisationHandovers(prisma, await org(req, 'mandates.manage')) });
export async function getOrgHandover(req, res) {
  const answer = await organisationHandover(prisma, await org(req, 'mandates.manage'), req.params.id);
  res.set('Content-Disposition', `attachment; filename="remise-dossier-${answer.remise.id}.json"`);
  res.json(answer);
}

// C12: the proofs of a closing, as files.
export const postOrgClosingProof = async (req, res) =>
  res.status(201).json({
    preuve: await withStoredFile(
      req,
      async () => {
        const ctx = await org(req, 'ledger.write');
        return { ctx, body: fields(closingProofFieldsSchema, req.body) };
      },
      ({ ctx, body }, stored, sha256) => addClosingProof(prisma, { business: ctx.business, year: Number(req.params.year), kind: body.kind, label: body.label, stored, sha256, actor: { actorId: ctx.member.userId, actorKind: 'org' } }),
    ),
  });
export async function getOrgClosingProof(req, res) {
  const ctx = await org(req, 'ledger.read');
  sendStoredMedia(res, await closingProofFile(prisma, ctx.business.id, req.params.proof));
}
// The firm: only with a mandate that covers the filing, and never the auditor.
async function firmProofContext(req, scope) {
  const member = await firmMember(prisma, req.user, req.params.id);
  if (!member) throw new HttpError(404, 'Not found');
  if (member.role === 'auditor' && scope === 'filing') throw new HttpError(403, 'The auditor reads only', { reason: 'roleForbidden', role: 'auditor' });
  const mandate = await mandateFor(prisma, member, req.params.sub, scope === 'filing' ? 'filing' : 'finance');
  return { member, mandate };
}
export const postFirmClosingProof = async (req, res) =>
  res.status(201).json({
    preuve: await withStoredFile(
      req,
      async () => ({ ...(await firmProofContext(req, 'filing')), body: fields(closingProofFieldsSchema, req.body) }),
      ({ member, mandate, body }, stored, sha256) => addClosingProof(prisma, { business: mandate.business, year: Number(req.params.year), kind: body.kind, label: body.label, stored, sha256, actor: { actorId: req.user.id, actorKind: 'firm' } }),
    ),
  });
export async function getFirmClosingProof(req, res) {
  const { mandate } = await firmProofContext(req, 'finance');
  sendStoredMedia(res, await closingProofFile(prisma, mandate.businessId, req.params.proof));
}
export const getEntryDiagnostic = async (req, res) => res.json({ diagnostic: await entryDiagnostic(prisma, req.user, req.params.id, req.params.sub) });
export const postProofLink = async (req, res) => res.json(await linkProof(prisma, req.user, req.params.id, req.params.sub, req.body));
