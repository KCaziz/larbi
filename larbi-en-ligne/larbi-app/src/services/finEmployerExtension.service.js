import { confirmedValues } from './regulatoryParams.service.js';
import { PAYROLL_DEFAULTS } from '../constants/finEmployerRules.js';

/**
 * test.txt V2-W, SOC-F041 (2026-12-23): the employer extension. It is not a form of its own: it reads the employees the
 * business already keeps, so a hire is entered once (staff file), never again for the payroll.
 *  - triggered only by a qualified hire: a name, a contract, a start date and a base salary;
 *  - the social rules (PAIE-*) must be confirmed by the administration; until then the extension says « règles à confirmer ».
 */
const KEYS = ['PAIE-001', 'PAIE-002', 'PAIE-003', 'PAIE-004', 'PAIE-006'];

export const missingOf = (e) => [
  !e.fullName && 'fullName',
  !e.contract && 'contract',
  !e.startedAt && 'startedAt',
  !(typeof e.baseSalary === 'number' && e.baseSalary > 0) && 'baseSalary',
].filter(Boolean);

export async function employerExtensionView(prisma, ctx, now = new Date()) {
  const employees = await prisma.finBusinessEmployee.findMany({
    where: { businessId: ctx.business.id, OR: [{ endedAt: null }, { endedAt: { gt: now } }] },
    select: { id: true, fullName: true, contract: true, startedAt: true, baseSalary: true, dossier: true },
    orderBy: { startedAt: 'asc' },
  });
  const qualified = employees.filter((e) => missingOf(e).length === 0);
  const incomplete = employees.filter((e) => missingOf(e).length > 0).map((e) => ({ id: e.id, name: e.fullName, missing: missingOf(e) }));
  const confirmed = await confirmedValues(KEYS, now);
  const rules = KEYS.map((key) => {
    const known = Object.values(PAYROLL_DEFAULTS).find((d) => d.key === key);
    return { key, source: known?.source ?? null, confirmed: confirmed[key] !== null && confirmed[key] !== undefined };
  });
  const rulesValidated = rules.every((r) => r.confirmed);
  const triggered = qualified.length > 0;
  const state = !triggered ? 'inactive' : rulesValidated ? 'active' : 'rulesToConfirm';
  // TR04 (2026-12-23): each qualified hire says whether its affiliation is done (date and proof in the individual file);
  // the extension never declares it in their place.
  const affiliations = qualified.map((e) => ({ id: e.id, name: e.fullName, startedAt: e.startedAt, affiliatedAt: e.dossier?.affiliatedAt ?? null, state: !e.dossier?.affiliatedAt ? 'toDeclare' : e.dossier?.affiliationProof ? 'done' : 'proofMissing' }));
  return { state, triggered, qualifiedHires: qualified.length, incomplete, rules, rulesValidated, reusesStaffFile: true, affiliations, affiliationsToDo: affiliations.filter((a) => a.state !== 'done').length };
}
