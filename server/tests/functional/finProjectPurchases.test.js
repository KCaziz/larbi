import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// GP08-F003 (workbook, 2026-12-23): « rapprocher commande, réception, facture » — the project reads its real orders, with
// what was received and accepted and what the supplier invoiced; a gap is said, never corrected.

let t;
before(async () => { t = await boot(); });
beforeEach(() => t.reset());
after(() => t.close());
const day = (iso) => `${iso}T08:00:00.000Z`;

describe('the real purchases of a project', () => {
  test('an order linked to the project: received with a refusal, invoiced above the received value — both gaps are shown', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Usine', currency: 'DZD', publicKey: 'PUB-07' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const ok = async (method, path, json) => {
      const r = await t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
      assert.ok(r.status < 400, `${method} ${path} → ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
      return r.body;
    };
    const project = (await ok('POST', '/projets', { name: 'Ligne 2', nature: 'autre', budget: 100_000_000, currency: 'DZD' })).projet;
    assert.equal((await ok('GET', `/projets/${project.id}/achats`)).commandes.length, 0);
    const supplier = (await ok('POST', '/tiers', { kind: 'supplier', name: 'Équipementier' })).tiers;
    const order = (await ok('POST', '/achats/commandes', { contactId: supplier.id, orderedAt: day('2026-11-02'), expectedAt: day('2026-11-06'), category: 'equipement', projectId: project.id, lines: [{ label: 'Convoyeur', quantity: 10, unitPrice: 1_000_000 }] })).commande;
    await ok('POST', `/achats/commandes/${order.id}/approuver`, {});
    const line = order.lignes?.[0] ?? (await ok('GET', '/achats')).commandes.find((o) => o.id === order.id).lignes[0];
    await ok('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-08'), proof: 'BL-9', lines: [{ orderLineId: line.id, received: 10, accepted: 8, defect: 'Deux pièces abîmées' }] });
    await ok('POST', `/achats/commandes/${order.id}/facture`, { number: 'EQ-1', issuedAt: day('2026-11-10'), dueAt: day('2026-12-10'), amountExcl: 10_000_000, taxAmount: 1_900_000 });

    const v = await ok('GET', `/projets/${project.id}/achats`);
    assert.equal(v.commandes.length, 1);
    const o = v.commandes[0];
    assert.equal(o.valeurRecue, 8_000_000, '8 accepted × 1 000 000');
    assert.equal(o.ecartReception, true, 'received 10, accepted 8');
    assert.equal(o.ecartFacture, 2_000_000, 'invoiced 10 000 000 for 8 000 000 received');
    assert.equal(v.synthese.rapprochees, 0);
    assert.equal(v.synthese.ecartsFacture, 1);
  });
});
