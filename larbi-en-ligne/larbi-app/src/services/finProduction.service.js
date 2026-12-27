import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { stockLots } from './finBusinessPilot.service.js';
import { materialYield } from './finProductionMeasures.service.js';
import {
  CALENDARS_VERSION,
  MATERIAL_SHORTAGE_POLICY,
  OPEN_WORK_ORDER,
  PRODUCTION_CALENDARS,
  QUALITY_CAUSES,
  QUALITY_CAUSES_VERSION,
  SITE_PARENT_KIND,
} from '../constants/finProduction.js';

/**
 * Lot P (2026-12-06): the PMI's production, on the screens of the client's public_cible files.
 *
 *   ECR-0110  sites, ateliers, lignes — « arborescence site > atelier > ligne, responsable, capacité »;
 *   ECR-0111 / ECR-0235  nomenclatures versionnées — « coût standard matière = Σ(qté normative × coût
 *             standard) ; version datée et unité cohérente », « + coût de perte documenté »;
 *   ECR-0112 / ECR-0234  ordres de fabrication — « planifier ; lancer ; clore avec preuve », « réserver
 *             matières et capacité, distinguer prévu, en cours, terminé, annulé »; « disponibilité matière :
 *             disponible = stock physique − réservations confirmées ; manque = max(0, besoin − disponible) »;
 *   ECR-0113  consommations — « valider sortie ; retour stock ; voir écarts », « consommation réelle −
 *             standard × volumes comparables, traçabilité lot, mouvements non dupliqués »;
 *   ECR-0115 / ECR-0239  qualité — « taux rebut = rebuts / traités ; isoler retouches ».
 *
 * A consumption IS a stock movement of the lot it is drawn from (an `out`, or a `return`), tied to its
 * order: the stock, its lots and their values stay the one source (no double count purchase/consumption,
 * ECR-0235). Closing an order puts its good quantity in stock as a lot whose cost is the cost of the
 * materials it consumed — the material cost only: labour and overheads are not in it (said on screen).
 */

const round3 = (n) => Math.round(n * 1000) / 1000;
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) => Math.round(n);
const pct = (part, whole) => (whole > 0 ? round2((part / whole) * 100) : null);

// ---- reading -------------------------------------------------------------------------------------

export async function loadAll(prisma, businessId) {
  const [sites, items, moves, boms, orders, checks] = await Promise.all([
    prisma.finBusinessProductionSite.findMany({ where: { businessId }, orderBy: [{ createdAt: 'asc' }] }),
    prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null }, orderBy: { name: 'asc' } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId }, orderBy: { movedAt: 'asc' } }),
    prisma.finBusinessBom.findMany({ where: { businessId }, include: { lines: true }, orderBy: [{ createdAt: 'asc' }] }),
    prisma.finBusinessWorkOrder.findMany({ where: { businessId }, orderBy: [{ startAt: 'asc' }, { createdAt: 'asc' }] }),
    prisma.finBusinessQualityCheck.findMany({ where: { businessId }, orderBy: { checkedAt: 'desc' } }),
  ]);
  return { sites, items, moves, boms, orders, checks };
}

/** The cost of one unit of a lot, unrounded (null when nothing is left to carry the cost). */
const unitCostOf = (lot) => (lot && lot.net > 0 && lot.totalCost !== null && lot.totalCost !== undefined ? lot.totalCost / lot.net : null);

/** The standard material cost of a BOM, per unit of finished product (ECR-0111, ECR-0235). */
export function bomStandardCost(bom, itemName = (id) => id) {
  const missing = bom.lines.filter((line) => line.standardCost === null || line.standardCost === undefined).map((line) => itemName(line.componentId));
  if (bom.lines.length === 0 || missing.length > 0) return { matiere: null, pertes: null, total: null, manquants: missing };
  const matiere = bom.lines.reduce((sum, line) => sum + line.quantity * line.standardCost, 0);
  const pertes = bom.lossRate ? (matiere * bom.lossRate) / 100 : 0;
  return { matiere: money(matiere), pertes: money(pertes), total: money(matiere + pertes), manquants: [] };
}

