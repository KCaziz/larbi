import { accessTo, need } from './finDiaspora.service.js';
import { budgetView } from './finProjectBudget.service.js';
import { modelSheetOf, modelChecks } from './finProjectModel.service.js';
import { tradeView } from './finProjectTrade.service.js';
import { SHEETS } from '../constants/finProjectModelSheets.js';

/**
 * test.txt GP02-F019 to GP12-F018 (2026-12-23), « Tableau de bord — Restituer les KPI GPnn » : the indicators of each model,
 * as the workbook lists them, read from what the project already holds. The workbook's rule: « période et formule/source
 * explicites ; données manquantes non mesurables » — a figure without its data is « non mesurable » and says what is
 * missing, never 0. Nothing is stored; nothing is recomputed that another panel computes (the model file's sections, the
 * budget, the trade file are read as they are). The labels are in French, like the model files.
 */

const day = (v) => (v ? new Date(v) : null);
const inPeriod = (date, du, au) => {
  const d = day(date);
  if (!d) return false;
  return (!du || d >= du) && (!au || d <= au);
};
const value = (valeur, unite, note) => ({ etat: 'mesure', valeur, unite, note });
const absent = (note) => ({ etat: 'non_mesurable', valeur: null, unite: null, note });
const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 10_000) / 10_000 : null);

// The generic figures of a project, with the period applied to the dated flows.
const G = {
  budgetRestant: { libelle: 'Budget restant', formule: 'Budget de référence − réalisé', source: 'Budget du projet', get: (f) => (f.budget.reference == null ? absent('Budget de référence non fixé.') : value(f.budget.reference - (f.budget.realised ?? 0), f.devise, null)) },
  coutBudget: { libelle: 'Coût réalisé / budget', formule: 'Réalisé ÷ budget de référence', source: 'Budget du projet', get: (f) => (f.budget.reference ? value(ratio(f.budget.realised ?? 0, f.budget.reference), 'ratio', null) : absent('Budget de référence non fixé.')) },
  coutRealise: { libelle: 'Coût réalisé', formule: 'Somme des coûts réalisés', source: 'Coûts du projet', get: (f) => value(f.budget.realised ?? 0, f.devise, null) },
  cash: {
    libelle: 'Trésorerie du projet',
    formule: 'Apports et financements reçus − coûts payés, sur la période',
    source: 'Financements et coûts du projet',
    get: (f) => (f.flux === 0 ? absent('Aucun financement reçu ni coût payé sur la période.') : value(f.recu - f.paye, f.devise, f.autreDevise ? 'Les montants dans une autre devise sont hors calcul.' : null)),
  },
  jalons: { libelle: 'Jalons acceptés', formule: 'Jalons acceptés ÷ jalons prévus', source: 'Jalons du projet', get: (f) => (f.jalons.total === 0 ? absent('Aucun jalon sur la période.') : value(ratio(f.jalons.acceptes, f.jalons.total), 'ratio', `${f.jalons.acceptes} sur ${f.jalons.total}`)) },
  hypotheses: {
    libelle: 'Hypothèses critiques validées',
    formule: 'Hypothèses critiques confirmées ÷ hypothèses critiques',
    source: 'Canvas du dossier',
    get: (f) => (f.hyp.critiques === 0 ? absent('Aucune hypothèse critique dans le Canvas.') : value(ratio(f.hyp.confirmees, f.hyp.critiques), 'ratio', `${f.hyp.confirmees} sur ${f.hyp.critiques}`)),
  },
};
// A section of the model's own file, read as it computed it.
const S = (id, libelle) => ({
  libelle,
  formule: 'Calcul de la fiche du modèle',
  source: `Fiche du modèle, ${id}`,
  get: (f) => {
    const r = f.sections[id];
    if (!r || r.etat === 'non_calcule') return absent(r?.note ?? 'Section de la fiche non remplie.');
    return { etat: r.etat === 'ok' ? 'mesure' : r.etat, valeur: r.valeur, unite: r.unite, note: r.note };
  },
});
// A figure the application does not hold yet: named, never invented.
const N = (libelle, missing) => ({ libelle, formule: null, source: null, get: () => absent(missing) });
// From the trade file (GP02, GP11, GP12).
const T = (libelle, source, read) => ({ libelle, formule: null, source, get: (f) => (f.trade ? read(f.trade, f) : absent('Dossier d’échange non ouvert.')) });

const avg = (xs) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

