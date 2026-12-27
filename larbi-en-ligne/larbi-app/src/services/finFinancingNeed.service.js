import { businessCashPlan } from './finBusiness.service.js';
import { NEEDS, orientNeed } from './finFinancingGuide.service.js';
import { instalment } from './finCredit.service.js';
import { HttpError } from '../utils/httpError.js';
import { amountToFinance, ownContributionRate } from './finFinancingMeasures.service.js';
import { latestCampaignCoverage } from './finLotG.service.js';

/**
 * test.txt E5 (2026-12-22) — ECR-0105 « Diagnostic du besoin financier » (PME) and ECR-0067 « Besoins de capitaux » (startup).
 *   ECR-0105  Entrées : motif, montant, horizon, apport, garanties. Résultat : mécanismes à examiner et risques, sans prédire
 *             l'octroi. Règle : affecter le besoin (stock, facture, machine, BFR, projet) puis comparer les familles plausibles ;
 *             besoin non renseigné → questions guidées ; capacité insuffisamment documentée → résultat « incomplet » ; cash
 *             insuffisant avant une échéance → action.
 *   ECR-0067  Règle : besoin = décalage cumulé positif du plan de cash + marge de sécurité ; séparer les dépenses de croissance
 *             et d'exploitation ; pas de plan → créer d'abord le budget ; montant négatif → rejet.
 *
 * What this does with those words:
 *   - the operating gap is the deepest point the organisation's own 13-week cash plan goes below zero — nothing else;
 *   - the safety margin is a percentage the person chooses; none chosen = no margin added, and the result says so;
 *   - the growth spending is what the person says they want to fund beyond the plan (the plan holds the operations); the total to
 *     raise is the two added, kept apart;
 *   - the need is assigned (receivable, stock, capex, growth, cash gap) and the plausible families come from the same engine as
 *     the orientation of the comparators; no granting is predicted, no firm offer is made;
 *   - without a cash plan the result is « incomplet » with the reason — never a figure made up.
 * R57-4 (ECR-0067, the rest of the line): a negative amount is refused (422); the milestones still to reach are shown financed
 * or not by the cash held until the first week in tension; debt and own funds are set side by side on the figures the person
 * gives (the debt instalment, the dilution of a pre-money valuation the person gives — no valuation is ever guessed); the
 * cash-out date is reminded when it falls within CASH_OUT_REMINDER_DAYS (a default of ours: the client gives no number).
 */
export const CASH_OUT_REMINDER_DAYS = 56;
// TST-00063 (24/12): the prudent scenario — the customers pay this many days late. A default of ours, to be confirmed.
export const PRUDENT_CLIENT_DELAY_DAYS = 30;