/** « Comparer » (ECR-0111): what changed from the previous version of the same product. */
function compareBoms(previous, bom, itemName) {
  if (!previous) return null;
  const before = new Map(previous.lines.map((line) => [line.componentId, line]));
  const after = new Map(bom.lines.map((line) => [line.componentId, line]));
  const ajoutes = bom.lines.filter((line) => !before.has(line.componentId)).map((line) => ({ composant: itemName(line.componentId), quantite: line.quantity }));
  const retires = previous.lines.filter((line) => !after.has(line.componentId)).map((line) => ({ composant: itemName(line.componentId), quantite: line.quantity }));
  const modifies = bom.lines
    .filter((line) => before.has(line.componentId))
    .map((line) => ({ line, old: before.get(line.componentId) }))
    .filter(({ line, old }) => line.quantity !== old.quantity || (line.standardCost ?? null) !== (old.standardCost ?? null))
    .map(({ line, old }) => ({ composant: itemName(line.componentId), quantiteAvant: old.quantity, quantiteApres: line.quantity, coutAvant: old.standardCost ?? null, coutApres: line.standardCost ?? null }));
  const costBefore = bomStandardCost(previous).total;
  const costAfter = bomStandardCost(bom).total;
  return {
    versionPrecedente: previous.version,
    ajoutes,
    retires,
    modifies,
    pertesAvant: previous.lossRate ?? null,
    pertesApres: bom.lossRate ?? null,
    ecartCout: costBefore === null || costAfter === null ? null : costAfter - costBefore,
  };
}

/**
 * Everything the production screens show, computed once. `withValues`: the costs and values, for those
 * who read the figures (DRT-007: the storekeeper sees quantities, never amounts).
 */
