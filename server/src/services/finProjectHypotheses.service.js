import { accessTo, need } from './finDiaspora.service.js';
import { hypothesisSummary } from '../utils/hypothesisRules.js';

/**
 * test.txt V2-L (2026-12-23): the Canvas of a project and the state of its hypotheses. The hypotheses are saved with the
 * dossier (one version, one journal); this reads them, with what the approval froze.
 */
export async function hypothesesView(prisma, ctx, projectId, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const dossier = project.dossier;
  if (!dossier) return { applicable: false };
  const hypotheses = dossier.hypotheses ?? [];
  return {
    applicable: true,
    figee: Boolean(project.baseline?.bmc),
    figeeLe: project.baselineAt ?? null,
    bmc: dossier.bmc,
    hypotheses,
    synthese: hypothesisSummary({ bmc: dossier.bmc, hypotheses, mode: dossier.mode, now }),
  };
}
