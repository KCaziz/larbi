import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R62 (2026-12-27): the micro-import correctifs of the client (FINCLUDIA_PRO_Micro_importation_Correctifs, sheet
// Recette), session 1 — the holder, the authorisations, the trip, the quota, the customs, the BEA account, the CASNOS
// and the VAT, replayed through the API. Every expected figure is the client's own.

let t;
let prisma;
before(async () => {
  t = await boot();
  await t.reset();
  ({ prisma } = await import('../../src/config/prisma.js'));
});
after(() => t.close());

const DA = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T00:00:00.000Z`;
const dayAt = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const nextMonthDay = (d) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), d)).toISOString().slice(0, 10);
};

async function organisation(publicKey = 'PUB-08') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Micro-importateur R62', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, 'Idempotency-Key': `r62-${Math.random()}-${n++}` }, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`);
    return res.body;
  };
  return { call, ok, businessId: created.body.entreprise.id };
}

const holder = {
  fullName: 'Karim Benali',
  birthDate: day('1990-04-12'),
  nationality: 'DZ',
  residence: 'DZ',
  otherPaidActivity: false,
  exclusivityDeclaredAt: day('2026-01-10'),
  anaeCardRef: 'ANAE-2026-117',
  anaeCardMicroImport: true,
  anaeCardValidUntil: day('2030-01-01'),
  nif: '199012345678901',
  casnosRef: 'CAS-4411',
  casnosAffiliatedAt: day('2026-01-15'),
  beaAccountRef: '00400123456789012345',
  beaCurrency: 'EUR',
};

/** The holder ready to travel: the file filled in, an authorisation in force. */
async function readyHolder(ctx) {
  await ctx.ok('PUT', '/micro-importation/titulaire', holder);
  const deposit = await ctx.ok('POST', '/micro-importation/autorisations', { depositedAt: day(dayAt(-50)), receiptRef: 'REC-77' });
  await ctx.ok('POST', `/micro-importation/autorisations/${deposit.autorisation.id}/decision`, { status: 'granted', decidedAt: day(dayAt(-45)), titleRef: 'TIT-2026-9', validFrom: day(dayAt(-45)), validUntil: day(dayAt(300)) });
}

const goodsOk = [{ label: 'Chemises coton', category: 'courant', quantity: 100, notPerishable: true, notPerishableReason: 'Textile sans durée de vie limitée' }];

async function tripOf(ctx, label, departAt, { goods = goodsOk, goodsAmount = DA(1_000_000) } = {}) {
  const op = (await ctx.ok('POST', '/operations', { kind: 'micro_import', label, country: 'TR', currency: 'DZD' })).operation;
  await ctx.ok('POST', `/operations/${op.id}/couts`, { kind: 'goods', amount: goodsAmount, currency: 'DZD' });
  await ctx.ok('PUT', `/operations/${op.id}/voyage`, { departAt: day(departAt), returnAt: day(departAt), goods, declarationRef: 'DEC-1', declarationAt: day(dayAt(0)) });
  return op;
}

describe('micro-import — the holder and the kind of operation (MI-01, MI-02)', () => {
  test('T-01 : le micro-importateur ne voit et ne crée que la micro-importation', async () => {
    const ctx = await organisation();
    const refs = await ctx.ok('GET', '/commerce/references');
    assert.deepEqual(refs.typesOperation, ['micro_import']);
    const refused = await ctx.call('POST', '/operations', { kind: 'import', label: 'Import', country: 'CN', currency: 'USD' });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'operationKindNotAllowed');
  });

  test('T-03 : la fiche est celle d’une personne, le compte BEA est masqué sans droit d’écriture', async () => {
    const ctx = await organisation();
    const saved = await ctx.ok('PUT', '/micro-importation/titulaire', holder);
    assert.equal(saved.titulaire.beaAccountRef, holder.beaAccountRef);
    const read = await ctx.ok('GET', '/micro-importation/titulaire');
    assert.equal(read.sansCapital, true);
    assert.equal(read.registreCommerce, 'dispense');
    assert.match(read.titulaire.beaAccountRef, /^•+ ?\d{4}$/);
  });

  test('T-04 : un autre public ne peut pas ouvrir ces routes', async () => {
    const ctx = await organisation('PUB-09');
    const res = await ctx.call('GET', '/micro-importation/titulaire');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.details.reason, 'moduleNotForPublic');
    // MI-32: the refused access is kept in the journal of the organisation that tried it.
    const kept = await prisma.finOrganizationJournal.findFirst({ where: { businessId: ctx.businessId, action: 'microImport.accessRefused' } });
    assert.ok(kept, 'the refusal is journaled');
  });
});

