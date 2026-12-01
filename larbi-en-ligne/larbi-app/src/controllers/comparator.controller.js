import { prisma } from '../config/prisma.js';
import { COMPARATOR_THEMES, themeByKey } from '../constants/comparator.js';
import { TOOLS } from '../constants/tools.js';
import { sortConditions, toPublicCondition, toThemeInfo } from '../serializers/comparator.js';
import { buildUsageFit } from '../services/bankUsage.service.js';
import { HttpError } from '../utils/httpError.js';

// Tools catalogue (P4-01) and the PUBLIC bank comparator (P4-06): read only.
// Same answer for everyone, always revalidated (an edit in the administration
// shows at once; an unchanged answer costs a 304 thanks to the ETag).

const fresh = (res) => res.set('Cache-Control', 'no-cache');
const BANK = { bank: { select: { id: true, name: true } } };

export async function dataUpdatedAt() {
  const meta = await prisma.comparatorMeta.findUnique({ where: { id: 1 } });
  return meta?.dataUpdatedAt ?? null;
}

export function listTools(req, res) {
  fresh(res);
  res.json({ tools: TOOLS.map(({ key, status, access }) => ({ key, status, access })) });
}

export async function getSummary(req, res) {
  fresh(res);
  const [pairs, updatedAt] = await Promise.all([
    prisma.comparatorCondition.groupBy({ by: ['theme', 'bankId'], _count: { _all: true }, orderBy: [{ theme: 'asc' }, { bankId: 'asc' }] }),
    dataUpdatedAt(),
  ]);
  const themes = COMPARATOR_THEMES.map((theme) => {
    const mine = pairs.filter((p) => p.theme === theme.key);
    return { ...toThemeInfo(theme), conditionCount: mine.reduce((n, p) => n + p._count._all, 0), bankCount: mine.length };
  });
  const banks = await prisma.comparatorBank.findMany({ select: { id: true, name: true } });
  res.json({
    themes,
    banks: banks.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })),
    bankCount: new Set(pairs.map((p) => p.bankId)).size,
    conditionCount: pairs.reduce((n, p) => n + p._count._all, 0),
    updatedAt,
  });
}

// R25-07 (2026-12-01, the client): the conditions of the banks are never
// laid out in the open. The visitor names their own establishment, then one
// or two others; only those two or three are answered. Without a choice, a
// rubric gives the establishments to choose from — and whether each has
// conditions in it, so that an establishment we do not have is said so.
export const MIN_BANKS = 2;
export const MAX_BANKS = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function chosenBanks(query, isId = (id) => UUID.test(id)) {
  const raw = query.banques;
  if (raw === undefined || raw === '') return [];
  if (typeof raw !== 'string') throw new HttpError(422, 'Invalid input: banques', { reason: 'invalidBanks' });
  const ids = [...new Set(raw.split(',').map((id) => id.trim()).filter(Boolean))];
  if (!ids.every(isId)) throw new HttpError(422, 'Invalid input: banques', { reason: 'invalidBanks' });
  if (ids.length < MIN_BANKS) throw new HttpError(422, 'Choose at least one other establishment', { reason: 'compareWithAnother', min: MIN_BANKS, max: MAX_BANKS });
  if (ids.length > MAX_BANKS) throw new HttpError(422, 'Three establishments at most', { reason: 'tooManyBanks', min: MIN_BANKS, max: MAX_BANKS });
  return ids;
}

// Every establishment of the referential, A to Z, with whether `where` finds
// conditions for it (a rubric, a segment).
async function banksFor(where) {
  const [banks, pairs] = await Promise.all([
    prisma.comparatorBank.findMany({ select: { id: true, name: true } }),
    prisma.comparatorCondition.groupBy({ by: ['bankId'], where, _count: { _all: true } }),
  ]);
  const present = new Set(pairs.map((pair) => pair.bankId));
  return banks.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })).map((bank) => ({ ...bank, available: present.has(bank.id) }));
}

export function selectionOf(ids, banks) {
  const known = new Map(banks.map((bank) => [bank.id, bank]));
  if (!ids.every((id) => known.has(id))) throw new HttpError(422, 'Unknown establishment', { reason: 'unknownBank' });
  return { bankIds: ids, missing: ids.filter((id) => !known.get(id).available) };
}

export async function getTheme(req, res) {
  fresh(res);
  const theme = themeByKey(req.params.theme);
  const ids = chosenBanks(req.query);
  const [banks, updatedAt] = await Promise.all([banksFor({ theme: theme.key }), dataUpdatedAt()]);
  if (ids.length === 0) return res.json({ theme: toThemeInfo(theme), banks, selection: null, conditions: [], updatedAt });
  const selection = selectionOf(ids, banks);
  const rows = await prisma.comparatorCondition.findMany({ where: { theme: theme.key, bankId: { in: ids } }, include: BANK });
  res.json({ theme: toThemeInfo(theme), banks, selection, conditions: sortConditions(rows).map(toPublicCondition), updatedAt });
}

// The client's tab 12 "Comparatif — Particuliers / Professionnels / Entreprises":
// only the conditions whose segment is stated, rubric by rubric — of the
// establishments chosen (R25-07).
export async function getSegment(req, res) {
  fresh(res);
  const ids = chosenBanks(req.query);
  const segment = req.params.segment;
  const [banks, updatedAt] = await Promise.all([banksFor({ segment }), dataUpdatedAt()]);
  if (ids.length === 0) return res.json({ segment, banks, selection: null, groups: [], updatedAt });
  const selection = selectionOf(ids, banks);
  const rows = await prisma.comparatorCondition.findMany({ where: { segment, bankId: { in: ids } }, include: BANK });
  const groups = COMPARATOR_THEMES.map((theme) => ({
    theme: toThemeInfo(theme),
    conditions: sortConditions(rows.filter((r) => r.theme === theme.key)).map(toPublicCondition),
  })).filter((group) => group.conditions.length > 0);
  res.json({ segment, banks, selection, groups, updatedAt });
}

// "Adéquation à l'usage" (P4-13, écran ET06) : compute à la demande, rien
// d'écrit ; les comptes comparés restent les données publiques du comparateur.
export async function postUsageFit(req, res) {
  res.set('Cache-Control', 'no-store');
  const { conditionIds, weights } = req.body;
  const comparison = await buildUsageFit({ conditionIds, weights: weights ?? null });
  if (comparison === null) throw new HttpError(400, 'Invalid input: conditionIds');
  res.json({ comparison });
}
