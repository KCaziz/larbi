import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0143 (2026-12-07): « Gérer les offres et places attribuées » (Institution).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const admin = await t.admin();
  const manager = await t.adult();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Université', kind: 'institution', licences: 0, anonymityThreshold: 2 } })).body.espace;
  await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email } });
  const base = `/fin/partenaire/espaces/${space.id}`;
  const call = (method, path, json, user = manager) => t.request(method, `${base}${path}`, { user, json });
  const ok = async (method, path, json, user = manager) => {
    const res = await call(method, path, json, user);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const adminCall = (method, path, json) => t.request(method, `/admin/partenaires/places${path}`, { user: admin, json });
  const program = (await ok('POST', '/programmes', { name: 'Gestion', startsAt: '2026-11-01', milestones: [] })).programme;
  const cohort = (await ok('POST', `/programmes/${program.id}/cohortes`, { name: 'Promo 1' })).cohorte;
  return { admin, manager, space, call, ok, adminCall, cohort };
}

describe('ECR-0143 — offers and places of an institution', () => {
  test('nothing bought, an offer priced by the administrator, an invoice, paid, places given and taken, quota', async () => {
    const { manager, call, ok, adminCall, cohort } = await setUp();
    let v = await ok('GET', '/places');
    assert.deepEqual([v.offres.length, v.achats.length, v.synthese.placesEnVigueur], [0, 0, 0], 'no offer is invented');

    const offer = (await adminCall('POST', '/offres', { name: 'Parcours gestion', unitAmount: 1_500_000, currency: 'DZD', durationMonths: 12 })).body.offre;
    v = await ok('GET', '/places');
    assert.equal(v.offres[0].prixUnitaire, 1_500_000);

    assert.equal((await call('POST', '/places/achats', { offerId: offer.id, places: 2, contractRef: 'CTR-1', responsible: 'Mme Haddad', startsAt: '2020-01-01' })).body.error.details.reason, 'startInPast');
    const bought = (await ok('POST', '/places/achats', { offerId: offer.id, places: 2, contractRef: 'CTR-2026-07', responsible: 'Mme Haddad' })).achat;
    assert.deepEqual([bought.facture, bought.montant, bought.statut, bought.enVigueur], [`INS-${new Date().getUTCFullYear()}-0001`, 3_000_000, 'invoiced', false]);

    // Places can be given before the payment; they count once paid.
    let p = (await ok('POST', `/places/achats/${bought.id}/attributions`, { cohortId: cohort.id, places: 1, version: bought.version })).achat;
    assert.equal((await call('POST', `/places/achats/${bought.id}/attributions`, { cohortId: cohort.id, places: 1, version: bought.version })).body.error.details.reason, 'versionConflict');
    assert.deepEqual((await call('POST', `/places/achats/${bought.id}/attributions`, { cohortId: cohort.id, places: 3, version: p.version })).body.error.details, { reason: 'quotaReached', count: 2 });

    // The learners accept in their own accounts: not before the payment.
    const [a, b] = [await t.adult(), await t.adult()];
    await ok('POST', `/cohortes/${cohort.id}/invitations`, { emails: [a.email, b.email] });
    const accept = async (user) => {
      const [inv] = (await t.request('GET', '/fin/mes-cohortes', { user })).body.cohortes;
      return t.request('POST', `/fin/mes-cohortes/${inv.id}/accepter`, { user });
    };
    assert.equal((await accept(a)).body.error.details.reason, 'noLicenceLeft', 'unpaid: no place in force');

    assert.equal((await adminCall('POST', `/factures/${bought.id}`, { action: 'cancel' })).body.error.details.reason, 'noteRequired');
    assert.equal((await adminCall('POST', `/factures/${bought.id}`, { action: 'pay' })).status, 200);
    assert.equal((await adminCall('POST', `/factures/${bought.id}`, { action: 'pay' })).body.error.details.reason, 'notInvoiced');
    assert.equal((await accept(a)).status, 200);
    assert.equal((await accept(b)).body.error.details.reason, 'noLicenceLeft', 'one place, one learner');
    const notes = await t.prisma.finNotification.findMany({ where: { userId: manager.id, type: 'seats_quota' } });
    assert.equal(notes.length, 1, 'NOT-00143: the institution is told');

    p = (await ok('GET', '/places')).achats[0];
    assert.equal((await call('POST', `/places/achats/${bought.id}/attributions`, { cohortId: cohort.id, places: 0, version: p.version })).body.error.details.reason, 'placesTaken');
    await ok('POST', `/places/achats/${bought.id}/attributions`, { cohortId: cohort.id, places: 2, version: p.version });
    assert.equal((await accept(b)).status, 200);

    // An extension: a new invoice of the same offer.
    const ext = (await ok('POST', '/places/achats', { offerId: offer.id, places: 5, contractRef: 'CTR-2026-07-A1', responsible: 'Mme Haddad', extendsId: bought.id })).achat;
    assert.deepEqual([ext.nature, ext.facture.endsWith('0002')], ['extension', true]);
    v = await ok('GET', '/places');
    assert.deepEqual([v.synthese.placesEnVigueur, v.synthese.attribuees, v.synthese.occupees, v.synthese.aRegler], [2, 2, 2, 1]);
    assert.deepEqual(v.journal.map((l) => l.action).reverse(), ['seats.purchase', 'seats.allocated', 'seats.paid', 'seats.allocated', 'seats.extension']);

    // A price changed later never changes an invoice; an inactive offer is not sold.
    await adminCall('PATCH', `/offres/${offer.id}`, { active: false });
    assert.equal((await call('POST', '/places/achats', { offerId: offer.id, places: 1, contractRef: 'x', responsible: 'y' })).body.error.details.reason, 'offerInactive');
  });

  test('only the institution’s members; not the admin routes; a cohort without places keeps the licences', async () => {
    const { call, cohort } = await setUp();
    const stranger = await t.adult();
    assert.equal((await call('GET', '/places', undefined, stranger)).status, 404);
    assert.equal((await t.request('GET', '/admin/partenaires/places/factures', { user: stranger })).status, 403);
    // No purchase: licences 0 = no limit, as before.
    const learner = await t.adult();
    await call('POST', `/cohortes/${cohort.id}/invitations`, { emails: [learner.email] });
    const [inv] = (await t.request('GET', '/fin/mes-cohortes', { user: learner })).body.cohortes;
    assert.equal((await t.request('POST', `/fin/mes-cohortes/${inv.id}/accepter`, { user: learner })).status, 200);
  });
});