describe('micro-import — the authorisation (MI-04)', () => {
  test('T-05 : un dépôt ne vaut pas titre ; la réponse accordée ouvre les importations pour un an au plus', async () => {
    const ctx = await organisation();
    const deposit = await ctx.ok('POST', '/micro-importation/autorisations', { depositedAt: day(dayAt(-3)), receiptRef: 'REC-1' });
    let view = await ctx.ok('GET', '/micro-importation/autorisations');
    assert.equal(view.importationsOuvertes, false);
    assert.ok(view.autorisations[0].delivranceAttendue, 'the answer is expected within five working days');
    const tooLong = await ctx.call('POST', `/micro-importation/autorisations/${deposit.autorisation.id}/decision`, { status: 'granted', decidedAt: day(dayAt(0)), titleRef: 'T', validFrom: day(dayAt(0)), validUntil: day(dayAt(400)) });
    assert.equal(tooLong.status, 422);
    assert.equal(tooLong.body.error.details.reason, 'authorizationTooLong');
    await ctx.ok('POST', `/micro-importation/autorisations/${deposit.autorisation.id}/decision`, { status: 'granted', decidedAt: day(dayAt(0)), titleRef: 'T', validFrom: day(dayAt(0)), validUntil: day(dayAt(300)) });
    view = await ctx.ok('GET', '/micro-importation/autorisations');
    assert.equal(view.importationsOuvertes, true);
    const again = await ctx.call('POST', `/micro-importation/autorisations/${deposit.autorisation.id}/decision`, { status: 'refused', decidedAt: day(dayAt(0)) });
    assert.equal(again.body.error.details.reason, 'authorizationDecided');
  });
});

describe('micro-import — the trip, its conditions and its quota (MI-03, MI-05, MI-06)', () => {
  test('T-06 : sans fiche complète, le voyage n’est pas confirmable et nomme ce qui manque', async () => {
    const ctx = await organisation();
    const op = await tripOf(ctx, 'Voyage 1', nextMonthDay(15));
    const view = await ctx.ok('GET', `/operations/${op.id}/voyage`);
    assert.equal(view.confirmable, false);
    assert.ok(view.bloquantes.includes('casnos'));
    const refused = await ctx.call('POST', `/operations/${op.id}/voyage/confirmer`, {});
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error.details.reason, 'tripConditionsNotMet');
  });

  test('T-07 : deux voyages par mois, un troisième est refusé ; une annulation rend son rang', async () => {
    const ctx = await organisation();
    await readyHolder(ctx);
    const first = await tripOf(ctx, 'Voyage 1', nextMonthDay(1));
    const second = await tripOf(ctx, 'Voyage 2', nextMonthDay(2));
    const third = await tripOf(ctx, 'Voyage 3', nextMonthDay(3));
    assert.equal((await ctx.ok('POST', `/operations/${first.id}/voyage/confirmer`, {})).rang, 1);
    assert.equal((await ctx.ok('POST', `/operations/${second.id}/voyage/confirmer`, {})).rang, 2);
    const refused = await ctx.call('POST', `/operations/${third.id}/voyage/confirmer`, {});
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error.details.reason, 'tripsPerMonthExceeded');
    await ctx.ok('PUT', `/operations/${first.id}`, { status: 'cancelled' });
    assert.equal((await ctx.ok('POST', `/operations/${third.id}/voyage/confirmer`, {})).rang, 1, 'the cancelled trip gave its rank back');
  });

  test('T-08 : 1 900 000 DA de marchandises dépassent le plafond de 1 800 000 DA et bloquent la confirmation', async () => {
    const ctx = await organisation();
    await readyHolder(ctx);
    const op = await tripOf(ctx, 'Voyage trop gros', dayAt(2), { goodsAmount: DA(1_900_000) });
    const view = await ctx.ok('GET', `/operations/${op.id}/voyage`);
    assert.equal(view.plafond.depasse, true);
    assert.equal(view.plafond.depassement, DA(100_000));
    assert.ok(view.bloquantes.includes('plafond'));
  });

  test('T-09 : un produit à durée de vie limitée dont il reste moins de la moitié est bloquant', async () => {
    const ctx = await organisation();
    await readyHolder(ctx);
    const departAt = dayAt(2);
    const goods = [{ label: 'Crème', category: 'courant', quantity: 50, manufacturedAt: day(dayAt(-170)), expiresAt: day(dayAt(10)) }];
    const op = await tripOf(ctx, 'Voyage cosmétique', departAt, { goods });
    const view = await ctx.ok('GET', `/operations/${op.id}/voyage`);
    assert.equal(view.voyage.marchandises[0].controle.etat, 'bloquant');
    assert.ok(view.bloquantes.includes('marchandises'));
  });

  test('T-10 : un produit exclu du dispositif est bloquant', async () => {
    const ctx = await organisation();
    await readyHolder(ctx);
    const op = await tripOf(ctx, 'Voyage médicaments', dayAt(2), { goods: [{ label: 'Sirop', category: 'pharmaceutique', quantity: 10, notPerishable: true, notPerishableReason: 'Test' }] });
    const view = await ctx.ok('GET', `/operations/${op.id}/voyage`);
    assert.equal(view.voyage.marchandises[0].controle.raison, 'categorieExclue');
    assert.equal(view.confirmable, false);
  });
});