export const KPI_CATALOGUE = {
  GP02: [
    T('Valeur cumulée / limite par période', 'Dossier de micro-importation', (t) => (t.micro?.limites?.statut === 'a_valider' ? absent(`Limite à sourcer : ${t.micro.limites.manquants.join(', ')}.`) : value(t.micro?.limites?.statut ?? null, null, t.micro?.limites?.source ?? null))),
    T('Nombre de voyages', 'Dossier de micro-importation', (t) => value((t.micro?.voyages ?? []).length, 'voyages', null)),
    T('Coût rendu par unité', 'Budget de chaque voyage', (t) => { const v = avg((t.micro?.voyages ?? []).map((x) => x.budget?.parUnite).filter((x) => Number.isInteger(x))); return v === null ? absent('Achat, frais ou unités d’un voyage non saisis.') : value(v, t.devise, 'Moyenne des voyages'); }),
    T('Marge par lot', 'Ventes de chaque voyage', (t) => { const xs = (t.micro?.voyages ?? []).map((x) => x.marge?.realise).filter((x) => Number.isInteger(x)); return xs.length ? value(xs.reduce((a, b) => a + b, 0), t.devise, 'CA net − coût rendu des unités vendues − autres frais') : absent('Ventes nettes ou coût unitaire d’un voyage non saisis.'); }),
    T('Rotation (part vendue)', 'Stock de chaque voyage', (t) => { const v = avg((t.micro?.voyages ?? []).map((x) => x.stock?.tauxVendu).filter((x) => Number.isInteger(x))); return v === null ? absent('Aucune unité reçue.') : value(v, '%', 'Unités vendues ÷ reçues'); }),
    G.cash,
  ],
  GP03: [G.hypotheses, S('GP03-F002', 'Entretiens utilisateurs'), S('GP03-F004', 'Conversion des pilotes'), S('GP03-F005', 'Coût du test'), G.budgetRestant],
  GP04: [S('GP04-F002', 'Pièces de constitution'), G.budgetRestant, S('GP04-F004', 'Autonomie (runway)'), S('GP04-F005', 'Délai du produit minimal'), S('GP04-F003', 'Capital et financements reçus'), G.jalons],
  GP05: [S('GP05-F002', 'Autonomie (runway)'), S('GP05-F003', 'Revenu récurrent (MRR) et attrition'), S('GP05-F004', 'Coût d’acquisition (CAC)'), N('Marge', 'Chiffre d’affaires et coûts du produit non rattachés au projet.'), S('GP05-F005', 'Défauts et livraisons'), G.cash],
  GP06: [N('Chiffre d’affaires et marge brute', 'Ventes du point de vente non rattachées au projet.'), S('GP06-F005', 'Rotation et stock dormant'), S('GP06-F006', 'Besoin en fonds de roulement'), S('GP06-F004', 'Écart de caisse'), S('GP06-F001', 'Seuil applicable'), G.cash],
  GP07: [S('GP07-F004', 'Honoraires encaissés et créances'), S('GP07-F003', 'Taux d’occupation'), S('GP07-F005', 'Revenu par heure et marge'), N('Renouvellement', 'Missions renouvelées non suivies.'), G.cash],
  GP08: [G.coutBudget, G.jalons, S('GP08-F004', 'Coût final et gain (ROI prévu / réel)'), S('GP08-F007', 'Bénéfices réalisés'), S('GP08-F008', 'Trésorerie et BFR'), G.cash],
  GP09: [S('GP09-F005', 'Taux de rendement synthétique (TRS)'), S('GP09-F006', 'Coût de production unitaire'), S('GP09-F004', 'Rebuts et non-conformités'), S('GP09-F001', 'Capacité'), G.coutRealise, G.jalons],
  GP10: [S('GP10-F005', 'Pièces du dossier'), S('GP10-F003', 'Apports confirmés'), S('GP10-F004', 'Écart de change'), G.coutRealise, G.cash, S('GP10-F006', 'Transferts en attente')],
  GP11: [
    T('Coût rendu', 'Opérations rattachées', (t) => { const xs = t.operations.map((o) => o.coutRendu).filter((x) => typeof x === 'number'); return xs.length ? value(xs.reduce((s, x) => s + x, 0), t.devise, `${xs.length} opération(s)`) : absent('Aucune opération avec son coût rendu.'); }),
    T('Marge', 'Opérations rattachées', (t) => { const xs = t.operations.map((o) => o.marge).filter((x) => typeof x === 'number'); return xs.length ? value(xs.reduce((s, x) => s + x, 0), t.devise, null) : absent('Aucune opération avec sa marge.'); }),
    T('Encours payé / engagé', 'Opérations rattachées', (t) => (t.operations.length ? value(t.operations.reduce((s, o) => s + (o.paye ?? 0), 0), t.devise, `Engagé : ${t.operations.reduce((s, o) => s + (o.engage ?? 0), 0)}`) : absent('Aucune opération rattachée.'))),
    T('Dossier douanier non apuré', 'Apurement', (t) => value(t.apurement?.statut ?? null, null, null)),
    G.jalons,
  ],
  GP12: [
    T('Chiffre d’affaires export et marge nette', 'Performance du dossier d’export', (t) => (t.marge?.marge == null ? absent('Chiffre d’affaires ou coûts de l’export non saisis.') : value(t.marge.marge, t.devise, t.marge.taux == null ? null : `Taux ${t.marge.taux}`))),
    T('Créance en cours', 'Factures de vente des opérations', (t) => (t.creance ? value(t.creance.open, t.devise, `Facturé ${t.creance.invoiced}, payé ${t.creance.paid}`) : absent('Aucune facture de vente sur les opérations suivies.'))),
    T('Rapatriement', 'Dossier d’export', (t) => (t.rapatriement?.statut === 'non_ouvert' ? absent('Fait générateur non daté.') : value(t.rapatriement?.statut ?? null, null, t.rapatriement?.echeance ?? null))),
    N('Délai d’encaissement', 'Date de règlement par facture d’export non rapprochée.'),
    N('Litiges', 'Aucun suivi de litige dans le dossier d’export.'),
  ],
};