export function buildProductionView({ sites, items, moves, boms, orders, checks }, { withValues, now = new Date() }) {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const itemName = (id) => itemById.get(id)?.name ?? '—';
  const lots = stockLots(moves);
  const lotById = new Map(lots.map((lot) => [lot.id, lot]));
  const physical = new Map();
  for (const lot of lots) physical.set(lot.itemId, (physical.get(lot.itemId) ?? 0) + Math.max(0, lot.remaining));
  // The lines in a stable order (the base gives none): by component name.
  const byName = (a, b) => itemName(a.componentId).localeCompare(itemName(b.componentId), 'fr');
  boms = boms.map((bom) => ({ ...bom, lines: [...bom.lines].sort(byName) }));
  const bomById = new Map(boms.map((bom) => [bom.id, bom]));
  const siteById = new Map(sites.map((site) => [site.id, site]));
  const valueOf = (move) => {
    const cost = unitCostOf(lotById.get(move.lotId));
    return cost === null ? null : move.quantity * cost;
  };

  // What each order drew (out) and gave back (return), by component, with its value.
  const drawn = new Map();
  for (const move of moves) {
    if (!move.workOrderId || (move.kind !== 'out' && move.kind !== 'return')) continue;
    const sign = move.kind === 'out' ? 1 : -1;
    const byItem = drawn.get(move.workOrderId) ?? new Map();
    const row = byItem.get(move.itemId) ?? { quantity: 0, value: 0, valued: true };
    row.quantity += sign * move.quantity;
    const value = valueOf(move);
    if (value === null) row.valued = false;
    else row.value += sign * value;
    byItem.set(move.itemId, row);
    drawn.set(move.workOrderId, byItem);
  }

  // Needs of an order: the normative quantity × the volume × (1 + losses).
  const needsOf = (order, volume) => {
    const bom = order.bomId ? bomById.get(order.bomId) : null;
    if (!bom) return new Map();
    const factor = 1 + (bom.lossRate ?? 0) / 100;
    return new Map(bom.lines.map((line) => [line.componentId, { quantity: line.quantity * volume * factor, line }]));
  };

  // « Réservations confirmées »: what the open orders still have to draw, the earlier ones first.
  const reserved = new Map();
  const reservationsBefore = new Map();
  for (const order of orders.filter((o) => OPEN_WORK_ORDER.includes(o.status))) {
    reservationsBefore.set(order.id, new Map(reserved));
    const used = drawn.get(order.id) ?? new Map();
    for (const [componentId, need] of needsOf(order, order.targetQuantity)) {
      const left = Math.max(0, need.quantity - (used.get(componentId)?.quantity ?? 0));
      reserved.set(componentId, (reserved.get(componentId) ?? 0) + left);
    }
  }

  const checksOf = new Map();
  for (const check of checks) checksOf.set(check.workOrderId, [...(checksOf.get(check.workOrderId) ?? []), check]);
  const qualityOf = (list = []) => {
    const traites = round3(list.reduce((sum, c) => sum + c.processed, 0));
    const rebuts = round3(list.reduce((sum, c) => sum + c.scrap, 0));
    const retouches = round3(list.reduce((sum, c) => sum + c.rework, 0));
    return { controles: list.length, traites, rebuts, retouches, tauxRebut: pct(rebuts, traites), tauxRetouche: pct(retouches, traites) };
  };

  const ordres = orders.map((order) => {
    const bom = order.bomId ? bomById.get(order.bomId) : null;
    const used = drawn.get(order.id) ?? new Map();
    const open = OPEN_WORK_ORDER.includes(order.status);
    const produced = order.status === 'done' ? (order.goodQuantity ?? 0) + (order.scrapQuantity ?? 0) : null;
    const planned = needsOf(order, order.targetQuantity);
    const actual = produced === null ? null : needsOf(order, produced);
    const before = reservationsBefore.get(order.id) ?? new Map();
    const components = [...new Set([...planned.keys(), ...used.keys()])].sort((a, b) => itemName(a).localeCompare(itemName(b), 'fr'));
    const matieres = components.map((componentId) => {
      const need = planned.get(componentId);
      const got = used.get(componentId) ?? { quantity: 0, value: 0, valued: true };
      const standard = actual?.get(componentId)?.quantity ?? null;
      const standardCost = need?.line.standardCost ?? null;
      const row = {
        componentId,
        composant: itemName(componentId),
        unite: itemById.get(componentId)?.unit ?? null,
        horsNomenclature: !need,
        prevu: need ? round3(need.quantity) : null,
        consomme: round3(got.quantity),
        // ECR-0113: « consommation réelle − standard × volumes comparables » — once the volume is known.
        standardVolumeReel: standard === null ? null : round3(standard),
        ecart: standard === null ? null : round3(got.quantity - standard),
      };
      if (open && need) {
        const left = Math.max(0, need.quantity - got.quantity);
        const available = Math.max(0, (physical.get(componentId) ?? 0) - (before.get(componentId) ?? 0));
        row.besoinRestant = round3(left);
        row.disponible = round3(available);
        row.manque = round3(Math.max(0, left - available));
      }
      if (withValues) {
        row.coutStandard = standardCost;
        row.valeurConsommee = got.valued ? money(got.value) : null;
        row.valeurStandard = standard !== null && standardCost !== null ? money(standard * standardCost) : null;
        row.ecartValeur = row.valeurConsommee !== null && row.valeurStandard !== null ? row.valeurConsommee - row.valeurStandard : null;
      }
      return row;
    });
    const materialValue = [...used.values()].every((row) => row.valued) ? money([...used.values()].reduce((sum, row) => sum + row.value, 0)) : null;
    const consumptions = moves
      .filter((move) => move.workOrderId === order.id && (move.kind === 'out' || move.kind === 'return'))
      .map((move) => ({
        id: move.id,
        kind: move.kind,
        composant: itemName(move.itemId),
        unite: itemById.get(move.itemId)?.unit ?? null,
        quantite: move.quantity,
        lotRef: lotById.get(move.lotId)?.lotRef ?? null,
        lotId: move.lotId,
        movedAt: move.movedAt,
        ...(withValues ? { valeur: valueOf(move) === null ? null : money(valueOf(move)) } : {}),
      }));
    const productLot = moves.find((move) => move.workOrderId === order.id && move.kind === 'in') ?? null;
    const workshop = siteById.get(order.workshopId);
    return {
      id: order.id,
      numero: order.number,
      statut: order.status,
      productId: order.productId,
      produit: itemName(order.productId),
      unite: itemById.get(order.productId)?.unit ?? null,
      workshopId: order.workshopId,
      atelier: workshop?.name ?? '—',
      nomenclature: bom ? { id: bom.id, version: bom.version } : null,
      quantiteCible: order.targetQuantity,
      debut: order.startAt,
      finPrevue: order.dueAt,
      // NOT-00112 « OF en retard : signalement ».
      enRetard: open && new Date(order.dueAt) < now,
      heuresMachinePrevues: order.plannedMachineHours,
      heuresMachineReelles: order.actualMachineHours,
      quantiteBonne: order.goodQuantity,
      quantiteRebut: order.scrapQuantity,
      preuve: order.proof,
      lanceLe: order.launchedAt,
      closLe: order.closedAt,
      annuleLe: order.cancelledAt,
      matieres,
      // R61-6 (MES-0401, 0410, 0420): good quantity ÷ material consumed, only in comparable units.
      rendementMatiere: materialYield({ quantiteBonne: order.goodQuantity, unite: itemById.get(order.productId)?.unit ?? null, consommations: matieres, termine: order.status === 'done' }),
      manques: matieres.filter((row) => row.manque > 0).length,
      consommations: consumptions,
      qualite: qualityOf(checksOf.get(order.id)),
      lotProduit: productLot ? { id: productLot.id, quantite: productLot.quantity, lotRef: productLot.lotRef, ...(withValues ? { coutTotal: productLot.totalCost } : {}) } : null,
      ...(withValues
        ? {
            coutMatiere: materialValue,
            // ECR-0234 « coût unitaire = coûts de production / quantité bonne » — here the material cost.
            coutMatiereUnitaire: order.status === 'done' && materialValue !== null && order.goodQuantity > 0 ? money(materialValue / order.goodQuantity) : null,
          }
        : {}),
      version: order.version,
    };
  });

  const ofProduct = new Map();
  const nomenclatures = boms.map((bom) => {
    const previous = ofProduct.get(bom.productId) ?? null;
    ofProduct.set(bom.productId, bom);
    return {
      id: bom.id,
      productId: bom.productId,
      produit: itemName(bom.productId),
      unite: itemById.get(bom.productId)?.unit ?? null,
      version: bom.version,
      statut: bom.status,
      tauxPertes: bom.lossRate,
      note: bom.note,
      creeLe: bom.createdAt,
      valideLe: bom.validatedAt,
      lignes: bom.lines.map((line) => ({
        componentId: line.componentId,
        composant: itemName(line.componentId),
        unite: itemById.get(line.componentId)?.unit ?? null,
        quantite: line.quantity,
        ...(withValues ? { coutStandard: line.standardCost ?? null } : {}),
      })),
      ...(withValues ? { coutStandard: bomStandardCost(bom, itemName) } : {}),
      comparaison: (() => {
        const diff = compareBoms(previous, bom, itemName);
        if (!diff || withValues) return diff;
        const { ecartCout, ...rest } = diff;
        return { ...rest, modifies: rest.modifies.map(({ coutAvant, coutApres, ...m }) => m) };
      })(),
    };
  });

  const openOrders = orders.filter((o) => OPEN_WORK_ORDER.includes(o.status));
  const siteRows = sites.map((site) => ({
    id: site.id,
    kind: site.kind,
    name: site.name,
    parentId: site.parentId,
    capaciteHoraire: site.capacityPerHour,
    calendrier: site.calendar,
    responsable: site.manager,
    centreCout: site.costCenter,
    archive: Boolean(site.archivedAt),
    ordresOuverts: openOrders.filter((o) => o.workshopId === site.id).length,
    version: site.version,
  }));

  const byCause = QUALITY_CAUSES.map((cause) => ({ cause, ...qualityOf(checks.filter((c) => c.cause === cause)) })).filter((row) => row.controles > 0);
  const orderNumber = new Map(orders.map((o) => [o.id, o.number]));

  return {
    references: {
      calendriers: Object.keys(PRODUCTION_CALENDARS),
      calendriersVersion: CALENDARS_VERSION,
      causes: QUALITY_CAUSES,
      causesVersion: QUALITY_CAUSES_VERSION,
      politiqueManque: MATERIAL_SHORTAGE_POLICY,
    },
    sites: siteRows,
    articles: items.map((item) => ({ id: item.id, name: item.name, unit: item.unit, reference: item.reference, quantite: round3(physical.get(item.id) ?? 0) })),
    nomenclatures,
    ordres,
    qualite: {
      total: qualityOf(checks),
      parCause: byCause,
      controles: checks.slice(0, 50).map((c) => ({ id: c.id, workOrderId: c.workOrderId, numero: orderNumber.get(c.workOrderId) ?? null, date: c.checkedAt, traites: c.processed, rebuts: c.scrap, retouches: c.rework, cause: c.cause, note: c.note, tauxRebut: pct(c.scrap, c.processed) })),
    },
    indicateurs: {
      ordresOuverts: openOrders.length,
      enRetard: ordres.filter((o) => o.enRetard).length,
      avecManque: ordres.filter((o) => o.manques > 0).length,
      tauxRebut: qualityOf(checks).tauxRebut,
    },
  };
}

