import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

// Lot S (2026-12-07): Startups — modèle et capital (public_cible 04_FINCLUDIA_Startuppeurs_Startups).
//   ECR-0057  Proposition de valeur — versioned; its proofs are hypotheses of the validation workshop.
//             « aucun score d'adéquation inventé »: what has no validated proof is shown as an hypothesis.
//   ECR-0058  Modèle économique — revenue sources, fixed costs, partners, channels, growth assumptions;
//   ECR-0209  Modèle économique et prix — « résultat prévisionnel = produits − coûts sur horizon »,
//             marge contributive, seuil de rentabilité (MES-0242 to MES-0245), « Tester prix ».
//   ECR-0069  Registre des associés — the cap table counted from the issues; « somme parts > total autorisé :
//             erreur »; « Simuler émission »; « conformité statutaire à confirmer hors FINCLUDIA ».
// Amounts: integers in the smallest unit of the organisation's currency, as everywhere.

export const SHAREHOLDER_CATEGORIES = ['fondateur', 'associe', 'investisseur', 'salarie', 'autre'];
const VALIDATED = 'validee';

// ---- ECR-0057: the value proposition -------------------------------------------------------------

async function hypothesesOf(prisma, businessId) {
  return prisma.finBusinessHypothesis.findMany({ where: { businessId }, select: { id: true, kind: true, statement: true, test: true, result: true, status: true, testedAt: true } });
}

// The card of one version: its proofs as they are NOW, and what is not demonstrated.
function propositionCard(row, hypotheses) {
  const byId = new Map(hypotheses.map((h) => [h.id, h]));
  const ids = Array.isArray(row.evidence) ? row.evidence : [];
  const proofs = ids.map((id) => byId.get(id)).filter(Boolean);
  const validated = proofs.filter((h) => h.status === VALIDATED);
  const has = (kinds) => validated.some((h) => kinds.includes(h.kind));
  // Each part of the promise is demonstrated by a validated hypothesis of its own nature.
  const nonDemontres = [
    ...(has(['marche']) ? [] : ['segment']),
    ...(has(['probleme']) ? [] : ['probleme']),
    ...(has(['solution', 'prix', 'canal', 'autre']) ? [] : ['benefice']),
  ];
  return {
    id: row.id,
    version: row.version,
    segment: row.segment,
    probleme: row.problem,
    benefice: row.benefit,
    creeLe: row.createdAt,
    preuves: proofs,
    // « Preuve supprimée : mise à jour fiabilité. »
    preuvesSupprimees: ids.length - proofs.length,
    nonDemontres,
    // « Aucune expérience : mention « hypothèse ». »
    statut: validated.length === 0 ? 'hypothese' : nonDemontres.length === 0 ? 'demontree' : 'partielle',
  };
}

export async function valueProposition(prisma, { business }) {
  const [rows, hypotheses] = await Promise.all([
    prisma.finBusinessValueProposition.findMany({ where: { businessId: business.id }, orderBy: { version: 'desc' } }),
    hypothesesOf(prisma, business.id),
  ]);
  const versions = rows.map((row) => propositionCard(row, hypotheses));
  return { actuelle: versions[0] ?? null, versions, hypotheses };
}

