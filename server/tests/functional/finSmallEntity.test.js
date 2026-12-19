import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt C1 / C2 (2026-12-16): the small entities' cash accounting (arrêté du 26 juillet 2008, annexe 2) — PE01 /
// PE02, PE03 and PE04 from the invoices already recorded and a closing inventory, on a case worked by hand:
//   receipts of sales 100 000 + 200 000 + 40 000 = 340 000; payments of purchases 100 000; other expenses 60 000;
//   balance (A) = 180 000; receivables 100 000 → 157 000 (+57 000); debts 0 → 20 000 (−20 000); stocks 0 → 30 000;
//   depreciation 5 000 → result 242 000. Treasury 10 000 → 160 000 = contribution 50 000 + A 180 000 − equipment
//   80 000. Situation: 75 000 + 30 000 + 157 000 + 20 000 + 140 000 = 422 000 = capital 160 000 (the 110 000 of the
//   opening plus the 50 000 contributed) + result 242 000 + debts 20 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const y = new Date().getUTCFullYear() - 1;
const DA = (n) => n * 100;
const line = (lines, key) => lines.find((l) => l.cle === key)?.montant;

async function organisation(publicKey = 'PUB-05') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie Amel', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  let n = 0;
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...headers, 'Idempotency-Key': `pe-${n++}` }, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, call, ok, org: created.body.entreprise, headers };
}

const doc = (kind, issuedAt, amountExcl, taxAmount = 0) => ({ kind, ...(kind === 'purchase' ? { number: 'F-2207' } : {}), label: kind === 'sale' ? 'Marchandises' : 'Achat grossiste', issuedAt, amountExcl: DA(amountExcl), taxAmount: DA(taxAmount), currency: 'DZD' });
const pay = (value, receivedAt) => ({ value: DA(value), receivedAt, currency: 'DZD' });