export async function productionOverview(prisma, ctx) {
  const data = await loadAll(prisma, ctx.business.id);
  return buildProductionView(data, { withValues: ctx.permissions.includes('finance.read') });
}

// ---- ECR-0110: sites, ateliers, lignes ---------------------------------------------------------------

async function findSite(prisma, businessId, id) {
  const site = await prisma.finBusinessProductionSite.findFirst({ where: { id, businessId } });
  if (!site) throw new HttpError(404, 'Site not found', { reason: 'siteNotFound' });
  return site;
}

async function refuseDuplicateName(prisma, businessId, parentId, name, exceptId = null) {
  const same = await prisma.finBusinessProductionSite.findFirst({ where: { businessId, parentId: parentId ?? null, name, ...(exceptId ? { NOT: { id: exceptId } } : {}) } });
  // ETAT ECR-0110 « Identifiants ligne dupliqués : erreur ».
  if (same) throw new HttpError(409, 'This name is already used at this level', { reason: 'duplicateSite' });
}

export async function createSite(prisma, ctx, body) {
  const { business } = ctx;
  const wantedParent = SITE_PARENT_KIND[body.kind];
  let parent = null;
  if (wantedParent) {
    if (!body.parentId) throw new HttpError(422, `A ${body.kind} belongs to a ${wantedParent}`, { reason: 'siteParentRequired', parentKind: wantedParent });
    parent = await findSite(prisma, business.id, body.parentId);
    if (parent.kind !== wantedParent || parent.archivedAt) throw new HttpError(422, `A ${body.kind} belongs to a ${wantedParent}`, { reason: 'siteParentKind', parentKind: wantedParent });
  } else if (body.parentId) {
    throw new HttpError(422, 'A site is the top of the tree', { reason: 'siteHasNoParent' });
  }
  // ECR-0110: the line carries the hourly capacity (« capacité horaire : requis »).
  if (body.kind === 'line' && (body.capacityPerHour === undefined || body.capacityPerHour === null)) throw new HttpError(422, 'A line has its hourly capacity', { reason: 'capacityRequired' });
  await refuseDuplicateName(prisma, business.id, parent?.id, body.name);
  return prisma.$transaction(async (tx) => {
    const site = await tx.finBusinessProductionSite.create({
      data: {
        businessId: business.id,
        parentId: parent?.id ?? null,
        kind: body.kind,
        name: body.name,
        capacityPerHour: body.capacityPerHour ?? null,
        calendar: body.calendar ?? null,
        manager: body.manager ?? null,
        costCenter: body.costCenter ?? null,
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'production.site.created', objectType: 'productionSite', objectId: site.id, details: { kind: site.kind, name: site.name } });
    return site;
  });
}

/** « Affecter responsables ; définir centres », the capacity and the calendar; archive when unused. */
export async function updateSite(prisma, ctx, id, body) {
  const { business } = ctx;
  const site = await findSite(prisma, business.id, id);
  if (body.name && body.name !== site.name) await refuseDuplicateName(prisma, business.id, site.parentId, body.name, site.id);
  if (site.kind === 'line' && body.capacityPerHour === null) throw new HttpError(422, 'A line has its hourly capacity', { reason: 'capacityRequired' });
  if (body.archived === true) {
    const ids = [site.id];
    for (let i = 0; i < ids.length; i += 1) {
      const children = await prisma.finBusinessProductionSite.findMany({ where: { parentId: ids[i] }, select: { id: true } });
      ids.push(...children.map((child) => child.id));
    }
    const open = await prisma.finBusinessWorkOrder.count({ where: { businessId: business.id, workshopId: { in: ids }, status: { in: OPEN_WORK_ORDER } } });
    if (open > 0) throw new HttpError(409, 'Orders are still open here', { reason: 'siteHasOpenOrders', open });
  }
  const { archived, ...fields } = body;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessProductionSite.update({
      where: { id: site.id },
      data: { ...fields, ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }), version: { increment: 1 } },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'production.site.updated', objectType: 'productionSite', objectId: site.id, details: { fields: Object.keys(body) } });
    return updated;
  });
}

