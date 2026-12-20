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
import { firmDepositFieldsSchema, firmPieceFileFieldsSchema } from '../validation/finBusiness.schemas.js';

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