describe('micro-import — the customs (MI-09, MI-10)', () => {
  test('T-11 : 1 800 000 DA donnent 90 000 de droits, une base de 2 457 000 et 12 285 d’IFU, sans TVA', async () => {
    const ctx = await organisation();
    const op = await tripOf(ctx, 'Voyage douane', dayAt(2), { goodsAmount: DA(1_800_000) });
    const view = await ctx.ok('GET', `/operations/${op.id}/voyage`);
    assert.equal(view.douane.estimation.droits, DA(90_000));
    assert.equal(view.douane.estimation.majorationForfaitaire, DA(567_000));
    assert.equal(view.douane.estimation.assietteIfu, DA(2_457_000));
    assert.equal(view.douane.estimation.ifu, DA(12_285));
    assert.equal(view.douane.estimation.tvaImportation, 0);
  });

  test('T-12 : une liquidation différente de l’estimation demande son motif, puis l’écart est gardé', async () => {
    const ctx = await organisation();
    const op = await tripOf(ctx, 'Voyage douane', dayAt(2), { goodsAmount: DA(1_000_000) });
    const body = { customsRef: 'DD-9', customsValueOfficial: DA(1_100_000), dutiesOfficial: DA(55_000), ifuOfficial: DA(6_800), customsReceiptRef: 'Q-1', clearedAt: day(dayAt(3)) };
    const refused = await ctx.call('PUT', `/operations/${op.id}/douane`, body);
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'customsGapReasonRequired');
    const saved = await ctx.ok('PUT', `/operations/${op.id}/douane`, { ...body, customsGapReason: 'Valeur retenue par la douane' });
    assert.equal(saved.douane.ecart.valeurEnDouane, DA(100_000));
    assert.equal(saved.douane.motifEcart, 'Valeur retenue par la douane');
  });
});

describe('micro-import — the BEA account and the CASNOS (MI-07, MI-12)', () => {
  test('T-13 : un apport est l’argent du titulaire, un retrait ne peut pas dépasser le solde', async () => {
    const ctx = await organisation();
    const noAccount = await ctx.call('POST', '/micro-importation/compte', { account: 'bea', kind: 'apport', currency: 'EUR', amount: DA(5000), occurredAt: day(dayAt(-1)), externalRef: 'VIR-1' });
    assert.equal(noAccount.body.error.details.reason, 'beaAccountMissing');
    await ctx.ok('PUT', '/micro-importation/titulaire', holder);
    await ctx.ok('POST', '/micro-importation/compte', { account: 'bea', kind: 'apport', currency: 'EUR', amount: DA(5000), occurredAt: day(dayAt(-1)), externalRef: 'VIR-1' });
    const tooMuch = await ctx.call('POST', '/micro-importation/compte', { account: 'bea', kind: 'retrait', currency: 'EUR', amount: DA(6000), occurredAt: day(dayAt(0)), externalRef: 'RET-1' });
    assert.equal(tooMuch.body.error.details.reason, 'accountInsufficient');
    const twice = await ctx.call('POST', '/micro-importation/compte', { account: 'bea', kind: 'apport', currency: 'EUR', amount: DA(5000), occurredAt: day(dayAt(-1)), externalRef: 'VIR-1' });
    assert.equal(twice.body.error.details.reason, 'accountMoveDuplicate');
    const view = await ctx.ok('GET', '/micro-importation/compte');
    assert.equal(view.apportHorsChiffreAffaires, true);
    assert.equal(view.soldes.find((b) => b.compte === 'bea' && b.devise === 'EUR').solde, DA(5000));
  });

  test('T-14 : la CASNOS au forfait vaut 24 000 DA, au taux 15 % de la base ; l’avis remplace l’estimation', async () => {
    const ctx = await organisation();
    const year = new Date().getUTCFullYear();
    const flat = await ctx.ok('PUT', `/micro-importation/casnos/${year}`, { option: 'forfait' });
    assert.equal(flat.annee.theorique, DA(24_000));
    const noBase = await ctx.call('PUT', `/micro-importation/casnos/${year}`, { option: 'general' });
    assert.equal(noBase.body.error.details.reason, 'casnosBaseMissing');
    const rate = await ctx.ok('PUT', `/micro-importation/casnos/${year}`, { option: 'general', base: DA(1_000_000) });
    assert.equal(rate.annee.theorique, DA(150_000));
    const notice = await ctx.ok('PUT', `/micro-importation/casnos/${year}`, { option: 'general', base: DA(1_000_000), noticeRef: 'AV-1', noticeDue: DA(120_000) });
    assert.equal(notice.annee.du, DA(120_000));
    assert.equal(notice.annee.sourceDuMontant, 'avis');
    const paid = await ctx.ok('POST', `/micro-importation/casnos/${year}/paiements`, { amount: DA(50_000), paidAt: day(dayAt(0)), reference: 'PAY-1' });
    assert.equal(paid.annee.reste, DA(70_000));
  });
});

describe('micro-import — the VAT (MI-11)', () => {
  test('T-15 : aucune TVA sur une vente du micro-importateur, quel que soit son régime déclaré', async () => {
    const ctx = await organisation();
    const refused = await ctx.call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: dayAt(0), amountExcl: DA(10_000), taxAmount: DA(1_900), currency: 'DZD' });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'noVatUnderIfu');
  });
});