// ---- ECR-0111 / ECR-0235: nomenclatures -------------------------------------------------------------

async function liveItem(prisma, businessId, id) {
  const item = await prisma.finBusinessItem.findFirst({ where: { id, businessId, archivedAt: null } });
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  return item;
}

/** « Créer version »: a draft, never the active one until it is validated. */
export async function createBom(prisma, ctx, body) {
  const { business } = ctx;
  await liveItem(prisma, business.id, body.productId);
  const seen = new Set();
  for (const line of body.lines) {
    if (line.componentId === body.productId) throw new HttpError(422, 'A product is not its own component', { reason: 'componentIsProduct' });
    if (seen.has(line.componentId)) throw new HttpError(422, 'A component appears once', { reason: 'duplicateComponent' });
    seen.add(line.componentId);
    await liveItem(prisma, business.id, line.componentId);
  }
  const same = await prisma.finBusinessBom.findFirst({ where: { businessId: business.id, productId: body.productId, version: body.version } });
  if (same) throw new HttpError(409, 'This version already exists', { reason: 'duplicateBomVersion' });
  return prisma.$transaction(async (tx) => {
    const bom = await tx.finBusinessBom.create({
      data: {
        businessId: business.id,
        productId: body.productId,
        version: body.version,
        lossRate: body.lossRate ?? null,
        note: body.note ?? null,
        lines: { create: body.lines.map((line) => ({ componentId: line.componentId, quantity: line.quantity, standardCost: line.standardCost ?? null })) },
      },
      include: { lines: true },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'production.bom.created', objectType: 'bom', objectId: bom.id, details: { version: bom.version } });
    return bom;
  });
}