export async function saveValueProposition(prisma, ctx, body) {
  const hypotheses = await hypothesesOf(prisma, ctx.business.id);
  const known = new Set(hypotheses.map((h) => h.id));
  const evidence = [...new Set(body.preuves ?? [])];
  // « identifiant existant, même espace et accessible »
  if (evidence.some((id) => !known.has(id))) throw new HttpError(422, 'Unknown proof', { reason: 'proofUnknown' });
  const last = await prisma.finBusinessValueProposition.findFirst({ where: { businessId: ctx.business.id }, orderBy: { version: 'desc' }, select: { version: true } });
  // « version courante »: whoever saves from an older version is told, never overwrites silently.
  if (body.versionAttendue !== undefined && (last?.version ?? 0) !== body.versionAttendue) {
    throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict', version: last?.version ?? 0 });
  }
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessValueProposition.create({
      data: { businessId: ctx.business.id, version: (last?.version ?? 0) + 1, segment: body.segment, problem: body.probleme, benefit: body.benefice, evidence, authorId: ctx.member.userId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startup.proposition.saved', objectType: 'valueProposition', objectId: row.id, details: { version: row.version } });
    return propositionCard(row, hypotheses);
  });
}

// ---- ECR-0058 / ECR-0209: the business model ----------------------------------------------------

const sum = (list, fn) => list.reduce((total, item) => total + fn(item), 0);
const round = (value) => Math.round(value);

/**
 * The forecast of a scenario, month by month (MES-0243), and its thresholds (MES-0242, MES-0244,
 * MES-0245). `override` = { ligne, prix } for « Tester prix » (nothing is written).
 */
export function modelFigures(scenario, override = null) {
  const revenues = (Array.isArray(scenario.revenues) ? scenario.revenues : []).map((line, index) =>
    override && override.ligne === index ? { ...line, price: override.prix } : line,
  );
  const fixedCosts = Array.isArray(scenario.costs) ? scenario.costs : [];
  const fixes = sum(fixedCosts, (c) => c.amount ?? 0);
  // « Unité de revenu absente : prévision bloquée. »
  const usable = revenues.filter((line) => line.unit && line.price > 0 && line.volume >= 0);
  if (usable.length === 0) {
    return { bloque: true, raison: 'uniteRevenuAbsente', fixesMensuelles: fixes, offres: [], mois: [], totaux: null, seuils: null, dependances: [] };
  }
  const growth = (scenario.monthlyGrowth ?? 0) / 100;
  const horizon = scenario.horizonMonths ?? 12;
  let cumul = -(scenario.launchBudget ?? 0);
  let pointMort = null;
  const mois = [];
  for (let m = 0; m < horizon; m += 1) {
    const factor = (1 + growth) ** m;
    const ventes = sum(usable, (l) => l.volume * factor * l.price);
    const variables = sum(usable, (l) => l.volume * factor * (l.unitCost ?? 0));
    const resultat = ventes - variables - fixes;
    cumul += resultat;
    if (pointMort === null && cumul >= 0) pointMort = m + 1;
    mois.push({ mois: m + 1, ventes: round(ventes), coutsVariables: round(variables), fixes, resultat: round(resultat), cumul: round(cumul) });
  }
  const ventes = sum(mois, (r) => r.ventes);
  const variables = sum(mois, (r) => r.coutsVariables);
  const tauxMarge = ventes > 0 ? (ventes - variables) / ventes : null;
  const offres = usable.map((l) => {
    // MES-0242: marge sur coût variable unitaire; « si ≤ 0 : seuil inaccessible par le volume ».
    const marge = l.price - (l.unitCost ?? 0);
    return {
      libelle: l.label,
      unite: l.unit,
      prix: l.price,
      coutUnitaire: l.unitCost ?? 0,
      margeUnitaire: marge,
      // MES-0244, for this offer alone: charges fixes / (prix − coût variable unitaire), units a month.
      seuilUnites: marge > 0 ? Math.ceil(fixes / marge) : null,
      seuilAtteignable: marge > 0,
      // Same growth for every offer: its share of the sales is its share of the first month.
      partVentes: ventes > 0 ? (l.volume * l.price) / sum(usable, (o) => o.volume * o.price) : null,
    };
  });
  // Critical dependencies: partners declared critical, one offer making most of the sales, one channel only.
  const dependances = [
    ...(Array.isArray(scenario.partners) ? scenario.partners.filter((p) => p.critical).map((p) => ({ type: 'partenaire', libelle: p.name })) : []),
    ...offres.filter((o) => offres.length > 1 && o.partVentes !== null && o.partVentes >= 0.8).map((o) => ({ type: 'offre', libelle: o.libelle })),
    ...(Array.isArray(scenario.channels) && scenario.channels.length === 1 ? [{ type: 'canal', libelle: scenario.channels[0] }] : []),
  ];
  return {
    bloque: false,
    raison: null,
    fixesMensuelles: fixes,
    offres,
    mois,
    totaux: {
      ventes,
      coutsVariables: variables,
      fixes: fixes * horizon,
      // « Résultat prévisionnel = produits − coûts sur horizon »
      resultat: ventes - variables - fixes * horizon,
      // ECR-0209: the launch budget, then the receipts and disbursements (no payment delay assumed).
      budgetLancement: scenario.launchBudget ?? null,
      recettes: ventes,
      decaissements: variables + fixes * horizon + (scenario.launchBudget ?? 0),
      tresorerieFin: mois.at(-1).cumul,
    },
    seuils: {
      tauxMarge,
      // MES-0245: charges fixes / taux de marge, a month; impossible when the contribution is not positive.
      seuilCaMensuel: tauxMarge !== null && tauxMarge > 0 ? round(fixes / tauxMarge) : null,
      atteignable: tauxMarge !== null && tauxMarge > 0,
      moisPointMort: pointMort,
    },
    dependances,
  };
}

const scenarioView = (row, override) => ({
  id: row.id,
  nom: row.name,
  version: row.version,
  revenus: row.revenues,
  couts: row.costs,
  partenaires: row.partners,
  canaux: row.channels,
  hypothesesCroissance: row.growth,
  croissanceMensuelle: row.monthlyGrowth,
  horizonMois: row.horizonMonths,
  budgetLancement: row.launchBudget,
  persona: row.persona,
  tailleMarche: row.marketSize,
  modifieLe: row.updatedAt,
  // TST-00120: validated by the manager at a version; any later change makes it stale (« à revalider »).
  validation: { versionValidee: row.validatedVersion ?? null, le: row.validatedAt ?? null, par: row.validatedById ?? null, valide: row.validatedVersion !== null && row.validatedVersion !== undefined && row.validatedVersion === row.version, aRevalider: row.validatedVersion !== null && row.validatedVersion !== undefined && row.validatedVersion !== row.version },
  resultats: modelFigures(row, override),
});

const toRow = (body) => ({
  ...(body.nom !== undefined ? { name: body.nom } : {}),
  ...(body.revenus !== undefined ? { revenues: body.revenus } : {}),
  ...(body.couts !== undefined ? { costs: body.couts } : {}),
  ...(body.partenaires !== undefined ? { partners: body.partenaires } : {}),
  ...(body.canaux !== undefined ? { channels: body.canaux } : {}),
  ...(body.hypothesesCroissance !== undefined ? { growth: body.hypothesesCroissance } : {}),
  ...(body.croissanceMensuelle !== undefined ? { monthlyGrowth: body.croissanceMensuelle } : {}),
  ...(body.horizonMois !== undefined ? { horizonMonths: body.horizonMois } : {}),
  ...(body.budgetLancement !== undefined ? { launchBudget: body.budgetLancement } : {}),
  ...(body.persona !== undefined ? { persona: body.persona } : {}),
  ...(body.tailleMarche !== undefined ? { marketSize: body.tailleMarche } : {}),
});

/** Every scenario with its figures: « Comparer modèles » reads them side by side. */
export async function businessModels(prisma, { business }) {
  const rows = await prisma.finBusinessModelScenario.findMany({ where: { businessId: business.id }, orderBy: { createdAt: 'asc' } });
  return { scenarios: rows.map((row) => scenarioView(row)), devise: business.currency };
}

const ownScenario = async (prisma, businessId, id) => {
  const row = await prisma.finBusinessModelScenario.findFirst({ where: { id, businessId } });
  if (!row) throw new HttpError(404, 'Not found');
  return row;
};

export async function createScenario(prisma, ctx, body) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessModelScenario.create({
      data: { businessId: ctx.business.id, revenues: [], costs: [], partners: [], channels: [], ...toRow(body) },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startup.model.created', objectType: 'modelScenario', objectId: row.id, details: { name: row.name } });
    return scenarioView(row);
  });
}

