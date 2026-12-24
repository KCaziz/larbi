/**
 * 2026-12-19 — simple electronic signatures, with their proof. The signer is signed in, proves it again at the
 * moment of signing (password, and the two-factor code when it is on), and signs on screen (drawn) or by typing
 * their name. What is kept: the SHA-256 of the signed content, the signer, the date, the confirmation, the address
 * and the device. A change of the content after the signature no longer matches the fingerprint: the signature shows
 * as no longer valid. It is a simple electronic signature (loi n° 15-04 du 1er février 2015), not a qualified one:
 * that needs a certificate from an accredited provider.
 */
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { HttpError } from '../utils/httpError.js';
import { consumeTotp } from '../utils/totp.js';
import { openSecret } from '../utils/secretBox.js';
import { journal } from './finOrganization.service.js';
import { slipSeal } from './finPayrollRun.service.js';
import { fingerprint as reportFingerprint } from './finReports.service.js';

export const SIGNABLE = ['document', 'bulletin', 'rapport', 'periode'];
// What may be read and what may be signed, by kind of object.
export const SIGNATURE_ACTIONS = {
  document: { read: 'finance.read', sign: 'documents.write' },
  bulletin: { read: 'payroll.read', sign: 'payroll.manage' },
  // R60-25 (ECR-0349 « fichier signé »): an archived report, as the centre of exports keeps it.
  rapport: { read: 'reports.read', sign: 'reports.write' },
  // ECR-0348 (24/12): a closed month — its snapshot (figures, hash, version) is what is signed; reopened, the month is no
  // longer signable and a signature given on a former version reads « modifié depuis ».
  periode: { read: 'ledger.read', sign: 'ledger.write' },
};
const MAX_IMAGE = 200_000;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/** The fingerprint of an object as it is now, or null when it cannot be signed (draft, run not validated). */
async function current(prisma, businessId, objectType, objectId) {
  if (objectType === 'document') {
    const d = await prisma.finBusinessDocument.findFirst({ where: { id: objectId, businessId, deletedAt: null }, include: { lines: { orderBy: { position: 'asc' } } } });
    if (!d) return null;
    const signable = d.state !== 'draft' || ['quote', 'proforma'].includes(d.docType);
    const content = {
      id: d.id,
      business: d.businessId,
      kind: d.kind,
      docType: d.docType,
      number: d.number,
      label: d.label,
      contact: d.contactId,
      issuedAt: day(d.issuedAt),
      dueAt: day(d.dueAt),
      validUntil: day(d.validUntil),
      amountExcl: d.amountExcl,
      taxAmount: d.taxAmount,
      currency: d.currency,
      lines: d.lines.map((l) => [l.label, l.quantity, l.unitPrice, l.amount]),
    };
    return { fingerprint: sha256(JSON.stringify(content)), signable, label: [d.number, d.label].filter(Boolean).join(' · ') };
  }
  if (objectType === 'periode') {
    const p = await prisma.finLedgerPeriod.findFirst({ where: { id: objectId, businessId } });
    if (!p) return null;
    return { fingerprint: p.snapshotHash ? sha256(`${p.period}|v${p.snapshotVersion}|${p.snapshotHash}`) : sha256(`${p.period}|open`), signable: p.status === 'closed' && Boolean(p.snapshotHash), label: `${p.period} · v${p.snapshotVersion ?? 0}` };
  }
  if (objectType === 'rapport') {
    const report = await prisma.finBusinessReport.findFirst({ where: { id: objectId, businessId } });
    if (!report) return null;
    return { fingerprint: reportFingerprint(report), signable: true, label: `${report.number} · ${report.title}` };
  }
  const slip = await prisma.finPayrollSlip.findFirst({ where: { id: objectId, run: { businessId } }, include: { run: true, employee: { select: { fullName: true } } } });
  if (!slip) return null;
  const seal = slipSeal(slip.run, slip);
  return { fingerprint: seal, signable: Boolean(seal), label: `${slip.run.period} · ${slip.employee?.fullName ?? ''}`.trim() };
}