/** « Valider »: the draft becomes THE active version; the one before is archived, never rewritten. */
export async function validateBom(prisma, ctx, id) {
  const { business } = ctx;
  const bom = await prisma.finBusinessBom.findFirst({ where: { id, businessId: business.id } });
  if (!bom) throw new HttpError(404, 'Bill of materials not found', { reason: 'bomNotFound' });
  if (bom.status !== 'draft') throw new HttpError(409, 'Only a draft is validated', { reason: 'bomNotDraft' });
  return prisma.$transaction(async (tx) => {
    await tx.finBusinessBom.updateMany({ where: { businessId: business.id, productId: bom.productId, status: 'active' }, data: { status: 'archived' } });
    const active = await tx.finBusinessBom.update({ where: { id: bom.id }, data: { status: 'active', validatedAt: new Date(), validatedById: ctx.member.userId }, include: { lines: true } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'production.bom.validated', objectType: 'bom', objectId: bom.id, details: { version: bom.version } });
    return active;
  });
}

// ---- ECR-0112 / ECR-0234: ordres de fabrication ----------------------------------------------------

async function findOrder(prisma, businessId, id) {
  const order = await prisma.finBusinessWorkOrder.findFirst({ where: { id, businessId } });
  if (!order) throw new HttpError(404, 'Manufacturing order not found', { reason: 'workOrderNotFound' });
  return order;
}

