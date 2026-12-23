import { accessTo } from './finDiaspora.service.js';
import { thresholdsOf } from '../utils/projectAlertRules.js';
import { projectCashPlan } from '../utils/projectCashRules.js';

/** QUESTIONS_AU_CLIENT point 6: the project's 13-week cash plan, read-only; the minimum is the one of the centre of alerts. */
export async function projectCashView(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  return projectCashPlan({
    currency: project.currency,
    fundings: project.fundings,
    expenses: project.expenses,
    milestones: project.milestones,
    cashMin: thresholdsOf(project.alertConfig).cashMin,
    now,
  });
}
