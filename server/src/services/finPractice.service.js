import { DEFAULT_REGIME_OF_PUBLIC } from '../constants/finTaxRules.js';
import { regimeOf, taxCalendar } from './finTax.service.js';

/**
 * R57-2 — ECR-0020 « Paramétrer mon exercice » (profession libérale): the profile of the practice in five steps — specialty,
 * form of practice, wilaya, tax regime, start of the activity — what is still missing, and the calendar those answers give.
 * What the workbook says, and what this does with it:
 *   - « profil vierge : assistant de configuration 5 étapes » : `vierge` is true when none of the five is given;
 *   - « régime incompatible avec forme : demander validation humaine » : a regime that is not the one usually attached to the
 *     public is flagged `aValider`; nothing is refused (the person may be right, an accountant will confirm) and nothing in
 *     the law is asserted;
 *   - « calendrier indicatif contextualisé » and « profil modifié : recalcul » : the next obligations come from the tax
 *     calendar, which reads the regime and the start date as they are now;
 *   - « ne stocker aucune donnée médicale ou juridique sensible » : only the five answers and the order number are read.
 */
const NEXT = 6;

export async function practiceProfile(prisma, ctx) {
  const { business } = ctx;
  const owner = await prisma.finOrganizationMember.findFirst({ where: { businessId: business.id, role: 'owner', status: 'active' }, select: { userId: true } });
  const identity = owner?.userId ? await prisma.userProIdentity.findUnique({ where: { userId: owner.userId }, select: { profile: true } }) : null;
  const orderNumber = typeof identity?.profile?.orderNumber === 'string' ? identity.profile.orderNumber.trim() : '';
  const profession = typeof identity?.profile?.profession === 'string' ? identity.profile.profession.trim() : '';

  const startedAt = business.activityStartedAt ? new Date(business.activityStartedAt).toISOString().slice(0, 10) : null;
  const steps = [
    { cle: 'specialite', valeur: business.activity || profession || null },
    { cle: 'forme', valeur: business.legalForm ?? null },
    { cle: 'wilaya', valeur: business.wilaya ?? null },
    { cle: 'regime', valeur: business.taxRegime ?? null },
    { cle: 'debut', valeur: startedAt },
  ].map((s) => ({ ...s, renseigne: Boolean(s.valeur) }));

  const usual = DEFAULT_REGIME_OF_PUBLIC[business.publicKey] ?? null;
  const declared = business.taxRegime ?? null;
  const calendar = await taxCalendar(prisma, ctx, {});
  const today = new Date();
  const next = calendar.echeances ?? [];
  const upcoming = [...next].filter((o) => o.status === 'late' || o.status === 'upcoming').sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt)).slice(0, NEXT);
  return {
    etapes: steps,
    vierge: steps.every((s) => !s.renseigne),
    manquants: steps.filter((s) => !s.renseigne).map((s) => s.cle),
    // The order or authorisation number of a regulated profession: declared by the person, never checked by us.
    verificationManquante: business.publicKey === 'PUB-01' && !orderNumber ? ['orderNumber'] : [],
    regime: { declare: declared, effectif: regimeOf(business), habituel: usual, aValider: Boolean(declared && usual && declared !== usual) },
    obligations: upcoming.map((o) => ({ obligation: o.obligation, form: o.form, period: o.period, dueAt: o.dueAt, status: o.status, jours: Math.round((new Date(o.dueAt) - today) / 86_400_000) })),
    calendrierVide: upcoming.length === 0,
  };
}