export async function projectKpis(prisma, ctx, projectId, { du = null, au = null } = {}) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const model = project.dossier?.model ?? null;
  const list = KPI_CATALOGUE[model];
  // GP01 has its own panel (the register); a project without a model has no list to show.
  if (!list) return { applicable: false, modele: model };
  const from = du ? new Date(`${du}T00:00:00.000Z`) : null;
  const to = au ? new Date(`${au}T23:59:59.999Z`) : null;
  const [budget, fundings, expenses, milestones] = await Promise.all([
    budgetView(prisma, ctx, projectId),
    prisma.finBusinessProjectFunding.findMany({ where: { projectId }, select: { amount: true, currency: true, status: true, expectedAt: true, createdAt: true } }),
    prisma.finBusinessProjectExpense.findMany({ where: { projectId }, select: { amount: true, currency: true, paidAt: true } }),
    prisma.finBusinessProjectMilestone.findMany({ where: { projectId }, select: { status: true, dueAt: true } }),
  ]);
  const same = (x) => x.currency === project.currency;
  const recus = fundings.filter((x) => x.status === 'received' && inPeriod(x.expectedAt ?? x.createdAt, from, to));
  const payes = expenses.filter((x) => x.paidAt && inPeriod(x.paidAt, from, to));
  const jalons = milestones.filter((m) => m.status !== 'rejected' && (!from && !to ? true : inPeriod(m.dueAt, from, to)));
  const hyp = (project.dossier?.hypotheses ?? []).filter((h) => h.criticality === 'elevee');
  const sheet = modelSheetOf(project);
  const sections = sheet ? Object.fromEntries(modelChecks(sheet, project.modelFile ?? {}).map((r) => [r.id, r])) : {};
  const trade = ['GP02', 'GP11', 'GP12'].includes(model) ? await tradeView(prisma, ctx, projectId) : null;
  const facts = {
    devise: project.currency,
    budget: budget.bases,
    recu: recus.filter(same).reduce((s, x) => s + x.amount, 0),
    paye: payes.filter(same).reduce((s, x) => s + x.amount, 0),
    flux: recus.length + payes.length,
    autreDevise: [...recus, ...payes].some((x) => !same(x)),
    jalons: { total: jalons.length, acceptes: jalons.filter((m) => m.status === 'accepted').length },
    hyp: { critiques: hyp.length, confirmees: hyp.filter((h) => h.decision === 'confirmee').length },
    sections,
    trade: trade?.applicable ? trade : null,
  };
  const indicateurs = list.map((k, i) => ({ cle: `${model}-K${i + 1}`, libelle: k.libelle, formule: k.formule, source: k.source, ...k.get(facts) }));
  return { applicable: true, modele: model, periode: { du, au }, devise: project.currency, indicateurs, sectionsConnues: sheet ? SHEETS[sheet].map((s) => s.id) : [] };
}