const view = (s, now) => ({
  id: s.id,
  objet: s.objectType,
  objetId: s.objectId,
  signataire: s.signerName,
  role: s.signerRole,
  mode: s.mode,
  image: s.image,
  confirmation: s.confirmation,
  signeLe: s.signedAt,
  empreinte: s.fingerprint,
  valide: now !== null && now === s.fingerprint,
});

export async function listSignatures(prisma, ctx, { objet, id }) {
  const now = await current(prisma, ctx.business.id, objet, id);
  if (!now) throw new HttpError(404, 'Not found');
  const rows = await prisma.finSignature.findMany({ where: { businessId: ctx.business.id, objectType: objet, objectId: id }, orderBy: { signedAt: 'asc' } });
  return { objet, id, signable: now.signable, empreinte: now.fingerprint, signatures: rows.map((r) => view(r, now.fingerprint)) };
}

export async function sign(prisma, ctx, { objet, id, mode, trace, nom, password, code }, { ip, userAgent } = {}) {
  const now = await current(prisma, ctx.business.id, objet, id);
  if (!now) throw new HttpError(404, 'Not found');
  if (!now.signable) throw new HttpError(409, 'Only a final document is signed', { reason: 'notSignable' });
  const user = await prisma.user.findUnique({ where: { id: ctx.member.userId } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(422, 'Wrong password', { reason: 'wrongPassword' });
  let confirmation = 'password';
  if (user.mfaEnabledAt) {
    if (!code) throw new HttpError(422, 'A one-time code is required', { reason: 'mfaRequired' });
    if (!(await consumeTotp(prisma, user.id, openSecret(user.mfaSecret), code))) throw new HttpError(422, 'Invalid one-time code', { reason: 'mfaInvalid' });
    confirmation = 'mfa';
  }
  if (mode === 'trace' && (!trace || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(trace) || trace.length > MAX_IMAGE)) {
    throw new HttpError(422, 'The drawn signature is missing or too large', { reason: 'signatureImage' });
  }
  const signerName = (mode === 'nom' ? nom : null)?.trim() || user.name;
  const already = await prisma.finSignature.findFirst({ where: { businessId: ctx.business.id, objectType: objet, objectId: id, signerId: user.id, fingerprint: now.fingerprint } });
  if (already) throw new HttpError(409, 'Already signed by you in this version', { reason: 'alreadySigned' });
  const row = await prisma.finSignature.create({
    data: {
      businessId: ctx.business.id,
      objectType: objet,
      objectId: id,
      fingerprint: now.fingerprint,
      signerId: user.id,
      signerName: signerName.slice(0, 160),
      signerRole: ctx.role ?? null,
      mode,
      image: mode === 'trace' ? trace : null,
      confirmation,
      ip: ip ? String(ip).slice(0, 64) : null,
      userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
    },
  });
  await journal(prisma, { businessId: ctx.business.id, actorId: user.id, action: 'signature.created', objectType: objet, objectId: id, details: { signature: row.id, fingerprint: row.fingerprint, confirmation } });
  return view(row, now.fingerprint);
}

/** Public: anyone holding the identifier printed with the signature checks it, without an account. */
export async function verifySignature(prisma, signatureId) {
  const row = await prisma.finSignature.findUnique({ where: { id: signatureId }, include: { business: { select: { name: true, tradeName: true } } } });
  if (!row) throw new HttpError(404, 'Not found');
  const now = await current(prisma, row.businessId, row.objectType, row.objectId);
  return {
    id: row.id,
    objet: row.objectType,
    organisation: row.business.tradeName || row.business.name,
    signataire: row.signerName,
    signeLe: row.signedAt,
    confirmation: row.confirmation,
    empreinte: row.fingerprint,
    valide: Boolean(now) && now.fingerprint === row.fingerprint,
    niveau: 'simple',
  };
}
