import { createHash } from 'node:crypto';
import { firmMember, leads, noAuditor, portfolio } from './finAccountingFirm.service.js';

/**
 * TST-00130 (24/12): a verified snapshot of the firm's client portfolio. It freezes, for the dossiers the member sees,
 * the state, the pieces, the completeness, the open anomalies and the priority, with the SHA-256 of the figures.
 * Default rules, to be confirmed by the client:
 *  - the auditor only reads, so he cannot save one;
 *  - a snapshot holds what its author saw: a collaborator's covers his own clients, so a collaborator reads only his
 *    own snapshots, while the manager, a controller or the expert read all of the firm's;
 *  - a snapshot is never edited or deleted; its author and date are its trace.
 */
const fingerprintOf = (figures) => createHash('sha256').update(JSON.stringify(figures)).digest('hex');

export async function takePortfolioSnapshot(prisma, user, spaceId, now = new Date()) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const view = await portfolio(prisma, user, spaceId);
  const clients = view.clients.map((c) => ({
    mandateId: c.mandateId,
    nom: c.entreprise.name,
    etatDossier: c.etatDossier,
    pieces: c.pieces,
    completude: c.completude,
    anomaliesOuvertes: c.anomaliesOuvertes,
    tauxCorrection: c.tauxCorrection,
    priorite: c.priorite,
    exercice: c.exercice,
  }));
  const figures = {
    asOf: now.toISOString().slice(0, 10),
    perimetre: leads(member) ? 'cabinet' : 'collaborateur',
    clients,
    totaux: {
      clients: clients.length,
      piecesValidees: clients.reduce((a, c) => a + c.pieces.validees, 0),
      piecesEnRetard: clients.reduce((a, c) => a + c.pieces.enRetard, 0),
      anomaliesOuvertes: clients.reduce((a, c) => a + c.anomaliesOuvertes, 0),
      prioriteHaute: clients.filter((c) => c.priorite === 'haute').length,
    },
  };
  const fingerprint = fingerprintOf(figures);
  const row = await prisma.finFirmPortfolioSnapshot.create({ data: { spaceId, figures, fingerprint, createdById: user.id } });
  return { ...row, verified: true };
}

export async function listPortfolioSnapshots(prisma, user, spaceId) {
  const member = await firmMember(prisma, user, spaceId);
  const rows = await prisma.finFirmPortfolioSnapshot.findMany({
    where: { spaceId, ...(leads(member) || member.role === 'auditor' ? {} : { createdById: user.id }) },
    orderBy: { takenAt: 'desc' },
    take: 20,
  });
  return { instantanes: rows.map((s) => ({ ...s, verified: fingerprintOf(s.figures) === s.fingerprint })) };
}