describe('test.txt C2 — PE01 to PE04 of a small entity', () => {
  test('the statements from the invoices and the closing inventory, on the case worked by hand', async () => {
    const { ok, call } = await organisation();
    // A micro-enterprise above the IFU threshold, under the real regime: its sales carry VAT.
    await ok('PUT', '/fiscalite/regime', { regime: 'reel' });
    const s0 = (await ok('POST', '/documents', doc('sale', `${y - 1}-12-15`, 100000))).document;
    await ok('POST', `/documents/${s0.id}/reglements`, pay(100000, `${y}-02-10`));
    const s1 = (await ok('POST', '/documents', doc('sale', `${y}-03-01`, 300000, 57000))).document;
    await ok('POST', `/documents/${s1.id}/reglements`, pay(200000, `${y}-03-20`));
    const s2 = (await ok('POST', '/documents', doc('sale', `${y}-05-01`, 50000))).document;
    await ok('POST', `/documents/${s2.id}/avoirs`, { issuedAt: `${y}-05-10`, amountExcl: DA(10000) });
    await ok('POST', `/documents/${s2.id}/reglements`, pay(40000, `${y}-05-15`));
    const p1 = (await ok('POST', '/documents', doc('purchase', `${y}-02-01`, 120000))).document;
    await ok('POST', `/documents/${p1.id}/reglements`, pay(100000, `${y}-02-20`));

    // Before any inventory: the invoices alone, and the control says the inventory is missing.
    const bare = await ok('GET', `/etats-petites-entites?year=${y}`);
    assert.equal(bare.controles.inventaireSaisi, false);
    assert.equal(line(bare.compteResultat, 'recettesVentes'), DA(340000));
    assert.equal(line(bare.compteResultat, 'depensesAchats'), DA(100000));

    // The opening of the year comes from the closing inventory of the year before.
    await ok('PUT', '/etats-petites-entites', { annee: y - 1, caisseCloture: DA(10000), banqueCloture: 0 });
    const inventory = { annee: y, nature: 'commerce', effectif: 2, caisseCloture: DA(20000), banqueCloture: DA(140000), stocksOuverture: 0, stocksCloture: DA(30000), immobilisationsCloture: DA(75000), dotations: DA(5000), apportsNets: DA(50000), autresDepenses: DA(60000), autresMouvements: DA(-80000) };
    const v = await ok('PUT', '/etats-petites-entites', inventory);

    assert.equal(line(v.compteResultat, 'totalRecettes'), DA(340000));
    assert.equal(line(v.compteResultat, 'totalDepenses'), DA(160000));
    assert.equal(line(v.compteResultat, 'solde'), DA(180000));
    assert.equal(line(v.compteResultat, 'variationCreances'), DA(57000));
    assert.equal(line(v.compteResultat, 'variationDettes'), DA(-20000));
    assert.equal(line(v.compteResultat, 'variationStocks'), DA(30000));
    assert.equal(line(v.compteResultat, 'correctionsImmobilisations'), DA(-5000));
    assert.equal(line(v.compteResultat, 'resultat'), DA(242000));

    assert.equal(line(v.variationTresorerie, 'tresorerieOuverture'), DA(10000), 'the opening of the year before');
    assert.equal(line(v.variationTresorerie, 'variation'), DA(150000));
    assert.equal(v.controles.ecartTresorerie, 0, 'the change of the treasury is explained');

    assert.equal(v.modeleSituation, 'PE02');
    assert.equal(v.situation.totalActif, DA(422000));
    assert.equal(line(v.situation.passif, 'capital'), DA(160000), 'the opening net worth and the contribution');
    assert.equal(line(v.situation.passif, 'dettes'), DA(20000));
    assert.equal(line(v.situation.actif, 'creances'), DA(157000));
    assert.equal(v.situationMinimale.totalActif, DA(160000));

    assert.deepEqual(
      { nature: v.eligibilite.nature, ca: v.eligibilite.chiffreAffaires, caN1: v.eligibilite.chiffreAffairesN1, eligible: v.eligibilite.eligible },
      { nature: 'commerce', ca: DA(340000), caN1: DA(100000), eligible: true },
    );

    // A treasury the movements entered do not explain is shown, not forced.
    const gap = await ok('PUT', '/etats-petites-entites', { ...inventory, version: v.inventaire.version, banqueCloture: DA(150000) });
    assert.equal(gap.controles.ecartTresorerie, DA(10000));
    // An inventory changed meanwhile is refused.
    const stale = await call('PUT', '/etats-petites-entites', { ...inventory, version: 1 });
    assert.equal(stale.status, 409);
  });

  test('beyond the thresholds the entity is not eligible; the PME has no cash accounting', async () => {
    const { ok } = await organisation('PUB-01');
    const big = (await ok('POST', '/documents', doc('sale', `${y}-04-01`, 3500000))).document;
    assert.ok(big.id);
    const v = await ok('GET', `/etats-petites-entites?year=${y}`);
    assert.equal(v.eligibilite.nature, 'services', 'a liberal profession is a service');
    assert.equal(v.eligibilite.eligible, false, '3,5 M DA of services is beyond 3 M DA');
    assert.equal(v.modeleSituation, 'PE02', 'a receivable is significant');

    const pme = await organisation('PUB-06');
    assert.equal((await pme.call('GET', `/etats-petites-entites?year=${y}`)).status, 403);
  });

  // test.txt C4 (2026-12-16): the accounting firm prepares these statements for its client, from its own space.
  test('the accounting firm reads and saves them under a « finance » mandate; never beyond it', async () => {
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    const manager = await t.adult();
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier'] } });

    const micro = await organisation('PUB-05');
    await micro.ok('POST', '/documents', doc('sale', `${y}-02-01`, 50000));
    const as = { 'X-Cabinet': space.id, 'X-Organisation': micro.org.id };
    const firmCall = (method, json) => t.request(method, `/fin/entreprise/etats-petites-entites${method === 'GET' ? `?year=${y}` : ''}`, { user: manager, headers: as, json });
    // Without a mandate, nothing.
    assert.equal((await firmCall('GET')).status, 404);

    // A mandate without « finance » does not open the books.
    const docsOnly = await micro.call('POST', '/cabinets/mandats', { spaceId: space.id, documents: true, finance: false, financing: false, purpose: 'Pièces', consent: true });
    assert.equal(docsOnly.status, 201, JSON.stringify(docsOnly.body).slice(0, 200));
    assert.equal((await firmCall('GET')).status, 403);
    await t.prisma.finFirmMandate.updateMany({ where: { businessId: micro.org.id }, data: { finance: true } });

    const business = await t.request('GET', '/fin/entreprise', { user: manager, headers: as });
    assert.ok(business.body.permissions.includes('smallbooks.write'), business.body.permissions.join(','));
    const read = await firmCall('GET');
    assert.equal(read.status, 200, JSON.stringify(read.body).slice(0, 200));
    assert.equal(read.body.controles.inventaireSaisi, false);
    const saved = await firmCall('PUT', { annee: y, caisseCloture: DA(30000), banqueCloture: 0 });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
    assert.equal(saved.body.controles.inventaireSaisi, true);
    // The owner sees what the firm entered, and the firm's journal keeps the write.
    assert.equal((await micro.ok('GET', `/etats-petites-entites?year=${y}`)).inventaire.caisseCloture, DA(30000));
    assert.equal(await t.prisma.finFirmEvent.count({ where: { spaceId: space.id, businessId: micro.org.id, action: 'books' } }), 1);

    // A PME client: the module is not part of its public, even for the firm.
    const pme = await organisation('PUB-06');
    await pme.ok('POST', '/cabinets/mandats', { spaceId: space.id, documents: true, finance: true, financing: false, purpose: 'Tenue', consent: true });
    const pmeRead = await t.request('GET', `/fin/entreprise/etats-petites-entites?year=${y}`, { user: manager, headers: { 'X-Cabinet': space.id, 'X-Organisation': pme.org.id } });
    assert.equal(pmeRead.status, 403);
  });
});