async function nextOrderNumber(tx, businessId, startAt) {
  const year = new Date(startAt).getUTCFullYear();
  const prefix = `OF-${year}-`;
  const last = await tx.finBusinessWorkOrder.findFirst({ where: { businessId, number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
  const n = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(4, '0')}`;
}

/** « Planifier »: the order, its active BOM, and the materials it reserves — a shortage is said, not blocking. */
export async function createWorkOrder(prisma, ctx, body) {
  const { business } = ctx;
  await liveItem(prisma, business.id, body.productId);
  const workshop = await findSite(prisma, business.id, body.workshopId);
  if (!['workshop', 'line'].includes(workshop.kind) || workshop.archivedAt) throw new HttpError(422, 'An order runs in a workshop or on a line', { reason: 'workOrderWorkshop' });
  if (new Date(body.dueAt) < new Date(body.startAt)) throw new HttpError(422, 'The end comes after the start', { reason: 'dueBeforeStart' });
  const bom = await prisma.finBusinessBom.findFirst({ where: { businessId: business.id, productId: body.productId, status: 'active' } });
  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessWorkOrder.create({
      data: {
        businessId: business.id,
        number: await nextOrderNumber(tx, business.id, body.startAt),
        productId: body.productId,
        bomId: bom?.id ?? null,
        workshopId: workshop.id,
        targetQuantity: body.targetQuantity,
        startAt: body.startAt,
        dueAt: body.dueAt,
        plannedMachineHours: body.plannedMachineHours ?? null,
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'production.order.planned', objectType: 'workOrder', objectId: created.id, details: { number: created.number } });
    return created;
  });
  const view = await productionOverview(prisma, ctx);
  return view.ordres.find((row) => row.id === order.id);
}

/** « Lancer », « Clore avec preuve », « Annuler ». */
export async function moveWorkOrder(prisma, ctx, id, step, body = {}) {
  const { business } = ctx;
  const order = await findOrder(prisma, business.id, id);
  const actorId = ctx.member.userId;
  if (step === 'lancer') {
    if (order.status !== 'planned') throw new HttpError(409, 'Only a planned order is launched', { reason: 'workOrderNotPlanned' });
    return prisma.$transaction(async (tx) => {
      const updated = await tx.finBusinessWorkOrder.update({ where: { id: order.id }, data: { status: 'running', launchedAt: new Date(), version: { increment: 1 } } });
      await journal(tx, { businessId: business.id, actorId, action: 'production.order.launched', objectType: 'workOrder', objectId: order.id, details: { number: order.number } });
      return updated;
    });
  }
  if (step === 'annuler') {
    if (!OPEN_WORK_ORDER.includes(order.status)) throw new HttpError(409, 'Only an open order is cancelled', { reason: 'workOrderNotOpen' });
    const net = await netDrawnByLot(prisma, order.id);
    if ([...net.values()].some((q) => q > 0)) throw new HttpError(409, 'Give back what this order drew first', { reason: 'workOrderHasConsumptions' });
    return prisma.$transaction(async (tx) => {
      const updated = await tx.finBusinessWorkOrder.update({ where: { id: order.id }, data: { status: 'cancelled', cancelledAt: new Date(), version: { increment: 1 } } });
      await journal(tx, { businessId: business.id, actorId, action: 'production.order.cancelled', objectType: 'workOrder', objectId: order.id, details: { number: order.number } });
      return updated;
    });
  }
  // clore: the good quantity enters the stock as a lot, at the cost of the materials consumed.
  if (order.status !== 'running') throw new HttpError(409, 'Only a running order is closed', { reason: 'workOrderNotRunning' });
  const closedAt = body.closedAt ? new Date(body.closedAt) : new Date();
  if (closedAt < new Date(order.startAt)) throw new HttpError(422, 'An order closes after it starts', { reason: 'closeBeforeStart' });
  const moves = await prisma.finBusinessStockMove.findMany({ where: { businessId: business.id }, orderBy: { movedAt: 'asc' } });
  const lots = new Map(stockLots(moves).map((lot) => [lot.id, lot]));
  let materialCost = 0;
  for (const move of moves.filter((m) => m.workOrderId === order.id && (m.kind === 'out' || m.kind === 'return'))) {
    const cost = unitCostOf(lots.get(move.lotId)) ?? 0;
    materialCost += (move.kind === 'out' ? 1 : -1) * move.quantity * cost;
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessWorkOrder.update({
      where: { id: order.id },
      data: {
        status: 'done',
        closedAt,
        goodQuantity: body.goodQuantity,
        scrapQuantity: body.scrapQuantity ?? 0,
        actualMachineHours: body.actualMachineHours ?? null,
        proof: body.proof,
        version: { increment: 1 },
      },
    });
    // ECR-0234 « Valider réception »: what was made good is in stock, traced to its order.
    if (body.goodQuantity > 0) {
      await tx.finBusinessStockMove.create({
        data: {
          businessId: business.id,
          itemId: order.productId,
          kind: 'in',
          quantity: body.goodQuantity,
          totalCost: Math.max(0, Math.round(materialCost)),
          movedAt: closedAt,
          lotRef: body.lotRef ?? order.number,
          workOrderId: order.id,
          note: `Production ${order.number}`,
        },
      });
    }
    await journal(tx, { businessId: business.id, actorId, action: 'production.order.closed', objectType: 'workOrder', objectId: order.id, details: { number: order.number, good: body.goodQuantity, scrap: body.scrapQuantity ?? 0 } });
    return updated;
  });
}

async function netDrawnByLot(prisma, workOrderId) {
  const moves = await prisma.finBusinessStockMove.findMany({ where: { workOrderId, kind: { in: ['out', 'return'] } } });
  const net = new Map();
  for (const move of moves) net.set(move.lotId, round3((net.get(move.lotId) ?? 0) + (move.kind === 'out' ? move.quantity : -move.quantity)));
  return net;
}

// ---- ECR-0113: consommations ----------------------------------------------------------------------

/** « Valider sortie » (out) or « Retour stock » (return), from a named lot, for a running order. */
export async function recordConsumption(prisma, ctx, id, body) {
  const { business } = ctx;
  const order = await findOrder(prisma, business.id, id);
  // ETAT ECR-0113 « Aucun OF ouvert : impossible saisir consommation normale ».
  if (order.status !== 'running') throw new HttpError(409, 'Materials are drawn for a running order', { reason: 'workOrderNotRunning' });
  const lot = await prisma.finBusinessStockMove.findFirst({ where: { id: body.lotId, businessId: business.id, kind: 'in' } });
  if (!lot) throw new HttpError(404, 'Lot not found', { reason: 'lotNotFound' });
  if (lot.itemId === order.productId) throw new HttpError(422, 'An order does not consume what it makes', { reason: 'consumesOwnProduct' });
  if (new Date(body.movedAt) < new Date(lot.movedAt)) throw new HttpError(422, 'A movement cannot predate its lot', { reason: 'moveBeforeLot' });
  const kind = body.retour ? 'return' : 'out';
  if (kind === 'out') {
    const drawn = await prisma.finBusinessStockMove.findMany({ where: { lotId: lot.id } });
    const [state] = stockLots([lot, ...drawn]);
    // ETAT ECR-0113 « Lot invalide ou solde négatif : rejet ».
    if (body.quantity > state.remaining) throw new HttpError(422, 'More than what is left of this lot', { reason: 'lotShortage', remaining: state.remaining });
  } else {
    const net = (await netDrawnByLot(prisma, order.id)).get(lot.id) ?? 0;
    if (body.quantity > net) throw new HttpError(422, 'More than this order drew from this lot', { reason: 'returnExceedsDrawn', drawn: net });
  }
  return prisma.$transaction(async (tx) => {
    const move = await tx.finBusinessStockMove.create({
      data: { businessId: business.id, itemId: lot.itemId, kind, quantity: body.quantity, movedAt: body.movedAt, lotId: lot.id, workOrderId: order.id, note: body.note ?? null },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: `production.consumption.${kind}`, objectType: 'workOrder', objectId: order.id, details: { quantity: body.quantity, lotId: lot.id } });
    return move;
  });
}

// ---- ECR-0115 / ECR-0239: qualité ------------------------------------------------------------------

export async function recordQualityCheck(prisma, ctx, id, body) {
  const { business } = ctx;
  const order = await findOrder(prisma, business.id, id);
  if (!['running', 'done'].includes(order.status)) throw new HttpError(409, 'A check is made on a launched order', { reason: 'workOrderNotLaunched' });
  // ETAT ECR-0115 « Rebuts > produits traités : erreur » — and a reworked unit is not a scrapped one.
  if (body.scrap + (body.rework ?? 0) > body.processed) throw new HttpError(422, 'Scrap and rework cannot exceed what was processed', { reason: 'scrapExceedsProcessed' });
  // ECR-0115 « Cause : requis » — for a defect; a check without scrap nor rework has none to give.
  if (body.scrap + (body.rework ?? 0) > 0 && !body.cause) throw new HttpError(422, 'Say the cause of the defects', { reason: 'causeRequired' });
  return prisma.$transaction(async (tx) => {
    const check = await tx.finBusinessQualityCheck.create({
      data: { businessId: business.id, workOrderId: order.id, checkedAt: body.checkedAt, processed: body.processed, scrap: body.scrap, rework: body.rework ?? 0, cause: body.cause ?? null, note: body.note ?? null, createdById: ctx.member.userId },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'production.quality.recorded', objectType: 'workOrder', objectId: order.id, details: { processed: body.processed, scrap: body.scrap } });
    return check;
  });
}