export async function updateScenario(prisma, ctx, id, body) {
  const current = await ownScenario(prisma, ctx.business.id, id);
  const { version, ...fields } = body;
  if (version !== undefined && version !== current.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict', version: current.version });
  return prisma.$transaction(async (tx) => {
    // Conditional on the version read: two people saving at once cannot both win.
    const { count } = await tx.finBusinessModelScenario.updateMany({ where: { id, version: current.version }, data: { ...toRow(fields), version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startup.model.updated', objectType: 'modelScenario', objectId: id, details: { fields: Object.keys(fields) } });
    return scenarioView(await tx.finBusinessModelScenario.findUnique({ where: { id } }));
  });
}

/** TST-00120: the manager validates the forecast as it stands; an empty forecast has nothing to validate. */
export async function validateScenario(prisma, ctx, id, now = new Date()) {
  const current = await ownScenario(prisma, ctx.business.id, id);
  if (!Array.isArray(current.revenues) || current.revenues.length === 0) throw new HttpError(422, 'A forecast without revenue lines is not validated', { reason: 'scenarioEmpty' });
  if (current.validatedVersion === current.version) throw new HttpError(409, 'This version is already validated', { reason: 'alreadyValidated' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessModelScenario.update({ where: { id }, data: { validatedAt: now, validatedById: ctx.member.userId, validatedVersion: current.version } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startup.model.validated', objectType: 'modelScenario', objectId: id, details: { version: current.version } });
    return scenarioView(row);
  });
}

export async function deleteScenario(prisma, ctx, id) {
  await ownScenario(prisma, ctx.business.id, id);
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessModelScenario.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startup.model.deleted', objectType: 'modelScenario', objectId: id });
  });
  return { deleted: true };
}

/** « Tester prix »: the same figures with another price for one offer. Nothing is written. */
export async function testPrice(prisma, ctx, id, { ligne, prix }) {
  const row = await ownScenario(prisma, ctx.business.id, id);
  if (!Array.isArray(row.revenues) || !row.revenues[ligne]) throw new HttpError(422, 'No such offer', { reason: 'offerUnknown' });
  return { avant: modelFigures(row), apres: modelFigures(row, { ligne, prix }) };
}

const cell = (v) => {
  if (v === null || v === undefined) return '';
  let text = String(v);
  // A cell opened by a spreadsheet never starts a formula.
  if (/^[=+\-@]/.test(text) && typeof v === 'string') text = `'${text}`;
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csv = (head, rows) => `﻿${[head.join(';'), ...rows.map((r) => r.map(cell).join(';'))].join('\n')}\n`;

export async function scenarioCsv(prisma, ctx, id) {
  const row = await ownScenario(prisma, ctx.business.id, id);
  const figures = modelFigures(row);
  return csv(
    ['scenario', 'mois', 'ventes', 'couts_variables', 'charges_fixes', 'resultat', 'tresorerie_cumulee'],
    figures.mois.map((m) => [row.name, m.mois, m.ventes, m.coutsVariables, m.fixes, m.resultat, m.cumul]),
  );
}

// ---- ECR-0069: the shareholders' register ------------------------------------------------------

async function loadCapTable(prisma, businessId) {
  const [capital, holders, issues] = await Promise.all([
    prisma.finBusinessCapital.findUnique({ where: { businessId } }),
    prisma.finBusinessShareholder.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' } }),
    prisma.finBusinessShareIssue.findMany({ where: { businessId }, orderBy: [{ issuedOn: 'asc' }, { createdAt: 'asc' }] }),
  ]);
  return { capital, holders, issues };
}

function capTableView({ capital, holders, issues }) {
  const emises = sum(issues, (i) => i.shares);
  const byHolder = new Map(holders.map((h) => [h.id, 0]));
  for (const issue of issues) byHolder.set(issue.shareholderId, (byHolder.get(issue.shareholderId) ?? 0) + issue.shares);
  const associes = holders.map((h) => ({
    id: h.id,
    nom: h.name,
    categorie: h.category,
    parts: byHolder.get(h.id) ?? 0,
    // null, not 0 %, before any share is issued.
    pourcentage: emises > 0 ? (byHolder.get(h.id) ?? 0) / emises : null,
  }));
  const parCategorie = SHAREHOLDER_CATEGORIES.map((categorie) => {
    const parts = sum(associes.filter((a) => a.categorie === categorie), (a) => a.parts);
    return { categorie, parts, pourcentage: emises > 0 ? parts / emises : null };
  }).filter((row) => row.parts > 0);
  const nameOf = new Map(holders.map((h) => [h.id, h.name]));
  return {
    capital: capital ? { partsAutorisees: capital.authorizedShares, nominal: capital.nominal, version: capital.version } : null,
    partsEmises: emises,
    partsDisponibles: capital ? capital.authorizedShares - emises : null,
    associes,
    parCategorie,
    emissions: issues.map((i) => ({ id: i.id, associeId: i.shareholderId, associe: nameOf.get(i.shareholderId) ?? null, parts: i.shares, date: i.issuedOn, prixParPart: i.pricePerShare, note: i.note })),
    // « conformité statutaire à confirmer hors FINCLUDIA »
    avertissement: 'conformiteStatutaire',
  };
}

export async function capTable(prisma, { business }) {
  return capTableView(await loadCapTable(prisma, business.id));
}

export async function setCapital(prisma, ctx, body) {
  const current = await loadCapTable(prisma, ctx.business.id);
  const emises = sum(current.issues, (i) => i.shares);
  // « Somme parts > total autorisé : erreur. »
  if (body.partsAutorisees < emises) throw new HttpError(422, 'Fewer than the shares issued', { reason: 'sharesOverAuthorized', emises });
  if (current.capital && body.version !== undefined && body.version !== current.capital.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessCapital.upsert({
      where: { businessId: ctx.business.id },
      create: { businessId: ctx.business.id, authorizedShares: body.partsAutorisees, nominal: body.nominal ?? null },
      update: { authorizedShares: body.partsAutorisees, nominal: body.nominal ?? null, version: { increment: 1 } },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'captable.capital.set', objectType: 'organisation', objectId: ctx.business.id, details: { authorizedShares: body.partsAutorisees } });
  });
  return capTable(prisma, ctx);
}

export async function addShareholder(prisma, ctx, body) {
  await prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessShareholder.create({ data: { businessId: ctx.business.id, name: body.nom, category: body.categorie } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'captable.shareholder.added', objectType: 'shareholder', objectId: row.id, details: { category: row.category } });
  });
  return capTable(prisma, ctx);
}

export async function issueShares(prisma, ctx, body) {
  const holder = await prisma.finBusinessShareholder.findFirst({ where: { id: body.associeId, businessId: ctx.business.id } });
  if (!holder) throw new HttpError(404, 'Not found');
  return prisma.$transaction(async (tx) => {
    // Read and checked inside the transaction, the capital row locked: two issues at once cannot both pass.
    const [capital] = await tx.$queryRaw`SELECT authorizedShares FROM fin_business_capital WHERE businessId = ${ctx.business.id} FOR UPDATE`;
    if (!capital) throw new HttpError(422, 'Set the authorised shares first', { reason: 'capitalMissing' });
    const { _sum } = await tx.finBusinessShareIssue.aggregate({ where: { businessId: ctx.business.id }, _sum: { shares: true } });
    const emises = _sum.shares ?? 0;
    if (emises + body.parts > Number(capital.authorizedShares)) {
      throw new HttpError(422, 'More than the authorised shares', { reason: 'sharesOverAuthorized', disponibles: Number(capital.authorizedShares) - emises });
    }
    const issue = await tx.finBusinessShareIssue.create({
      data: { businessId: ctx.business.id, shareholderId: holder.id, shares: body.parts, issuedOn: new Date(body.date), pricePerShare: body.prixParPart ?? null, note: body.note ?? null, authorId: ctx.member.userId },
    });
    // « Changement d'actionnariat : journal audit. »
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'captable.shares.issued', objectType: 'shareIssue', objectId: issue.id, details: { shareholderId: holder.id, shares: body.parts } });
    return capTableView(await loadCapTable(tx, ctx.business.id));
  });
}

