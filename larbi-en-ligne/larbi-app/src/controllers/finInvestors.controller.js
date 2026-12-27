import { createHash } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { latestCampaignCoverage } from '../services/finLotG.service.js';
import { discardTemp, ingestUpload, readStored, removeStored } from '../services/storage.service.js';
import {
  checkDataRoomDoc,
  createDataRoomDoc,
  createInvestorPack,
  createRound,
  dataRoom,
  deleteDataRoomDoc,
  deleteRound,
  investorPackFile,
  investorPacks,
  openInvestorPack,
  ownDataRoomDoc,
  packContent,
  recordDataRoomVersion,
  revokeInvestorPack,
  roundCsv,
  rounds,
  simulateRound,
  updateDataRoomDoc,
  updateRound,
} from '../services/finInvestors.service.js';

// Startups — capital et investisseurs (2026-12-07).
const read = (req) => resolveOrganization(prisma, req, 'investors.read');
const write = (req) => resolveOrganization(prisma, req, 'investors.write');

export const getRounds = async (req, res) => res.json(await rounds(prisma, await read(req)));
export const postRoundSimulation = async (req, res) => res.json(await simulateRound(prisma, await read(req), req.body));
export const postRound = async (req, res) => res.status(201).json({ scenario: await createRound(prisma, await write(req), req.body) });
export const putRound = async (req, res) => res.json({ scenario: await updateRound(prisma, await write(req), req.params.id, req.body) });
export const removeRound = async (req, res) => res.json(await deleteRound(prisma, await write(req), req.params.id));
export const getRoundCsv = async (req, res) => {
  const body = await roundCsv(prisma, await read(req), req.params.id);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="capital-apres-tour.csv"');
  res.send(body);
};

export const getDataRoom = async (req, res) => res.json(await dataRoom(prisma, await read(req)));
export const postDataRoomDoc = async (req, res) => res.status(201).json({ document: await createDataRoomDoc(prisma, await write(req), req.body) });
export const patchDataRoomDoc = async (req, res) => res.json({ document: await updateDataRoomDoc(prisma, await write(req), req.params.id, req.body) });
export const postDataRoomCheck = async (req, res) => res.json({ document: await checkDataRoomDoc(prisma, await write(req), req.params.id) });
export const removeDataRoomDoc = async (req, res) => {
  const { id, storageKey } = await deleteDataRoomDoc(prisma, await write(req), req.params.id);
  if (storageKey) await removeStored([storageKey]);
  res.json({ id });
};

// A new version: the file's fingerprint (sha256) is its dated proof.
export async function postDataRoomFile(req, res) {
  let ctx;
  try {
    ctx = await write(req);
    await ownDataRoomDoc(prisma, ctx.business.id, req.params.id);
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  const stored = await ingestUpload(req.file, ['image', 'document']);
  const fingerprint = createHash('sha256').update(await readStored(stored.storageKey)).digest('hex');
  const { previousKey } = await recordDataRoomVersion(prisma, ctx, req.params.id, stored, fingerprint);
  if (previousKey) await removeStored([previousKey]);
  res.status(201).json({ document: (await dataRoom(prisma, ctx)).documents.find((d) => d.id === req.params.id) });
}

export async function getDataRoomFile(req, res) {
  const ctx = await read(req);
  await ownDataRoomDoc(prisma, ctx.business.id, req.params.id);
  const media = await prisma.media.findUnique({ where: { dataRoomDocId: req.params.id }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'No file');
  sendStoredMedia(res, media);
}

export const getPacks = async (req, res) => {
  const ctx = await read(req);
  // R61-9 (IND-0908): the preparation coverage of the latest campaign, next to the packs.
  res.json({ dossiers: await investorPacks(prisma, ctx), campagne: await latestCampaignCoverage(prisma, ctx.business.id) });
};
export const postPackPreview = async (req, res) => res.json({ apercu: await packContent(prisma, await read(req), req.body) });
export const postPack = async (req, res) => res.status(201).json(await createInvestorPack(prisma, await write(req), req.body));
export const postPackRevoke = async (req, res) => res.json({ dossier: await revokeInvestorPack(prisma, await write(req), req.params.id) });

// The investor's side: no account, the link's secret only.
export const getPublicPack = async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json(await openInvestorPack(prisma, req.params.secret));
};
export const getPublicPackFile = async (req, res) => sendStoredMedia(res, await investorPackFile(prisma, req.params.secret, req.params.docId));
