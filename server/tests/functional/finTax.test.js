import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { occurrences } from '../../src/services/finTax.service.js';
import { TAX_OBLIGATIONS } from '../../src/constants/finTaxRules.js';

// R24 (2026-11-30, test.txt): the SCF accounting kept by the organisation AND
// by its accounting firm from the firm's own space, under a « finance »
// mandate; the tax calendar and the annual return of each category, from the
// liberal profession to the PMI.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const year = new Date().getUTCFullYear();

async function firm() {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
  const manager = await t.adult();
  await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
  // The firm's people have no business space of their own: the books are reached through the firm.
  await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier'] } });
  return { space, manager };
}

async function company(publicKey = 'PUB-07') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Usine Amrani', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id }, org: created.body.entreprise };
}

const entry = (label, lines, date = `${year}-03-10`) => ({ journal: 'VT', date, label, lines });
const sale = entry('Vente', [
  { account: '411', debit: 11900000 },
  { account: '700', credit: 10000000 },
  { account: '4457', credit: 1900000 },
]);

describe('R24 — the accounting firm keeps the books from its own space', () => {
  test('under a « finance » mandate: entries, validation, statements; the organisation sees them and its journal says so', async () => {
    const f = await firm();
    const c = await company();
    const granted = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue des comptes', consent: true } });
    assert.equal(granted.status, 201);
    const as = { 'X-Cabinet': f.space.id, 'X-Organisation': c.org.id };

    const business = await t.request('GET', '/fin/entreprise', { user: f.manager, headers: as });
    assert.equal(business.status, 200);
    assert.equal(business.body.entreprise.id, c.org.id);
    assert.ok(business.body.permissions.includes('ledger.write'));

    const created = await t.request('POST', '/fin/entreprise/compta/ecritures', { user: f.manager, headers: { ...as, 'Idempotency-Key': 'r24-firm-entry-1' }, json: sale });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const valid = await t.request('POST', `/fin/entreprise/compta/ecritures/${created.body.ecriture.id}/valider`, { user: f.manager, headers: as, json: {} });
    assert.equal(valid.status, 200, JSON.stringify(valid.body).slice(0, 300));

    // The organisation sees the entry its firm wrote.
    const books = await t.request('GET', '/fin/entreprise/compta', { user: c.owner, headers: c.as });
    assert.equal(books.body.compteurs.validees, 1);
    const journal = await t.request('GET', '/fin/entreprise/journal', { user: c.owner, headers: c.as });
    assert.ok(JSON.stringify(journal.body).includes(f.manager.name), 'the firm’s person is named in the organisation’s journal');
    const firmJournal = await t.request('GET', `/fin/partenaire/espaces/${f.space.id}/cabinet/journal`, { user: f.manager });
    assert.ok(JSON.stringify(firmJournal.body).includes('books'));
  });

  test('never without a mandate: no mandate, a « documents » mandate, a revoked one, or another firm — refused', async () => {
    const f = await firm();
    const c = await company();
    const as = { 'X-Cabinet': f.space.id, 'X-Organisation': c.org.id };
    assert.equal((await t.request('GET', '/fin/entreprise/compta', { user: f.manager, headers: as })).status, 404, 'no mandate');

    const docs = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: false, financing: false, purpose: 'Pièces', consent: true } });
    const onlyDocs = await t.request('GET', '/fin/entreprise/compta', { user: f.manager, headers: as });
    assert.equal(onlyDocs.status, 403);
    assert.equal(onlyDocs.body.error.details.reason, 'scopeMissing');

    await t.request('DELETE', `/fin/entreprise/cabinets/mandats/${docs.body.mandat.id}`, { user: c.owner, headers: c.as });
    await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Comptes', consent: true } });
    assert.equal((await t.request('GET', '/fin/entreprise/compta', { user: f.manager, headers: as })).status, 200);

    // Someone outside the firm, with the same headers: nothing.
    const stranger = await t.adult();
    assert.equal((await t.request('GET', '/fin/entreprise/compta', { user: stranger, headers: as })).status, 404);
    // The firm reaches the books and the taxes, never the rest of the organisation.
    const staff = await t.request('GET', '/fin/entreprise/rh', { user: f.manager, headers: as });
    assert.equal(staff.status, 403, 'outside the books, the space stays closed');
  });
});

