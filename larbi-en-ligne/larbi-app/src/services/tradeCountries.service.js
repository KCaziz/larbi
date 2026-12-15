import { HttpError } from '../utils/httpError.js';
import { DEFAULT_TRADE_LISTS, TRADE_LISTS_SETTING, seedCountries } from '../constants/tradeCountries.js';

// R45-A (2026-12-14): the register of countries (FATF, EU, agreements of Algeria). Read by everyone (the public page,
// the trade operations); written by an administrator only, each change kept with the state before and after.

const day = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);
const toDate = (text) => (text ? new Date(`${text}T00:00:00.000Z`) : null);

const view = (row) => ({
  iso: row.iso,
  nameFr: row.nameFr,
  nameEn: row.nameEn,
  nameAr: row.nameAr,
  fatf: row.fatf,
  fatfMeasure: row.fatfMeasure,
  euListed: row.euListed,
  euSection: row.euSection,
  euChange: row.euChange,
  euAgreement: row.euAgreement,
  gzale: row.gzale,
  bilateral: row.bilateral,
  zlecafSigned: day(row.zlecafSigned),
  zlecafRatified: day(row.zlecafRatified),
  zlecafDgd: row.zlecafDgd,
  note: row.note,
  source: row.source,
  verifiedAt: day(row.verifiedAt),
  updatedAt: row.updatedAt,
});

// An empty register (a new database) starts from the document's state.
async function ensureSeeded(prisma) {
  if ((await prisma.tradeCountry.count()) > 0) return;
  await prisma.tradeCountry.createMany({ data: seedCountries(), skipDuplicates: true });
}

async function listsOf(prisma) {
  const row = await prisma.platformSetting.findUnique({ where: { key: TRADE_LISTS_SETTING } });
  if (!row) return { ...DEFAULT_TRADE_LISTS };
  try {
    return { ...DEFAULT_TRADE_LISTS, ...JSON.parse(row.value) };
  } catch {
    return { ...DEFAULT_TRADE_LISTS };
  }
}

export async function listCountries(prisma) {
  await ensureSeeded(prisma);
  const [rows, lists] = await Promise.all([prisma.tradeCountry.findMany({ orderBy: { iso: 'asc' } }), listsOf(prisma)]);
  return { listes: lists, pays: rows.map(view) };
}

// The fields of a country as stored: a measure only for a call to action, a section only for a listed country.
function dataOf(body) {
  return {
    nameFr: body.nameFr || null,
    nameEn: body.nameEn || null,
    nameAr: body.nameAr || null,
    fatf: body.fatf,
    fatfMeasure: body.fatf === 'call_action' ? (body.fatfMeasure ?? null) : null,
    euListed: body.euListed,
    euSection: body.euListed ? (body.euSection ?? null) : null,
    euChange: body.euChange,
    euAgreement: body.euAgreement,
    gzale: body.gzale,
    bilateral: body.bilateral,
    zlecafSigned: toDate(body.zlecafSigned),
    zlecafRatified: toDate(body.zlecafRatified),
    zlecafDgd: body.zlecafDgd ?? null,
    note: body.note || null,
    source: body.source || null,
    verifiedAt: toDate(body.verifiedAt),
  };
}

/** Creates or corrects a country; the change is kept with the decision of who validated it. */
export async function saveCountry(prisma, iso, body, userId) {
  await ensureSeeded(prisma);
  const data = dataOf(body);
  return prisma.$transaction(async (tx) => {
    const before = await tx.tradeCountry.findUnique({ where: { iso } });
    const row = await tx.tradeCountry.upsert({ where: { iso }, update: { ...data, updatedById: userId }, create: { iso, ...data, updatedById: userId } });
    await tx.tradeCountryChange.create({
      data: { iso, action: before ? 'update' : 'create', before: before ? view(before) : undefined, after: view(row), decision: body.decision || null, changedById: userId },
    });
    return view(row);
  });
}

export async function deleteCountry(prisma, iso, decision, userId) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.tradeCountry.findUnique({ where: { iso } });
    if (!before) throw new HttpError(404, 'Not found');
    await tx.tradeCountry.delete({ where: { iso } });
    await tx.tradeCountryChange.create({ data: { iso, action: 'delete', before: view(before), decision: decision || null, changedById: userId } });
  });
}

export async function countryHistory(prisma, iso) {
  const rows = await prisma.tradeCountryChange.findMany({ where: { iso }, orderBy: { createdAt: 'desc' }, take: 100 });
  return rows.map((row) => ({ id: row.id, action: row.action, before: row.before, after: row.after, decision: row.decision, changedById: row.changedById, createdAt: row.createdAt }));
}

export async function saveLists(prisma, lists) {
  const next = { ...(await listsOf(prisma)), ...lists };
  const value = JSON.stringify(next);
  await prisma.platformSetting.upsert({ where: { key: TRADE_LISTS_SETTING }, update: { value }, create: { key: TRADE_LISTS_SETTING, value } });
  return next;
}
