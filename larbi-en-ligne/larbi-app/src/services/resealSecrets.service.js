import { needsReseal, openSecret, sealSecret } from '../utils/secretBox.js';

/**
 * SRV-0099, SRV-0124, SRV-0148, SRV-0117 (2026-12-24) — the one-off pass before going online (scripts/reseal-secrets.js):
 * the values stored in clear before the encryption (the employees' social security numbers and bank details, the
 * two-factor secrets, the firms' webhook secrets) are encrypted; a value readable only with the old key is sealed again
 * with the current one. Nothing is changed without « apply »: the dry run only counts. A value already under the current
 * key is never touched, so running it twice changes nothing the second time.
 */
export async function resealSecrets(prisma, { apply = false } = {}) {
  const counts = { socialNumber: 0, rib: 0, mfaSecret: 0, mfaPendingSecret: 0, firmWebhook: 0, businessWebhook: 0 };

  const employees = await prisma.finBusinessEmployee.findMany({ select: { id: true, socialNumber: true, dossier: true } });
  for (const e of employees) {
    const data = {};
    if (needsReseal(e.socialNumber)) {
      counts.socialNumber += 1;
      data.socialNumber = sealSecret(openSecret(e.socialNumber));
    }
    const rib = e.dossier?.rib;
    if (typeof rib === 'string' && needsReseal(rib)) {
      counts.rib += 1;
      data.dossier = { ...e.dossier, rib: sealSecret(openSecret(rib)) };
    }
    if (apply && Object.keys(data).length) await prisma.finBusinessEmployee.update({ where: { id: e.id }, data });
  }

  const users = await prisma.user.findMany({ where: { OR: [{ mfaSecret: { not: null } }, { mfaPendingSecret: { not: null } }] }, select: { id: true, mfaSecret: true, mfaPendingSecret: true } });
  for (const u of users) {
    const data = {};
    for (const k of ['mfaSecret', 'mfaPendingSecret']) {
      if (needsReseal(u[k])) {
        counts[k] += 1;
        data[k] = sealSecret(openSecret(u[k]));
      }
    }
    if (apply && Object.keys(data).length) await prisma.user.update({ where: { id: u.id }, data });
  }

  for (const [model, key] of [
    ['finFirmWebhook', 'firmWebhook'],
    ['finBusinessWebhook', 'businessWebhook'],
  ]) {
    const rows = await prisma[model].findMany({ select: { id: true, secret: true } });
    for (const r of rows) {
      if (!needsReseal(r.secret)) continue;
      counts[key] += 1;
      if (apply) await prisma[model].update({ where: { id: r.id }, data: { secret: sealSecret(openSecret(r.secret)) } });
    }
  }
  return { applique: apply, aChiffrer: counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
