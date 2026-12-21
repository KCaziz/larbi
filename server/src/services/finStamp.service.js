import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { ingestUpload, pathForKey, removeStored } from './storage.service.js';

// G1 (2026-12-21) — the stamp (« cachet ») of an organisation. One row per image ever uploaded: replacing or removing it
// closes the previous row (validTo) and keeps its file, because a document already issued keeps the stamp of its date.
// A draft, a simulation or an organisation without a stamp prints an empty signature zone (decided on the screen).

const view = (s) => ({ id: s.id, validFrom: s.validFrom, validTo: s.validTo });

/** The current stamp and the history that lets a screen pick the stamp of any date. */
export async function stampsView(prisma, ctx) {
  const rows = await prisma.finBusinessStamp.findMany({ where: { businessId: ctx.business.id }, orderBy: { validFrom: 'desc' }, take: 50 });
  const current = rows.find((r) => !r.validTo) ?? null;
  return { current: current ? view(current) : null, history: rows.map(view) };
}

/** Receives the image (PNG / JPG / WebP, content sniffed), closes the previous stamp and opens the new one. */
export async function setStamp(prisma, ctx, file) {
  const stored = await ingestUpload(file, ['image']);
  const sha256 = createHash('sha256').update(await readFile(pathForKey(stored.storageKey))).digest('hex');
  try {
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const previous = await tx.finBusinessStamp.findFirst({ where: { businessId: ctx.business.id, validTo: null } });
      if (previous) await tx.finBusinessStamp.update({ where: { id: previous.id }, data: { validTo: now, removedById: ctx.member.userId } });
      const created = await tx.finBusinessStamp.create({ data: { businessId: ctx.business.id, validFrom: now, sha256, createdById: ctx.member.userId } });
      await tx.media.create({ data: { ...stored, uploadedById: ctx.member.userId, businessStampId: created.id } });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: previous ? 'stamp.replaced' : 'stamp.added', objectType: 'stamp', objectId: created.id, details: { sha256 } });
    });
  } catch (err) {
    await removeStored([stored.storageKey]);
    throw err;
  }
  return stampsView(prisma, ctx);
}

/** « Retirer »: the stamp stops being printed from now on; the documents already issued keep theirs. */
export async function removeStamp(prisma, ctx) {
  const current = await prisma.finBusinessStamp.findFirst({ where: { businessId: ctx.business.id, validTo: null } });
  if (!current) throw new HttpError(404, 'No stamp');
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessStamp.update({ where: { id: current.id }, data: { validTo: new Date(), removedById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'stamp.removed', objectType: 'stamp', objectId: current.id, details: {} });
  });
  return stampsView(prisma, ctx);
}

/** The image of a stamp of THIS organisation (a stamp of another one is « not found »). */
export async function stampFile(prisma, ctx, id) {
  const stamp = await prisma.finBusinessStamp.findFirst({ where: { id, businessId: ctx.business.id }, select: { id: true } });
  if (!stamp) throw new HttpError(404, 'Not found');
  const media = await prisma.media.findUnique({ where: { businessStampId: id }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'Not found');
  return media;
}
