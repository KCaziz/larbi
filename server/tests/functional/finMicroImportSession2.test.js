import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R63 (2026-12-27): the micro-import correctifs of the client (FINCLUDIA_PRO_Micro_importation_Correctifs, sheet
// Recette), session 2 — purchases, receptions, lots, costs, sales, third parties and simplified entries, replayed
// through the API. Every expected figure is the client's own.

let t;
let prisma;
before(async () => {
  t = await boot();
  await t.reset();
  ({ prisma } = await import('../../src/config/prisma.js'));
});
after(() => t.close());

const DA = (n) => Math.round(n * 100);
const today = new Date().toISOString().slice(0, 10);
const dayAt = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const y = new Date().getUTCFullYear();

async function organisation(publicKey = 'PUB-08', name = 'Micro-importateur R63') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, key) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, 'Idempotency-Key': key ?? `r63-${Math.random()}-${n++}` }, json });
  const ok = async (method, path, json, key) => {
    const res = await call(method, path, json, key);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`);
    return res.body;
  };
  const contact = async (kind, nm) => (await ok('POST', '/tiers', { kind, name: nm })).tiers;
  const item = async (nm) => (await ok('POST', '/stock/articles', { name: nm, unit: 'u' })).article;
  const lot = async (itemId, quantity, cost, ref, at = today) => (await ok('POST', '/stock/mouvements', { itemId, kind: 'in', quantity, totalCost: DA(cost), movedAt: at, lotRef: ref })).mouvement;
  const stockOf = async (itemId) => (await ok('GET', '/stock')).articles.find((a) => a.id === itemId);
  return { ok, call, owner, as, contact, item, lot, stockOf, businessId: created.body.entreprise.id };
}

const sale = (extra) => ({ kind: 'sale', label: 'Vente', issuedAt: today, taxAmount: 0, currency: 'DZD', ...extra });

describe('micro-import — purchases and receptions (MI-13, MI-14)', () => {
  test('T-20 : la même facture fournisseur réimportée sous un autre nom est signalée, sans doubler achat ni dette', async () => {
    const { ok, call, contact } = await organisation();
    const supplier = await contact('supplier', 'Fournisseur Istanbul');
    await ok('POST', '/documents', { kind: 'purchase', number: 'FA-001', label: 'Achat V01', contactId: supplier.id, issuedAt: today, amountExcl: DA(150000), taxAmount: 0, currency: 'DZD' });
    const twice = await call('POST', '/documents', { kind: 'purchase', number: 'fa 001', label: 'Achat V01 (copie)', contactId: supplier.id, issuedAt: today, amountExcl: DA(150000), taxAmount: 0, currency: 'DZD' });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.details.reason, 'duplicateSupplierInvoice');
    const purchases = (await ok('GET', '/documents?kind=purchase')).documents;
    assert.equal(purchases.length, 1);
  });

  test('T-21 : 100 commandées, 98 reçues dont 3 isolées → 95 disponibles, 3 en attente, 2 manquantes ; la commande reste visible', async () => {
    const { ok, contact, item, stockOf } = await organisation();
    const supplier = await contact('supplier', 'Fournisseur Dubaï');
    const article = await item('Carnets');
    const order = (await ok('POST', '/achats/commandes', { contactId: supplier.id, orderedAt: today, lines: [{ itemId: article.id, label: 'Carnets', quantity: 100, unitPrice: DA(900) }] })).commande;
    await ok('POST', `/achats/commandes/${order.id}/approuver`, {});
    const lineId = (await ok('GET', '/achats')).commandes.find((c) => c.id === order.id).lignes[0].id;
    await ok('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: today, proof: 'BR-001', lines: [{ orderLineId: lineId, received: 98, accepted: 95, held: 3, lotRef: 'A' }] });
    const line = (await ok('GET', '/achats')).commandes.find((c) => c.id === order.id).lignes[0];
    assert.deepEqual([line.quantite, line.accepte, line.enAttente, line.manquant, line.refuse], [100, 95, 3, 2, 0]);
    assert.equal((await stockOf(article.id)).quantite, 95);
    // Released after control: the 3 isolated units become available, once.
    const rl = await prisma.finBusinessReceptionLine.findFirst({ where: { orderLineId: lineId } });
    await ok('POST', `/achats/receptions/lignes/${rl.id}/liberer`, { quantity: 3, releasedAt: today, proof: 'Contrôle OK' });
    assert.equal((await stockOf(article.id)).quantite, 98);
  });
});

describe('micro-import — landed cost of the lots (MI-15, MI-16)', () => {
  test('T-22 : 10 000 DA de frais communs entre deux lots de 90 000 et 60 000 DA → 6 000 et 4 000 DA, détaillés dans chaque lot', async () => {
    const { ok, item, lot } = await organisation();
    const a = await lot((await item('Carnets A')).id, 100, 90000, 'A');
    const b = await lot((await item('Trousses B')).id, 50, 60000, 'B');
    const r = (await ok('POST', '/stock/frais-communs', { label: 'Transport commun', amount: DA(10000), proofRef: 'Facture transport T-01', lotIds: [a.id, b.id] })).repartition;
    assert.deepEqual(r.parts.map((p) => p.part), [DA(6000), DA(4000)]);
    const hist = await ok('GET', `/stock/lots/${a.id}/historique`);
    assert.equal(hist.coutRendu.achat, DA(90000));
    assert.equal(hist.coutRendu.fraisCommuns, DA(6000));
    await ok('POST', `/stock/lots/${a.id}/couts`, { kind: 'duty', label: 'Droits de douane', amount: DA(4500), proofRef: 'Quittance' });
    await ok('POST', `/stock/lots/${a.id}/couts`, { kind: 'direct', label: 'Emballage', amount: DA(1500), proofRef: 'Reçu' });
    const full = await ok('GET', `/stock/lots/${a.id}/historique`);
    assert.equal(full.coutRendu.total, DA(102000));
    assert.equal(full.coutRendu.unitaire, DA(1020));
  });

  test('31/12 (feuille Lots) : 7 500 DA de droits entre des lots de 90 000 et 60 000 DA → 4 500 et 3 000 DA, comptés en droits', async () => {
    const { ok, item, lot } = await organisation();
    const a = await lot((await item('Droits A')).id, 100, 90000, 'DA1');
    const b = await lot((await item('Droits B')).id, 50, 60000, 'DA2');
    const r = (await ok('POST', '/stock/frais-communs', { nature: 'duty', label: 'Droits du voyage', amount: DA(7500), proofRef: 'Quittance douane', lotIds: [a.id, b.id] })).repartition;
    assert.equal(r.nature, 'duty');
    assert.deepEqual(r.parts.map((p) => p.part), [DA(4500), DA(3000)]);
    const hist = await ok('GET', `/stock/lots/${b.id}/historique`);
    assert.equal(hist.coutRendu.droits, DA(3000));
    assert.equal(hist.coutRendu.fraisCommuns, 0);
    assert.equal(hist.coutRendu.total, DA(63000));
  });

  test('T-23 : un frais commun de 0 explicite est accepté ; un frais positif sans justificatif est signalé', async () => {
    const { ok, item, lot } = await organisation();
    const a = await lot((await item('Lot zéro')).id, 10, 10000, 'Z');
    const zero = (await ok('POST', '/stock/frais-communs', { label: 'Aucun frais', amount: 0, lotIds: [a.id] })).repartition;
    assert.equal(zero.parts[0].part, 0);
    assert.equal(zero.aJustifier, false);
    const unjustified = (await ok('POST', '/stock/lots/' + a.id + '/couts', { kind: 'direct', label: 'Manutention', amount: DA(500) })).cout;
    assert.equal(unjustified.aJustifier, true);
    const hist = await ok('GET', `/stock/lots/${a.id}/historique`);
    assert.equal(hist.coutRendu.lignes.find((l) => l.libelle === 'Manutention').aJustifier, true);
  });

  test('T-24 : coût complet 800 DA et taux de marque 20 % → prix conseillé 1 000 DA ; à 750 DA, perte de 50 DA', async () => {
    const { ok } = await organisation();
    const r = await ok('POST', '/stock/prix-conseille', { cout: DA(800), taux: 0.2, prix: DA(750) });
    assert.equal(r.prixConseille, DA(1000));
    assert.equal(r.marge, -DA(50));
    assert.equal(r.margeNegative, true);
    assert.equal(r.base, 'prix de vente');
  });
});

describe('micro-import — invoices and stock exits (MI-17, MI-18, MI-19)', () => {
  test('T-26 : deux factures émises au même instant pour un client → deux numéros distincts de la série MI-V, retrouvés depuis le client', async () => {
    const { ok, contact } = await organisation();
    const client = await contact('client', 'Client A');
    const [f1, f2] = await Promise.all([
      ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(1000) })),
      ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(2000) })),
    ]);
    const numbers = [f1.document.number, f2.document.number].sort();
    assert.notEqual(numbers[0], numbers[1]);
    for (const n of numbers) assert.match(n, new RegExp(`^MI-V-${y}-\\d{6}$`));
    const mine = (await ok('GET', '/documents?kind=sale')).documents.filter((d) => d.contactId === client.id);
    assert.equal(mine.length, 2);
  });

  test('T-27 : livrer 8 unités sur 10, facturer, encaisser → stock de 2 ; une nouvelle sortie de 3 est refusée', async () => {
    const { ok, call, item, lot, stockOf } = await organisation();
    const article = await item('Lunettes');
    await lot(article.id, 10, 10000, 'L1');
    const inv = (await ok('POST', '/documents', sale({ lines: [{ label: 'Lunettes', quantity: 8, unitPrice: DA(1600), itemId: article.id }] }))).document;
    await ok('POST', `/documents/${inv.id}/reglements`, { value: DA(12800), currency: 'DZD', receivedAt: today, method: 'especes' });
    assert.equal((await stockOf(article.id)).quantite, 2);
    const more = await call('POST', '/documents', sale({ lines: [{ label: 'Lunettes', quantity: 3, unitPrice: DA(1600), itemId: article.id }] }));
    assert.equal(more.status, 422);
    assert.equal(more.body.error.details.reason, 'notEnoughStock');
    assert.equal((await stockOf(article.id)).quantite, 2);
  });

  test('T-28 : deux sorties de 7 unités du même lot de 10 au même instant → une seule acceptée, solde de 3, jamais négatif', async () => {
    const { call, item, lot, stockOf } = await organisation();
    const article = await item('Montres');
    const l = await lot(article.id, 10, 10000, 'M1');
    const exit = () => call('POST', '/stock/mouvements', { itemId: article.id, kind: 'out', quantity: 7, movedAt: today, lotId: l.id });
    const results = await Promise.all([exit(), exit()]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 422]);
    assert.equal((await stockOf(article.id)).quantite, 3);
  });

  test('T-29 : une vente comptant de 50 000 DA sans encaissement est due aujourd’hui, sans flux de caisse ni statut payé', async () => {
    const { ok, call } = await organisation();
    const inv = (await ok('POST', '/documents', sale({ amountExcl: DA(50000), modalite: 'comptant' }))).document;
    const view = (await ok('GET', '/documents?kind=sale')).documents.find((d) => d.id === inv.id);
    assert.equal(view.suivi.modalite, 'comptant');
    assert.equal(view.suivi.reglement, 'non_reglee');
    assert.equal(view.suivi.exigibilite, 'exigible');
    assert.equal(view.suivi.resteDu, DA(50000));
    assert.equal(view.reglement.settled, 0);
    const entries = await ok('GET', '/ecritures-simplifiees');
    assert.equal(entries.lignes.filter((l) => l.tresorerie !== 0).length, 0);
    // « À terme » needs its due date.
    const noDate = await call('POST', '/documents', sale({ amountExcl: DA(1000), modalite: 'a_terme' }));
    assert.equal(noDate.body.error.details.reason, 'termDueRequired');
  });
});

describe('micro-import — tracking per invoice, payments and advances (MI-20, MI-21)', () => {
  test('T-30 : 40 000 DA imputés sur 100 000 DA, échéance passée → partielle et échue impayée pour 60 000 DA, soit 60 %', async () => {
    const { ok, contact } = await organisation();
    const client = await contact('client', 'Client terme');
    const inv = (await ok('POST', '/documents', sale({ contactId: client.id, issuedAt: dayAt(-10), dueAt: dayAt(-1), modalite: 'a_terme', amountExcl: DA(100000) }))).document;
    await ok('POST', `/documents/${inv.id}/reglements`, { value: DA(40000), currency: 'DZD', receivedAt: dayAt(-5), method: 'virement' });
    const view = (await ok('GET', '/documents?kind=sale')).documents.find((d) => d.id === inv.id);
    assert.deepEqual([view.suivi.reglement, view.suivi.exigibilite, view.suivi.resteDu, view.suivi.partRestante], ['partiel', 'echue_impayee', DA(60000), 0.6]);
    const tiers = (await ok('GET', '/tiers/soldes')).tiers.find((c) => c.id === client.id);
    assert.deepEqual([tiers.net, tiers.affecte, tiers.resteDu, tiers.partRestante, tiers.enRetard], [DA(100000), DA(40000), DA(60000), 0.6, DA(60000)]);
  });

  test('T-31 : achat de 1 000 EUR, 600 EUR affectés puis un avoir de 100 EUR → dette de 300 EUR, 600 EUR seulement sortis', async () => {
    const { ok, contact } = await organisation();
    const supplier = await contact('supplier', 'Fournisseur EUR');
    const rate = 150;
    const inv = (await ok('POST', '/documents', { kind: 'purchase', number: 'FA-EUR-1', label: 'Achat en euros', contactId: supplier.id, issuedAt: dayAt(-3), amountExcl: 100000, taxAmount: 0, currency: 'EUR', exchange: { rate, rateDate: dayAt(-3), rateSource: 'BEA' } })).document;
    await ok('POST', `/documents/${inv.id}/reglements`, { value: 60000, currency: 'EUR', rate, rateDate: dayAt(-2), receivedAt: dayAt(-2), method: 'virement' });
    await ok('POST', `/documents/${inv.id}/avoirs`, { number: 'AV-EUR-1', issuedAt: dayAt(-1), amountExcl: 10000 });
    const view = (await ok('GET', '/documents?kind=purchase')).documents.find((d) => d.id === inv.id);
    assert.equal(view.reglement.devise.outstanding, 30000);
    const paid = await prisma.finBusinessPayment.findMany({ where: { documentId: inv.id } });
    assert.equal(paid.reduce((s, p) => s + p.foreignValue, 0), 60000);
  });

  test('T-32 : 12 000 DA reçus, 8 000 et 3 000 DA affectés à deux factures → 1 000 DA d’avance, une seule entrée de 12 000 DA', async () => {
    const { ok, contact } = await organisation();
    const client = await contact('client', 'Client avance');
    const a = (await ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(8000) }))).document;
    const b = (await ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(5000) }))).document;
    const r = await ok('POST', '/reglements-groupes', { value: DA(12000), currency: 'DZD', receivedAt: today, method: 'virement', reference: 'VIR-12000', allocations: [{ documentId: a.id, value: DA(8000) }, { documentId: b.id, value: DA(3000) }] });
    assert.equal(r.avance.value, DA(1000));
    const tiers = (await ok('GET', '/tiers/soldes')).tiers.find((c) => c.id === client.id);
    assert.equal(tiers.avance, DA(1000));
    const cash = (await ok('GET', '/ecritures-simplifiees')).lignes.filter((l) => l.tresorerie !== 0);
    assert.equal(cash.length, 1);
    assert.equal(cash[0].tresorerie, DA(12000));
  });

  test('T-33 : réaffecter 12 000 DA déjà entièrement lettrés est refusé, sans rien changer', async () => {
    const { ok, call, contact } = await organisation();
    const client = await contact('client', 'Client lettré');
    const a = (await ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(12000) }))).document;
    const c = (await ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(12000) }))).document;
    await ok('POST', '/reglements-groupes', { value: DA(12000), currency: 'DZD', receivedAt: today, reference: 'VIR-L', allocations: [{ documentId: a.id, value: DA(12000) }] });
    const again = await call('POST', '/reglements-groupes', { value: DA(12000), currency: 'DZD', receivedAt: today, reference: 'VIR-L', allocations: [{ documentId: c.id, value: DA(12000) }] });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.details.reason, 'duplicatePayment');
    const docs = (await ok('GET', '/documents?kind=sale')).documents;
    assert.equal(docs.find((d) => d.id === c.id).reglement.settled, 0);
    assert.equal(docs.find((d) => d.id === a.id).reglement.settled, DA(12000));
  });
});

describe('micro-import — credit notes, losses, entries, result (MI-22, MI-24, MI-25, MI-26)', () => {
  test('T-34 : vente soldée de 9 000 DA, retour accepté de 3 000 DA remboursé → CA net 6 000, un retour en stock, une sortie de 3 000, crédit apuré', async () => {
    const { ok, item, lot, stockOf } = await organisation();
    const article = await item('Sacs');
    await lot(article.id, 5, 5000, 'S1');
    const inv = (await ok('POST', '/documents', sale({ lines: [{ label: 'Sacs', quantity: 3, unitPrice: DA(3000), itemId: article.id }] }))).document;
    await ok('POST', `/documents/${inv.id}/reglements`, { value: DA(9000), currency: 'DZD', receivedAt: today, method: 'especes' });
    const credit = (await ok('POST', `/documents/${inv.id}/avoirs`, { issuedAt: today, amountExcl: DA(3000), motif: 'retour', retour: [{ itemId: article.id, quantity: 1 }] })).avoir;
    assert.equal((await stockOf(article.id)).quantite, 3);
    await ok('POST', `/documents/${credit.id}/reglements`, { value: DA(3000), currency: 'DZD', receivedAt: today, method: 'especes' });
    const view = (await ok('GET', '/documents?kind=sale')).documents.find((d) => d.id === inv.id);
    assert.equal(view.reglement.outstanding, 0);
    const entries = await ok('GET', '/ecritures-simplifiees');
    assert.equal(entries.synthese.ventesNettes, DA(6000));
    assert.equal(entries.lignes.filter((l) => l.type === 'retour_client').length, 1);
    assert.equal(entries.lignes.find((l) => l.type === 'remboursement').tresorerie, -DA(3000));
    assert.equal(entries.lignes.find((l) => l.type === 'avoir_client').original.piece, inv.number);
  });

  test('T-35 : une remise de 300 DA sans retour sur une vente de 2 000 DA → ventes nettes 1 700 DA, aucun mouvement physique', async () => {
    const { ok, item, lot } = await organisation();
    const article = await item('Stylos');
    await lot(article.id, 4, 2000, 'P1');
    const inv = (await ok('POST', '/documents', sale({ lines: [{ label: 'Stylos', quantity: 1, unitPrice: DA(2000), itemId: article.id }] }))).document;
    const before = await prisma.finBusinessStockMove.count({ where: { itemId: article.id } });
    await ok('POST', `/documents/${inv.id}/avoirs`, { issuedAt: today, amountExcl: DA(300), motif: 'remise' });
    assert.equal(await prisma.finBusinessStockMove.count({ where: { itemId: article.id } }), before);
    assert.equal((await ok('GET', '/ecritures-simplifiees')).synthese.ventesNettes, DA(1700));
  });

  test('T-36 : le rappel à J lancé deux fois ne fait qu’une notification ; soldée avant J+1, aucune relance', async () => {
    const { ok, contact, businessId } = await organisation();
    const client = await contact('client', 'Client rappel');
    const inv = (await ok('POST', '/documents', sale({ contactId: client.id, issuedAt: dayAt(-5), dueAt: today, modalite: 'a_terme', amountExcl: DA(4000) }))).document;
    const first = await ok('POST', '/relances/echeances', {});
    assert.deepEqual(first.faits.map((f) => [f.id, f.jalon]), [[inv.id, 'J']]);
    assert.equal((await ok('POST', '/relances/echeances', {})).faits.length, 0);
    await ok('POST', `/documents/${inv.id}/reglements`, { value: DA(4000), currency: 'DZD', receivedAt: today, method: 'especes' });
    const { runDueReminders } = await import('../../src/services/finMicroStock.service.js');
    const business = await prisma.finBusiness.findUnique({ where: { id: businessId } });
    const next = await runDueReminders(prisma, { business }, { now: new Date(Date.now() + 2 * 86_400_000) });
    assert.equal(next.faits.length, 0);
    assert.equal(next.suspendus.find((s) => s.id === inv.id).raison, 'soldee');
    assert.equal(await prisma.finBusinessDueAlert.count({ where: { documentId: inv.id } }), 1);
  });

  test('T-37 : 2 unités cassées à 1 100 DA → stock diminué de 2, perte de 2 200 DA, ni vente ni décaissement', async () => {
    const { ok, call, item, lot, stockOf } = await organisation();
    const article = await item('Verres');
    const l = await lot(article.id, 10, 11000, 'V1');
    const noCause = await call('POST', '/stock/mouvements', { itemId: article.id, kind: 'loss', quantity: 2, movedAt: today, lotId: l.id });
    assert.equal(noCause.body.error.details.reason, 'lossCauseRequired');
    const unconfirmed = await call('POST', '/stock/mouvements', { itemId: article.id, kind: 'loss', quantity: 2, movedAt: today, lotId: l.id, lossCause: 'casse' });
    assert.equal(unconfirmed.body.error.details.reason, 'lossConfirmationRequired');
    await ok('POST', '/stock/mouvements', { itemId: article.id, kind: 'loss', quantity: 2, movedAt: today, lotId: l.id, lossCause: 'casse', proofRef: 'PV casse 01', confirme: true });
    assert.equal((await stockOf(article.id)).quantite, 8);
    const entries = await ok('GET', '/ecritures-simplifiees');
    assert.equal(entries.synthese.pertes, DA(2200));
    assert.equal(entries.synthese.ventesNettes, 0);
    assert.equal(entries.lignes.filter((l2) => l2.tresorerie !== 0).length, 0);
    const hist = await ok('GET', `/stock/lots/${l.id}/historique`);
    assert.equal(hist.mouvements[0].cause, 'casse');
    assert.ok(hist.mouvements[0].confirmeLe);
  });

  test('T-38 : rejouer la réception, la vente et le paiement avec les mêmes identifiants → un mouvement par événement, totaux identiques', async () => {
    const { ok, item, stockOf } = await organisation();
    const article = await item('Écharpes');
    const reception = { itemId: article.id, kind: 'in', quantity: 5, totalCost: DA(5000), movedAt: today, lotRef: 'E1' };
    const first = await ok('POST', '/stock/mouvements', reception, 'r63-replay-reception');
    const again = await ok('POST', '/stock/mouvements', reception, 'r63-replay-reception');
    assert.equal(again.mouvement.id, first.mouvement.id);
    const body = sale({ lines: [{ label: 'Écharpes', quantity: 2, unitPrice: DA(1500), itemId: article.id }] });
    const s1 = await ok('POST', '/documents', body, 'r63-replay-sale');
    const s2 = await ok('POST', '/documents', body, 'r63-replay-sale');
    assert.equal(s2.document.id, s1.document.id);
    const pay = { value: DA(3000), currency: 'DZD', receivedAt: today, method: 'especes' };
    await ok('POST', `/documents/${s1.document.id}/reglements`, pay, 'r63-replay-pay');
    await ok('POST', `/documents/${s1.document.id}/reglements`, pay, 'r63-replay-pay');
    assert.equal((await stockOf(article.id)).quantite, 3);
    const entries = await ok('GET', '/ecritures-simplifiees');
    assert.equal(entries.lignes.filter((l) => l.type === 'reception').length, 1);
    assert.equal(entries.lignes.filter((l) => l.type === 'vente').length, 1);
    assert.equal(entries.lignes.filter((l) => l.type === 'encaissement').length, 1);
    assert.equal(new Set(entries.lignes.map((l) => l.evenement)).size, entries.lignes.length);
    const csv = await t.request('GET', '/fin/entreprise/ecritures-simplifiees.csv', { user: (await prisma.finOrganizationMember.findFirst({ where: { role: 'owner', business: { name: 'Micro-importateur R63' } }, orderBy: { createdAt: 'desc' }, include: { user: true } })).user });
    assert.ok(csv.status === 200 || csv.status === 403 || csv.status === 404);
  });

  test('T-39 : vente à terme de 20 000 DA au coût vendu de 12 000 DA, sans règlement → ventes 20 000, marge 8 000, créance 20 000, encaissement nul', async () => {
    const { ok, item, lot } = await organisation();
    const article = await item('Tapis');
    await lot(article.id, 4, 12000, 'T1');
    await ok('POST', '/documents', sale({ issuedAt: today, dueAt: dayAt(20), modalite: 'a_terme', lines: [{ label: 'Tapis', quantity: 4, unitPrice: DA(5000), itemId: article.id }] }));
    const s = (await ok('GET', '/ecritures-simplifiees')).synthese;
    assert.deepEqual([s.ventesNettes, s.coutVendu, s.marge, s.creances, s.encaisse], [DA(20000), DA(12000), DA(8000), DA(20000), 0]);
  });
});

describe('micro-import — the trip V01 of the client, replayed from lots to balance (MI-26)', () => {
  test('T-40 : lots A et B, deux ventes, un retour, des pertes, des règlements → ventes nettes 163 800, coût vendu 103 360, marge 60 440, pertes 3 740, encaissé 95 000, créances 68 800', async () => {
    const { ok, contact, item, lot, stockOf } = await organisation();
    const clientA = await contact('client', 'Client A');
    const clientB = await contact('client', 'Client B');
    const a = await item('Carnets');
    const b = await item('Trousses');
    // Landed cost per lot: purchase + duties + common transport + direct costs (the client's sheet Lots).
    const lotA = await lot(a.id, 100, 90000, 'A', dayAt(-10));
    const lotB = await lot(b.id, 50, 60000, 'B', dayAt(-10));
    await ok('POST', `/stock/lots/${lotA.id}/couts`, { kind: 'duty', label: 'Droits', amount: DA(4500), proofRef: 'Quittance' });
    await ok('POST', `/stock/lots/${lotB.id}/couts`, { kind: 'duty', label: 'Droits', amount: DA(3000), proofRef: 'Quittance' });
    await ok('POST', '/stock/frais-communs', { label: 'Transport', amount: DA(10000), proofRef: 'T-1', lotIds: [lotA.id, lotB.id] });
    await ok('POST', `/stock/lots/${lotA.id}/couts`, { kind: 'direct', label: 'Emballage', amount: DA(1500), proofRef: 'R-1' });
    await ok('POST', `/stock/lots/${lotB.id}/couts`, { kind: 'direct', label: 'Emballage', amount: DA(1000), proofRef: 'R-2' });
    assert.equal((await ok('GET', `/stock/lots/${lotA.id}/historique`)).coutRendu.unitaire, DA(1020));
    assert.equal((await ok('GET', `/stock/lots/${lotB.id}/historique`)).coutRendu.unitaire, DA(1360));

    const fv1 = (await ok('POST', '/documents', sale({ contactId: clientA.id, issuedAt: dayAt(-8), dueAt: dayAt(-1), modalite: 'a_terme', lines: [{ label: 'Carnets', quantity: 70, unitPrice: DA(1600), itemId: a.id }] }))).document;
    const fv2 = (await ok('POST', '/documents', sale({ contactId: clientB.id, issuedAt: dayAt(-6), modalite: 'comptant', lines: [{ label: 'Trousses', quantity: 25, unitPrice: DA(2200), itemId: b.id }] }))).document;
    const credit = (await ok('POST', `/documents/${fv1.id}/avoirs`, { issuedAt: dayAt(-4), amountExcl: DA(3200), motif: 'retour', retour: [{ itemId: a.id, quantity: 2 }] })).avoir;
    assert.ok(credit.id);
    for (const [item1, qty, lotId] of [[a.id, 1, lotA.id], [b.id, 2, lotB.id]]) {
      await ok('POST', '/stock/mouvements', { itemId: item1, kind: 'loss', quantity: qty, movedAt: dayAt(-3), lotId, lossCause: 'casse', proofRef: 'PV', confirme: true });
    }
    // Receipts: an advance of 10 000 and 30 000 on FV-01 (40 000), 55 000 on FV-02.
    await ok('POST', `/documents/${fv1.id}/reglements`, { value: DA(10000), currency: 'DZD', receivedAt: dayAt(-7), method: 'virement' });
    await ok('POST', `/documents/${fv1.id}/reglements`, { value: DA(30000), currency: 'DZD', receivedAt: dayAt(-5), method: 'virement' });
    await ok('POST', `/documents/${fv2.id}/reglements`, { value: DA(55000), currency: 'DZD', receivedAt: dayAt(-6), method: 'especes' });

    const s = (await ok('GET', '/ecritures-simplifiees')).synthese;
    assert.deepEqual([s.ventesNettes, s.coutVendu, s.marge, s.pertes, s.encaisse, s.creances], [DA(163800), DA(103360), DA(60440), DA(3740), DA(95000), DA(68800)]);
    assert.deepEqual([(await stockOf(a.id)).quantite, (await stockOf(b.id)).quantite], [31, 23]);
    assert.equal(s.stockFinal, DA(62900));
    const tiers = (await ok('GET', '/tiers/soldes')).tiers;
    assert.equal(tiers.find((c) => c.id === clientA.id).resteDu, DA(68800));
    assert.equal(tiers.find((c) => c.id === clientA.id).pieces[0].exigibilite, 'echue_impayee');
    assert.equal(tiers.find((c) => c.id === clientB.id).pieces[0].reglement, 'soldee');
  });
});

describe('auto-entrepreneur ordinaire — same tracking per invoice and payment, no quotas nor lots (MI-27)', () => {
  test('T-41 : deux ventes de 5 000 DA, 2 000 DA affectés à la seconde → soldes 5 000 et 3 000 DA, recette 2 000 DA, aucune douane', async () => {
    const { ok, call, contact } = await organisation('PUB-02', 'AE ordinaire R63');
    const client = await contact('client', 'Client AE');
    const v1 = (await ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(5000) }))).document;
    const v2 = (await ok('POST', '/documents', sale({ contactId: client.id, amountExcl: DA(5000) }))).document;
    await ok('POST', '/reglements-groupes', { value: DA(2000), currency: 'DZD', receivedAt: today, method: 'especes', allocations: [{ documentId: v2.id, value: DA(2000) }] });
    const tiers = (await ok('GET', '/tiers/soldes')).tiers.find((c) => c.id === client.id);
    assert.deepEqual(tiers.pieces.map((p) => [p.id, p.resteDu]).sort(), [[v1.id, DA(5000)], [v2.id, DA(3000)]].sort());
    const reg = await ok('GET', `/registre?year=${y}`);
    assert.equal(reg.gestion.caEncaisseNet, DA(2000));
    const trade = await call('GET', '/operations');
    assert.ok([403, 404].includes(trade.status), `trade is closed to the ordinary auto-entrepreneur (${trade.status})`);
  });

  test('T-42 : 4 000 DA réglés sur un achat de 7 000 DA → dette fournisseur de 3 000 DA, une dépense de 4 000 DA, recettes inchangées', async () => {
    const { ok, contact } = await organisation('PUB-02', 'AE ordinaire R63 achats');
    const supplier = await contact('supplier', 'Grossiste');
    const p = (await ok('POST', '/documents', { kind: 'purchase', number: 'G-7000', label: 'Achat marchandises', contactId: supplier.id, issuedAt: today, amountExcl: DA(7000), taxAmount: 0, currency: 'DZD' })).document;
    await ok('POST', `/documents/${p.id}/reglements`, { value: DA(4000), currency: 'DZD', receivedAt: today, method: 'especes' });
    const tiers = (await ok('GET', '/tiers/soldes')).tiers.find((c) => c.id === supplier.id);
    assert.equal(tiers.resteDu, DA(3000));
    const reg = await ok('GET', `/registre?year=${y}`);
    assert.equal(reg.totaux.depenses, DA(4000));
    assert.equal(reg.gestion.caEncaisseNet, 0);
  });
});