/** An issue entered by mistake is withdrawn, with its reason in the journal. */
export async function cancelIssue(prisma, ctx, id, reason) {
  const issue = await prisma.finBusinessShareIssue.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!issue) throw new HttpError(404, 'Not found');
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessShareIssue.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'captable.shares.cancelled', objectType: 'shareIssue', objectId: id, details: { shareholderId: issue.shareholderId, shares: issue.shares, reason } });
  });
  return capTable(prisma, ctx);
}

/** « Simuler émission »: who holds what after a new issue. Nothing is written. */
export async function simulateIssue(prisma, ctx, body) {
  const data = await loadCapTable(prisma, ctx.business.id);
  const before = capTableView(data);
  if (body.associeId && !data.holders.some((h) => h.id === body.associeId)) throw new HttpError(404, 'Not found');
  const target = body.associeId ?? '__nouveau__';
  const emisesApres = before.partsEmises + body.parts;
  const lignes = [
    ...before.associes.map((a) => {
      const partsApres = a.parts + (a.id === target ? body.parts : 0);
      return { id: a.id, nom: a.nom, partsAvant: a.parts, pourcentageAvant: a.pourcentage, partsApres, pourcentageApres: partsApres / emisesApres };
    }),
    ...(body.associeId ? [] : [{ id: null, nom: body.nouveauNom ?? null, partsAvant: 0, pourcentageAvant: null, partsApres: body.parts, pourcentageApres: body.parts / emisesApres }]),
  ];
  return {
    parts: body.parts,
    partsEmisesAvant: before.partsEmises,
    partsEmisesApres: emisesApres,
    depasseAutorisees: before.capital ? emisesApres > before.capital.partsAutorisees : null,
    // Post-money at the price of the new shares, when a price is given (ECR-0302: same reading).
    valorisationPostMoney: body.prixParPart ? emisesApres * body.prixParPart : null,
    levee: body.prixParPart ? body.parts * body.prixParPart : null,
    dilution: emisesApres > 0 ? body.parts / emisesApres : null,
    lignes,
  };
}

export async function capTableCsv(prisma, ctx) {
  const view = await capTable(prisma, ctx);
  return csv(
    ['associe', 'categorie', 'parts', 'pourcentage'],
    view.associes.map((a) => [a.nom, a.categorie, a.parts, a.pourcentage === null ? '' : (a.pourcentage * 100).toFixed(2)]),
  );
}