const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export async function financingNeed(prisma, ctx, query = {}) {
  const need = NEEDS.includes(query.need) ? query.need : null;
  const horizon = num(query.mois);
  const marginPct = num(query.marge);
  const growth = num(query.croissance);
  const rate = num(query.taux);
  const valuation = num(query.valorisation);
  // R61-5: what the person puts in (own funds) and the subsidy she expects; a subsidy is counted only once it is obtained.
  const contribution = num(query.apport);
  const subsidy = num(query.subvention);
  if ((contribution !== null && contribution < 0) || (subsidy !== null && subsidy < 0)) throw new HttpError(422, 'An amount cannot be negative', { reason: 'amountNegative' });
  if ((growth !== null && growth < 0) || (valuation !== null && valuation < 0)) throw new HttpError(422, 'An amount cannot be negative', { reason: 'amountNegative' });
  const plan = await businessCashPlan(prisma, ctx, {});
  const reasons = [];
  const hasPlan = Boolean(plan.depart);
  if (!hasPlan) reasons.push('noCashPlan');
  if (need && horizon === null) reasons.push('horizonMissing');
  if (marginPct !== null && (marginPct < 0 || marginPct > 100)) reasons.push('marginOutOfRange');

  const margin = marginPct !== null && marginPct >= 0 && marginPct <= 100 ? marginPct : null;
  const gross = hasPlan ? Math.max(0, -(plan.plusBas ?? 0)) : null;
  const cushion = gross === null ? null : margin === null ? 0 : Math.round((gross * margin) / 100);
  const operating = gross === null ? null : gross + cushion;
  const growthAmount = growth !== null && growth >= 0 ? Math.round(growth) : 0;
  const total = operating === null ? null : operating + growthAmount;
  // CAL-0293 (2026-12-24): the duration, the guarantee the person can give and the own funds weigh in the routing, not only the need.
  const guarantee = ['oui', 'true', '1'].includes(String(query.garantie ?? '').toLowerCase()) ? true : ['non', 'false', '0'].includes(String(query.garantie ?? '').toLowerCase()) ? false : null;
  const orientation = need && total !== null && total > 0 ? orientNeed({ need, amount: total, months: horizon, annualRate: rate, available: [], guaranteeAvailable: guarantee, ownFunds: contribution }) : null;

  // The cash-out date: the start of the first week the plan goes under its floor.
  const tensionWeek = hasPlan && plan.premiereTension ? plan.semaines[plan.premiereTension - 1] : null;
  const cashOutAt = tensionWeek?.debut ? new Date(tensionWeek.debut) : null;
  const now = new Date();
  const days = cashOutAt ? Math.ceil((cashOutAt - now) / 86_400_000) : null;
  // TST-00063: the same plan when customers pay late; it only reads, nothing is created.
  let prudent = null;
  if (hasPlan) {
    const p = await businessCashPlan(prisma, ctx, { retardClients: PRUDENT_CLIENT_DELAY_DAYS });
    const w = p.premiereTension ? p.semaines[p.premiereTension - 1] : null;
    const at = w?.debut ? new Date(w.debut) : null;
    prudent = {
      retardClientsJours: PRUDENT_CLIENT_DELAY_DAYS,
      pointBas: p.plusBas,
      cashOut: at ? { date: at.toISOString().slice(0, 10), jours: Math.ceil((at - now) / 86_400_000) } : null,
      // How many days earlier the tension comes than in the base plan (null when one of the two has none).
      avanceJours: at && cashOutAt ? Math.round((cashOutAt - at) / 86_400_000) : null,
      regle: 'default',
    };
  }
  const milestones = await prisma.finBusinessMilestone.findMany({ where: { businessId: ctx.business.id, doneAt: null }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] });
  // « Jalons financés »: a milestone due before the cash runs out is covered by the cash held; with no plan or no date, unknown.
  const jalons = milestones.map((m) => ({
    libelle: m.label,
    echeance: m.dueDate ? new Date(m.dueDate).toISOString().slice(0, 10) : null,
    finance: !hasPlan || !m.dueDate ? null : cashOutAt === null ? true : new Date(m.dueDate) < cashOutAt,
  }));
  const comparaison =
    total && total > 0 && horizon !== null && horizon > 0
      ? {
          dette: rate === null ? null : (() => { const m = instalment(total, rate, horizon); return m === null ? null : { mensualite: m, interets: Math.round(m * horizon - total), total: Math.round(m * horizon) }; })(),
          fondsPropres: { valorisationFournie: valuation !== null && valuation > 0, dilution: valuation !== null && valuation > 0 ? Math.round((total / (valuation + total)) * 10000) / 10000 : null },
        }
      : null;

  // R61-5 (MES-0128, 0129): the share the own funds make of the total to raise, and what remains to finance. The three parts of
  // CAL-0139 are what this screen already keeps apart: growth spending (investment), operating gap (working capital), safety margin (reserve).
  const mesures = {
    apportRelatif: ownContributionRate({ apport: contribution, coutProjet: total }),
    besoinAFinancer: amountToFinance({ investissement: growthAmount, bfrInitial: gross, reserve: cushion, fondsPropres: total === null ? null : contribution, subvention: subsidy, subventionObtenue: query.subventionObtenue === true || query.subventionObtenue === '1' }),
  };

  // R61-9 (IND-0907): how far the preparation of the latest campaign is, pieces validated ÷ pieces applicable.
  const campagne = await latestCampaignCoverage(prisma, ctx.business.id);

  return {
    devise: ctx.business.currency,
    incomplet: reasons.length > 0,
    motifsIncomplet: reasons,
    tresorerieDepart: hasPlan ? plan.depart.montant : null,
    pointBas: hasPlan ? plan.plusBas : null,
    // « Cash insuffisant avant échéance : action »
    action: hasPlan && plan.premiereTension ? { cle: 'cashBeforeDeadline', semaine: plan.premiereTension } : null,
    scenarioPrudent: prudent,
    cashOut: cashOutAt ? { date: cashOutAt.toISOString().slice(0, 10), jours: days, rappel: days !== null && days <= CASH_OUT_REMINDER_DAYS, seuilJours: CASH_OUT_REMINDER_DAYS } : null,
    jalons: { total: jalons.length, finances: jalons.filter((j) => j.finance === true).length, lignes: jalons },
    comparaison,
    besoinBrut: gross,
    margeSecurite: { pourcent: margin, montant: cushion },
    besoinExploitation: operating,
    depensesCroissance: growthAmount,
    totalAMobiliser: total,
    mesures,
    campagne,
    orientation,
    questions: need ? null : ['why', 'amount', 'duration'],
    offreFerme: false,
    methodeSansPartenaire: true,
  };
}
