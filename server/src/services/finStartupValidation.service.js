import { HttpError } from '../utils/httpError.js';
import { administrativeProgress } from './finFreshnessMeasures.service.js';

// R26 (2026-12-02): l'atelier de validation du start-uppeur (PUB-03, and the
// startup, PUB-04): the hypotheses to test, how, the criterion that says each
// one holds, what was observed; and the milestones of the project. The KPI of
// tab 01_PUBLICS, « hypothèses testées », is counted from them, never typed.

export const HYPOTHESIS_KINDS = ['probleme', 'solution', 'marche', 'prix', 'canal', 'autre'];
export const HYPOTHESIS_STATUSES = ['a_tester', 'en_test', 'validee', 'invalidee'];
const TESTED = ['validee', 'invalidee'];

export async function validationBoard(prisma, { business }) {
  const [hypotheses, milestones] = await Promise.all([
    prisma.finBusinessHypothesis.findMany({ where: { businessId: business.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finBusinessMilestone.findMany({ where: { businessId: business.id }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] }),
  ]);
  const tested = hypotheses.filter((h) => TESTED.includes(h.status)).length;
  return {
    hypotheses,
    milestones,
    indicateurs: {
      hypotheses: hypotheses.length,
      testees: tested,
      validees: hypotheses.filter((h) => h.status === 'validee').length,
      invalidees: hypotheses.filter((h) => h.status === 'invalidee').length,
      // null, not 0 %, when nothing is written yet.
      tauxTestees: hypotheses.length ? tested / hypotheses.length : null,
      jalons: milestones.length,
      jalonsAtteints: milestones.filter((m) => m.doneAt).length,
    },
  };
}

const own = async (model, id, businessId) => {
  const row = await model.findFirst({ where: { id, businessId } });
  if (!row) throw new HttpError(404, 'Not found');
  return row;
};

export async function createHypothesis(prisma, { business }, body) {
  return prisma.finBusinessHypothesis.create({ data: { businessId: business.id, ...body } });
}

export async function updateHypothesis(prisma, { business }, id, body) {
  const row = await own(prisma.finBusinessHypothesis, id, business.id);
  // A result is what decides: validated or invalidated says what was observed.
  if (body.status && TESTED.includes(body.status) && !(body.result ?? row.result)) {
    throw new HttpError(422, 'Say what the test showed', { reason: 'resultRequired' });
  }
  const testedAt = body.status && TESTED.includes(body.status) && !TESTED.includes(row.status) ? new Date() : body.status && !TESTED.includes(body.status) ? null : undefined;
  return prisma.finBusinessHypothesis.update({ where: { id }, data: { ...body, ...(testedAt !== undefined ? { testedAt } : {}) } });
}

export async function deleteHypothesis(prisma, { business }, id) {
  await own(prisma.finBusinessHypothesis, id, business.id);
  await prisma.finBusinessHypothesis.delete({ where: { id } });
  return { deleted: true };
}

export async function createMilestone(prisma, { business }, body) {
  return prisma.finBusinessMilestone.create({ data: { businessId: business.id, label: body.label, dueDate: body.dueDate ? new Date(body.dueDate) : null } });
}

export async function updateMilestone(prisma, { business }, id, body) {
  await own(prisma.finBusinessMilestone, id, business.id);
  return prisma.finBusinessMilestone.update({
    where: { id },
    data: {
      ...(body.label !== undefined ? { label: body.label } : {}),
      ...(body.dueDate !== undefined ? { dueDate: body.dueDate ? new Date(body.dueDate) : null } : {}),
      ...(body.done !== undefined ? { doneAt: body.done ? new Date() : null } : {}),
    },
  });
}

export async function deleteMilestone(prisma, { business }, id) {
  await own(prisma.finBusinessMilestone, id, business.id);
  await prisma.finBusinessMilestone.delete({ where: { id } });
  return { deleted: true };
}

// R27 (2026-12-02, le client): « si on est une startup en création nous
// aurons en premier les différentes étapes de création d'une startup ensuite
// on accède au tableau de bord de gestion. Une startup fonctionnelle accède
// directement au tableau de bord ». The path of a startup being created
// (PUB-03): first the project (« Idée → marché → hypothèses → tests → plan →
// lancement », tab 01_PUBLICS), then the formalities. Some steps are counted
// from what is already written (the workshop, the company file); the others
// are ticked. When every required step is done, the startup declares itself
// created and becomes an operating startup (PUB-04): its management dashboard.
// No legal rule is invented: the formalities are named, their content depends
// on the legal form and is checked with the bodies concerned.
export const CREATION_STEPS = [
  { key: 'idee', phase: 'projet', tab: 'company' },
  { key: 'marche', phase: 'projet', tab: 'validation' },
  { key: 'hypotheses', phase: 'projet', tab: 'validation', auto: true },
  { key: 'tests', phase: 'projet', tab: 'validation', auto: true },
  { key: 'plan', phase: 'projet', tab: 'steer' },
  { key: 'financement', phase: 'projet', tab: 'funding' },
  { key: 'label', phase: 'formalites', optional: true },
  { key: 'statuts', phase: 'formalites', tab: 'company' },
  { key: 'registre', phase: 'formalites', tab: 'company', auto: true },
  { key: 'fiscal', phase: 'formalites', tab: 'company', auto: true },
  { key: 'banque', phase: 'formalites' },
  { key: 'affiliation', phase: 'formalites' },
];
// R60-2 — PAR-0058 to PAR-0061, the four stages of the Start-uppeur's guide, read from the steps and the workshop that already
// exist: nothing is added to what a startup must do before it is created. The last stage (running the work) is not a creation
// step: it follows the milestones written in the workshop, and says « not started » rather than 0 % when there are none.
export const CREATION_STAGES = [
  { key: 'probleme', par: 'PAR-0058', steps: ['idee'], tab: 'company' },
  { key: 'marche', par: 'PAR-0059', steps: ['marche', 'hypotheses', 'tests'], tab: 'validation' },
  { key: 'projet', par: 'PAR-0060', steps: ['plan', 'financement'], tab: 'steer' },
  { key: 'execution', par: 'PAR-0061', steps: [], tab: 'validation' },
];
export const MANUAL_CREATION_STEPS = CREATION_STEPS.filter((step) => !step.auto).map((step) => step.key);
const MIN_HYPOTHESES = 3;

export async function creationPath(prisma, { business }) {
  const [row, hypotheses, milestones] = await Promise.all([
    prisma.finBusiness.findUnique({ where: { id: business.id }, select: { publicKey: true, creationSteps: true, createdAsStartupAt: true, tradeRegister: true, taxId: true, statisticalId: true } }),
    prisma.finBusinessHypothesis.findMany({ where: { businessId: business.id }, select: { status: true, kind: true } }),
    prisma.finBusinessMilestone.findMany({ where: { businessId: business.id }, select: { doneAt: true } }),
  ]);
  const ticked = Array.isArray(row.creationSteps) ? row.creationSteps : [];
  const tested = hypotheses.filter((h) => TESTED.includes(h.status));
  const auto = {
    hypotheses: hypotheses.length >= MIN_HYPOTHESES,
    tests: tested.length >= MIN_HYPOTHESES && tested.some((h) => h.status === 'validee'),
    registre: Boolean(row.tradeRegister),
    fiscal: Boolean(row.taxId && row.statisticalId),
  };
  const steps = CREATION_STEPS.map((step) => ({
    key: step.key,
    phase: step.phase,
    tab: step.tab ?? null,
    auto: Boolean(step.auto),
    optional: Boolean(step.optional),
    done: step.auto ? auto[step.key] : ticked.includes(step.key),
  }));
  const required = steps.filter((step) => !step.optional);
  const reached = milestones.filter((m) => m.doneAt).length;
  const stages = CREATION_STAGES.map((stage) => {
    const own = steps.filter((step) => stage.steps.includes(step.key));
    const base = { key: stage.key, par: stage.par, tab: stage.tab };
    if (stage.key === 'execution') {
      return { ...base, etat: !milestones.length ? 'todo' : reached === milestones.length ? 'done' : 'doing', jalons: milestones.length, jalonsAtteints: reached };
    }
    const done = own.filter((step) => step.done).length;
    return {
      ...base,
      etat: done === own.length ? 'done' : done > 0 ? 'doing' : 'todo',
      faites: done,
      total: own.length,
      hypotheses: stage.key === 'probleme' ? hypotheses.filter((h) => h.kind === 'probleme').length : undefined,
    };
  });
  return {
    steps,
    etapes: stages,
    faites: required.filter((step) => step.done).length,
    total: required.length,
    pret: required.every((step) => step.done),
    // R60-23 (MES-0261, CAL-0079 on ECR-0212): the formalities required, validated ÷ due. Not a regulatory validation.
    progressionAdministrative: administrativeProgress(required.filter((s) => s.phase === 'formalites' && s.done).length, required.filter((s) => s.phase === 'formalites').length),
    enCreation: row.publicKey === 'PUB-03',
    creeeLe: row.createdAsStartupAt,
  };
}

export async function tickCreationStep(prisma, ctx, key, done) {
  if (!CREATION_STEPS.some((step) => step.key === key)) throw new HttpError(404, 'Not found');
  if (!MANUAL_CREATION_STEPS.includes(key)) throw new HttpError(422, 'This step is counted from what is written', { reason: 'stepCounted' });
  const row = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { creationSteps: true } });
  const ticked = new Set(Array.isArray(row.creationSteps) ? row.creationSteps : []);
  if (done) ticked.add(key);
  else ticked.delete(key);
  await prisma.finBusiness.update({ where: { id: ctx.business.id }, data: { creationSteps: [...ticked] } });
  return creationPath(prisma, ctx);
}

/** « Ma startup est créée »: every required step done → an operating startup (PUB-04). */
export async function finishCreation(prisma, ctx) {
  const path = await creationPath(prisma, ctx);
  if (!path.enCreation) throw new HttpError(409, 'This organisation is not a startup being created', { reason: 'notInCreation' });
  if (!path.pret) {
    throw new HttpError(422, 'Some creation steps are not done', { reason: 'creationStepsLeft', missing: path.steps.filter((s) => !s.optional && !s.done).map((s) => s.key) });
  }
  await prisma.finBusiness.update({ where: { id: ctx.business.id }, data: { publicKey: 'PUB-04', createdAsStartupAt: new Date(), legalForm: ctx.business.legalForm ?? 'startup' } });
  return creationPath(prisma, ctx);
}
