import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { discardTemp, ingestUpload, readStored, removeStored } from '../services/storage.service.js';
import { legalRetention } from '../services/finLegalRetention.service.js';
import { purgeVaultDoc, retentionRules, setLegalHold, setRetentionRule } from '../services/finVaultRetention.service.js';
import { createVaultDoc, ownVaultDoc, recordVaultVersion, revokeVaultDoc, updateVaultDoc, vault, vaultCsv } from '../services/finVault.service.js';
import { removeStamp, setStamp, stampFile, stampsView } from '../services/finStamp.service.js';
import { assertSourceActive, setSourceState, sourcesView } from '../services/finSources.service.js';
import { applyImport, IMPORT_TYPES, importsView, importTemplate, MAX_IMPORT_BYTES, previewImport, readImportFile } from '../services/finImports.service.js';

// ECR-0006 (the vault) and ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (imports), 2026-12-07.
const org = (req, action) => resolveOrganization(prisma, req, action);

const vaultQuery = (q) => ({ type: q.type ?? null, q: q.q ?? null, revoques: q.revoques === 'true' });
export const getVault = async (req, res) => res.json(await vault(prisma, await org(req, 'vault.read'), vaultQuery(req.query)));
export const getVaultCsv = async (req, res) => {
  const body = await vaultCsv(prisma, await org(req, 'vault.read'), vaultQuery(req.query));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="coffre-documents.csv"');
  res.send(body);
};
export const postVaultDoc = async (req, res) => res.status(201).json({ document: await createVaultDoc(prisma, await org(req, 'vault.write'), req.body) });
export const patchVaultDoc = async (req, res) => res.json({ document: await updateVaultDoc(prisma, await org(req, 'vault.write'), req.params.id, req.body) });
export const getVaultRetention = async (req, res) => res.json(await retentionRules(prisma, await org(req, 'vault.read')));
// SRV-0039: what the organisation keeps by law (invoices, payslips), next to its own vault durations.
export const getLegalRetention = async (req, res) => res.json({ conservationLegale: await legalRetention(prisma, await org(req, 'vault.read')) });
export const putVaultRetention = async (req, res) => res.json(await setRetentionRule(prisma, await org(req, 'vault.write'), req.body));
export const postVaultHold = async (req, res) => res.json(await setLegalHold(prisma, await org(req, 'vault.write'), req.params.id, req.body));
export const deleteVaultDoc = async (req, res) => res.json(await purgeVaultDoc(prisma, await org(req, 'vault.write'), req.params.id));
export const postVaultRevoke = async (req, res) => res.json({ document: await revokeVaultDoc(prisma, await org(req, 'vault.write'), req.params.id, req.body.motif) });

// « Téléverser »: a new version; « Fichier infecté ou trop gros : refus » — the content is sniffed (PDF or image
// only) and its size capped by ingestUpload; the fingerprint (sha256) is the dated proof.
export async function postVaultFile(req, res) {
  let ctx;
  try {
    ctx = await org(req, 'vault.write');
    await ownVaultDoc(prisma, ctx, req.params.id);
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  const stored = await ingestUpload(req.file, ['image', 'document']);
  const fingerprint = createHash('sha256').update(await readStored(stored.storageKey)).digest('hex');
  let previousKey;
  try {
    ({ previousKey } = await recordVaultVersion(prisma, ctx, req.params.id, stored, fingerprint));
  } catch (err) {
    await removeStored([stored.storageKey]);
    throw err;
  }
  if (previousKey) await removeStored([previousKey]);
  res.status(201).json({ document: (await vault(prisma, ctx, { revoques: true })).documents.find((d) => d.id === req.params.id) });
}

// « Prévisualiser »: served inline, to the members who may read it.
export async function getVaultFile(req, res) {
  const ctx = await org(req, 'vault.read');
  await ownVaultDoc(prisma, ctx, req.params.id);
  const media = await prisma.media.findUnique({ where: { vaultDocId: req.params.id }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'No file');
  sendStoredMedia(res, media);
}

// G1 (2026-12-21): the organisation's stamp.
export const getStamps = async (req, res) => res.json(await stampsView(prisma, await org(req, 'stamp.read')));
export async function postStamp(req, res) {
  let ctx;
  try {
    ctx = await org(req, 'stamp.write');
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  res.status(201).json(await setStamp(prisma, ctx, req.file));
}
export const deleteStamp = async (req, res) => res.json(await removeStamp(prisma, await org(req, 'stamp.write')));
export async function getStampImage(req, res) {
  const ctx = await org(req, 'stamp.read');
  sendStoredMedia(res, await stampFile(prisma, ctx, req.params.id));
}

export const getImports = async (req, res) => res.json(await importsView(prisma, await org(req, 'imports.read')));
export const getImportTemplate = async (req, res) => {
  await org(req, 'imports.read');
  const body = importTemplate(req.params.type);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="modele-${req.params.type}.csv"`);
  res.send(body);
};

// Each type also needs the right of what it creates.
async function importContext(req, type) {
  const ctx = await org(req, 'imports.write');
  if (type && !ctx.permissions.includes(IMPORT_TYPES[type].action)) throw new HttpError(403, 'Not allowed', { reason: 'importTypeNotAllowed' });
  // ECR-0193: nothing is taken from a source that was switched off.
  if (type) await assertSourceActive(prisma, ctx.business.id, `import_${type}`);
  return ctx;
}

/** Reads the file (CSV or Excel), keeps nothing: the columns, the rows, the proposed correspondence. */
export async function postImportRead(req, res) {
  let ctx;
  try {
    ctx = await importContext(req, req.query.type);
    if (!req.file) throw new HttpError(400, 'No file received');
    if (req.file.size > MAX_IMPORT_BYTES) throw new HttpError(413, 'File too large', { reason: 'fileTooLarge' });
    const buffer = await readFile(req.file.path);
    res.json(await readImportFile(prisma, ctx, buffer, req.file.originalname, req.query.type));
  } finally {
    await discardTemp(req.file);
  }
}

export const postImportCheck = async (req, res) => res.json({ rapport: await previewImport(prisma, await importContext(req, req.body.type), req.body) });
export const postImport = async (req, res) => res.status(201).json(await applyImport(prisma, await importContext(req, req.body.type), req.body));

// ECR-0193 (2026-12-07): the data sources, their state, the accesses given.
export const getSources = async (req, res) => res.json(await sourcesView(prisma, await org(req, 'imports.read')));
export const putSource = async (req, res) => res.json({ source: await setSourceState(prisma, await org(req, 'imports.read'), req.params.key, req.body) });