describe('R45 — the calendar of the référentiel 2026 (F01 to F04)', () => {
  const keys = (cal) => [...new Set(cal.echeances.map((e) => e.obligation))].sort();
  const dueOf = (cal, key, period) => cal.echeances.find((e) => e.obligation === key && (!period || e.period === period))?.dueAt?.slice(0, 10);

  test('BNC: quarterly G50, IRG instalments 20 March and 20 June, balance 20 May, G13 30 April and G1 30 June N+1', async () => {
    const c = await company('PUB-01');
    const cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(cal.echeances.filter((e) => e.obligation === 'G50T').length, 4);
    assert.ok(!cal.echeances.some((e) => e.obligation === 'G50'), 'no monthly G50 for a liberal profession');
    assert.equal(dueOf(cal, 'IRG-AC1'), `${year}-03-20`);
    assert.equal(dueOf(cal, 'IRG-AC2'), `${year}-06-20`);
    assert.equal(dueOf(cal, 'IRG-SOLDE'), `${year + 1}-05-20`);
    assert.equal(dueOf(cal, 'G13'), `${year + 1}-04-30`);
    assert.equal(dueOf(cal, 'G1'), `${year + 1}-06-30`);
    assert.ok(!cal.echeances.some((e) => e.obligation.startsWith('IBS')));
  });

  test('a natural person at the real regime (F03): G50 monthly and G11, no IBS; a company (F04): IBS and the G4', async () => {
    const c = await company('PUB-07');
    const irg = await t.request('PUT', '/fin/entreprise/fiscalite/regime', { user: c.owner, headers: c.as, json: { regime: 'irg' } });
    assert.equal(irg.status, 200, JSON.stringify(irg.body).slice(0, 300));
    let cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(cal.codeReferentiel, 'F03');
    assert.deepEqual(keys(cal), ['G11', 'G50']);
    assert.equal(dueOf(cal, 'G11'), `${year + 1}-04-30`);
    await t.request('PUT', '/fin/entreprise/fiscalite/regime', { user: c.owner, headers: c.as, json: { regime: 'reel' } });
    cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(cal.codeReferentiel, 'F04');
    assert.ok(['IBS-AC1', 'IBS-AC2', 'IBS-AC3', 'IBS-SOLDE', 'LIASSE'].every((k) => keys(cal).includes(k)));
    assert.equal(cal.echeances.find((e) => e.obligation === 'LIASSE').form, 'G n°4');
  });

  test('the start of the activity: the G8 within 30 days, and the IFU without G12 nor instalments that first year', async () => {
    const c = await company('PUB-02');
    let cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(cal.debutActivite, null);
    assert.ok(!keys(cal).includes('G8'), 'no G8 until the start is known');
    const saved = await t.request('PUT', '/fin/entreprise/fiscalite/debut-activite', { user: c.owner, headers: c.as, json: { startedAt: `${year}-03-10` } });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
    assert.equal(saved.body.debutActivite, `${year}-03-10`);
    cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(dueOf(cal, 'G8'), `${year}-04-09`);
    assert.deepEqual(keys(cal), ['G12BIS', 'G8'], 'first year: the final declaration only');
    // The year after: the G12 and its instalments, no G8.
    const next = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year + 1}`, { user: c.owner, headers: c.as })).body;
    assert.deepEqual(keys(next), ['G12', 'G12BIS', 'IFU-FR2', 'IFU-FR3']);
    assert.equal(dueOf(next, 'IFU-FR2'), `${year + 1}-09-15`);
    assert.equal(dueOf(next, 'IFU-FR3'), `${year + 1}-12-15`);
    // The G8 is filed like any declaration; one that is not due is refused.
    assert.equal((await t.request('POST', '/fin/entreprise/fiscalite/declarations', { user: c.owner, headers: c.as, json: { obligation: 'G8', period: String(year) } })).status, 201);
    const g12 = await t.request('POST', '/fin/entreprise/fiscalite/declarations', { user: c.owner, headers: c.as, json: { obligation: 'G12', period: String(year) } });
    assert.equal(g12.body.error.details.reason, 'periodInvalid');
    const journal = await t.prisma.finOrganizationJournal.findFirst({ where: { businessId: c.org.id, action: 'tax.start' } });
    assert.ok(journal);
    assert.equal((await t.request('PUT', '/fin/entreprise/fiscalite/debut-activite', { user: c.owner, headers: c.as, json: { startedAt: '10/03/2026' } })).status, 400);
  });

  test('an employer: G29 on 30 April N+1 and the training tax by half-year (20 July, 20 January), if liable', async () => {
    const c = await company('PUB-07');
    await t.prisma.finBusinessEmployee.create({ data: { businessId: c.org.id, fullName: 'Samir Bey', position: 'Agent', contract: 'cdi', startedAt: new Date(`${year}-01-02`) } });
    const cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(dueOf(cal, 'G29'), `${year + 1}-04-30`);
    // test.txt I.2 (the client, 2026-12-16): the annual DAS within 30 days after the year — the 30th of January.
    assert.equal(dueOf(cal, 'DAS'), `${year + 1}-01-30`);
    assert.equal(dueOf(cal, 'TFP', `${year}-S1`), `${year}-07-20`);
    assert.equal(dueOf(cal, 'TFP', `${year}-S2`), `${year + 1}-01-20`);
    assert.ok(cal.echeances.find((e) => e.obligation === 'TFP').siAssujetti);
    const filed = await t.request('POST', '/fin/entreprise/fiscalite/declarations', { user: c.owner, headers: c.as, json: { obligation: 'TFP', period: `${year}-S1` } });
    assert.equal(filed.status, 201, JSON.stringify(filed.body).slice(0, 200));
  });
});

describe('R24 — the tax calendar and the annual return, by category', () => {
  test('the calendar follows the regime of the public, and can be declared on the file', async () => {
    const pmi = await company('PUB-07');
    let cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: pmi.owner, headers: pmi.as })).body;
    assert.equal(cal.regime, 'reel');
    assert.ok(cal.echeances.some((e) => e.obligation === 'LIASSE' && e.period === String(year)));
    assert.equal(cal.echeances.filter((e) => e.obligation === 'G50').length, 12);
    // The test data confirm FISC-001 and FISC-002 (helpers/server.js); without them, « à vérifier ».
    assert.equal(cal.aVerifier, false, 'confirmed by the administration: nothing to verify');
    const setting = await t.prisma.platformSetting.findUnique({ where: { key: 'regulatoryParams' } });
    const { 'FISC-001': calendar, 'FISC-002': forms, ...others } = JSON.parse(setting.value);
    assert.ok(calendar && forms);
    await t.prisma.platformSetting.update({ where: { key: 'regulatoryParams' }, data: { value: JSON.stringify(others) } });
    cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: pmi.owner, headers: pmi.as })).body;
    assert.equal(cal.aVerifier, true, 'à vérifier until the administration confirms the calendar');

    const liberal = await company('PUB-01');
    cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: liberal.owner, headers: liberal.as })).body;
    assert.equal(cal.regime, 'bnc');
    assert.ok(cal.echeances.some((e) => e.obligation === 'G13'));
    assert.ok(!cal.echeances.some((e) => e.obligation === 'LIASSE'));

    const ae = await company('PUB-02');
    cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: ae.owner, headers: ae.as })).body;
    // R45: the G12, then the two optional instalments of the IFU paid in three parts, then the G12 bis.
    assert.deepEqual([...new Set(cal.echeances.map((e) => e.obligation))].sort(), ['G12', 'G12BIS', 'IFU-FR2', 'IFU-FR3']);
    assert.ok(cal.echeances.filter((e) => e.obligation.startsWith('IFU-FR')).every((e) => e.optionnel));

    const declared = await t.request('PUT', '/fin/entreprise/fiscalite/regime', { user: ae.owner, headers: ae.as, json: { regime: 'reel' } });
    assert.equal(declared.body.regime, 'reel');
  });

  test('a declaration marked as filed, with its reference; one of another regime is refused', async () => {
    const c = await company('PUB-06');
    const filed = await t.request('POST', '/fin/entreprise/fiscalite/declarations', { user: c.owner, headers: c.as, json: { obligation: 'G50', period: `${year}-01`, reference: 'Jibayatic 123' } });
    assert.equal(filed.status, 201, JSON.stringify(filed.body).slice(0, 200));
    const cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    const row = cal.echeances.find((e) => e.obligation === 'G50' && e.period === `${year}-01`);
    assert.equal(row.status, 'filed');
    assert.equal(row.filing.reference, 'Jibayatic 123');
    const wrong = await t.request('POST', '/fin/entreprise/fiscalite/declarations', { user: c.owner, headers: c.as, json: { obligation: 'G12', period: String(year) } });
    assert.equal(wrong.body.error.details.reason, 'obligationUnknown');
    assert.equal((await t.request('DELETE', `/fin/entreprise/fiscalite/declarations/${filed.body.declaration.id}`, { user: c.owner, headers: c.as })).status, 200);
  });

  test('the VAT of the month at the real regime: the référentiel case 38 000 − 19 000 = 19 000, then a credit carried', async () => {
    const c = await company('PUB-06');
    const doc = async (json) => {
      const r = await t.request('POST', '/fin/entreprise/documents', { user: c.owner, headers: { ...c.as, 'Idempotency-Key': `vat-${json.number ?? json.label}-${json.issuedAt}` }, json: { currency: 'DZD', ...json } });
      assert.ok(r.status < 300, JSON.stringify(r.body).slice(0, 200));
    };
    await doc({ kind: 'sale', label: 'Vente', issuedAt: `${year}-03-05`, amountExcl: 20000000, taxAmount: 3800000 });
    await doc({ kind: 'purchase', number: 'A-1', label: 'Achat', issuedAt: `${year}-03-06`, amountExcl: 10000000, taxAmount: 1900000 });
    await doc({ kind: 'purchase', number: 'A-2', label: 'Machine', issuedAt: `${year}-04-06`, amountExcl: 50000000, taxAmount: 9500000 });
    await doc({ kind: 'sale', label: 'Vente mai', issuedAt: `${year}-05-05`, amountExcl: 100000000, taxAmount: 19000000 });
    const v = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body.tvaMensuelle;
    const m = (k) => v.mois.find((x) => x.mois === `${year}-${k}`);
    assert.deepEqual([m('03').collectee, m('03').deductible, m('03').aPayer], [3800000, 1900000, 1900000]);
    assert.deepEqual([m('04').aPayer, m('04').creditFin], [0, 9500000], 'April: a credit of 95 000 carried');
    assert.deepEqual([m('05').creditReporte, m('05').aPayer], [9500000, 9500000], 'May: 190 000 − 95 000 carried = 95 000');
  });

  test('the SCF return of a PMI, the G13 statement of a liberal profession — from the validated entries', async () => {
    const pmi = await company('PUB-07');
    const e = await t.request('POST', '/fin/entreprise/compta/ecritures', { user: pmi.owner, headers: { ...pmi.as, 'Idempotency-Key': 'r24-pmi-1' }, json: sale });
    await t.request('POST', `/fin/entreprise/compta/ecritures/${e.body.ecriture.id}/valider`, { user: pmi.owner, headers: pmi.as, json: {} });
    const liasse = (await t.request('GET', `/fin/entreprise/fiscalite/liasse?year=${year}`, { user: pmi.owner, headers: pmi.as })).body;
    assert.equal(liasse.modele, 'liasse');
    assert.equal(liasse.tableaux.compteResultat.ventes, 10000000);
    assert.equal(liasse.tableaux.bilanActif.clients, 11900000);
    assert.equal(liasse.tableaux.resultatFiscal.resultatComptable, 10000000);
    const csv = await t.request('GET', `/fin/entreprise/fiscalite/liasse?year=${year}&format=csv`, { user: pmi.owner, headers: pmi.as });
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.ok(csv.text.includes('compteResultat;ventes;100000.00'));
    // 2026-12-20 (référentiel F04): no activity declared → no IBS rate chosen; production of goods → 19 %, and each
    // of the three instalments of the next year is 30 % of it. 100 000 DA × 19 % = 19 000; instalment 5 700.
    assert.equal(liasse.tableaux.ibs.montant, null);
    assert.equal((await t.request('PUT', '/fin/entreprise/fiscalite/regime', { user: pmi.owner, headers: pmi.as, json: { regime: 'reel', ibsActivity: 'production' } })).status, 200);
    const withIbs = (await t.request('GET', `/fin/entreprise/fiscalite/liasse?year=${year}`, { user: pmi.owner, headers: pmi.as })).body.tableaux.ibs;
    assert.deepEqual(withIbs, { activite: 'production', taux: 0.19, base: 10000000, montant: 1900000, acompte: 570000 });
    assert.ok(!(await t.request('GET', `/fin/entreprise/fiscalite/liasse?year=${year}&format=csv`, { user: pmi.owner, headers: pmi.as })).text.includes('ibs;taux'), 'a rate is not an amount of the CSV');

    // R42 (2026-12-10): a liberal profession does not keep the books itself (ECR-0243 to ECR-0249); the accounting
    // firm it gave a mandate to (ECR-0251) keeps them for it.
    const liberal = await company('PUB-01');
    assert.equal((await t.request('POST', '/fin/entreprise/compta/ecritures', { user: liberal.owner, headers: { ...liberal.as, 'Idempotency-Key': 'r24-bnc-0' }, json: sale })).body.error.details.reason, 'moduleNotForPublic');
    const f = await firm();
    const granted = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: liberal.owner, headers: liberal.as, json: { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue des comptes', consent: true } });
    assert.equal(granted.status, 201, JSON.stringify(granted.body).slice(0, 200));
    const books = { 'X-Cabinet': f.space.id, 'X-Organisation': liberal.org.id };
    const fee = await t.request('POST', '/fin/entreprise/compta/ecritures', { user: f.manager, headers: { ...books, 'Idempotency-Key': 'r24-bnc-1' }, json: entry('Honoraires', [{ account: '512', debit: 5000000 }, { account: '706', credit: 5000000 }]) });
    assert.equal(fee.status, 201, JSON.stringify(fee.body).slice(0, 200));
    await t.request('POST', `/fin/entreprise/compta/ecritures/${fee.body.ecriture.id}/valider`, { user: f.manager, headers: books, json: {} });
    const rent = await t.request('POST', '/fin/entreprise/compta/ecritures', { user: f.manager, headers: { ...books, 'Idempotency-Key': 'r24-bnc-2' }, json: entry('Loyer', [{ account: '613', debit: 1200000 }, { account: '512', credit: 1200000 }]) });
    await t.request('POST', `/fin/entreprise/compta/ecritures/${rent.body.ecriture.id}/valider`, { user: f.manager, headers: books, json: {} });
    const g13 = (await t.request('GET', `/fin/entreprise/fiscalite/liasse?year=${year}`, { user: liberal.owner, headers: liberal.as })).body;
    assert.equal(g13.modele, 'g13');
    assert.equal(g13.tableaux.recettes.total, 5000000);
    assert.equal(g13.tableaux.depenses.total, 1200000);
    assert.equal(g13.tableaux.resultat.beneficeNet, 3800000);
  });

  test('every due date falls inside its calendar (monthly, quarterly, annual)', () => {
    for (const o of TAX_OBLIGATIONS) {
      for (const { period, dueAt } of occurrences(o, 2026)) {
        assert.ok(dueAt instanceof Date && !Number.isNaN(dueAt.getTime()), `${o.key} ${period}`);
        assert.ok(dueAt.getUTCFullYear() >= 2026 && dueAt.getUTCFullYear() <= 2027);
      }
    }
    const g50 = occurrences(TAX_OBLIGATIONS.find((o) => o.key === 'G50'), 2026);
    assert.equal(g50[11].dueAt.toISOString().slice(0, 10), '2027-01-20', 'December is declared in January');
  });
});

describe('TST-00073, TST-00093 — the official source of each declaration', () => {
  test('a liberal profession opens its planned declaration and its official source', async () => {
    const c = await company('PUB-01');
    const cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    const g13 = cal.echeances.find((e) => e.obligation === 'G13');
    assert.deepEqual(g13.source, { organisme: 'dgi', url: 'https://www.mfdgi.gov.dz/' });
    assert.ok(cal.echeances.every((e) => /^https:\/\//.test(e.source.url)), 'every deadline has its official site');
    assert.deepEqual(cal.sourcesOfficielles.map((x) => x.organisme), ['dgi', 'casnos']);
  });

  test('an auto-entrepreneur prepares the IFU and the CASNOS from official links', async () => {
    const c = await company('PUB-02');
    const cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.equal(cal.regime, 'ifu');
    const urls = Object.fromEntries(cal.sourcesOfficielles.map((x) => [x.organisme, x.url]));
    assert.equal(urls.dgi, 'https://www.mfdgi.gov.dz/');
    assert.equal(urls.casnos, 'https://www.casnos.dz/');
    assert.equal(urls.cnas, undefined, 'no employees, no CNAS');
  });
});

describe('TST-00087 — a practitioner tells taxes from its ordinal obligations', () => {
  test('the order obligations are listed apart, never among the tax deadlines', async () => {
    const c = await company('PUB-01');
    const cal = (await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: c.owner, headers: c.as })).body;
    assert.deepEqual(cal.obligationsOrdinales.map((o) => o.cle), ['inscription', 'cotisation', 'assurance_rcp', 'formation_continue', 'deontologie']);
    assert.ok(cal.obligationsOrdinales.every((o) => o.nature === 'ordinale'));
    const keys = new Set(cal.echeances.map((e) => e.obligation));
    assert.ok(cal.obligationsOrdinales.every((o) => !keys.has(o.cle)), 'not mixed with the taxes');
    const other = await company('PUB-07');
    assert.deepEqual((await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: other.owner, headers: other.as })).body.obligationsOrdinales, []);
  });
});
