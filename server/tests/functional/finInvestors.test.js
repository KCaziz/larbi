import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { fileForm, PDF } from '../helpers/fixtures.js';

// Startups — capital et investisseurs (2026-12-07): ECR-0068 / ECR-0218, ECR-0220, ECR-0070.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-04') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Pousse', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, form) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json, form });
  const ok = async (method, path, json, form) => {
    const res = await call(method, path, json, form);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, call, ok };
}

describe('ECR-0068 / ECR-0218 — valuation and dilution', () => {
  test('without a register: percentages only; with one: shares, cap alert, saved and exported', async () => {
    const { ok, call } = await setUp();
    let sim = await ok('POST', '/levees/simulation', { valorisationAvant: 80_000_000, apport: 20_000_000 });
    assert.equal(sim.valorisationApres, 100_000_000);
    assert.equal(sim.partInvestisseurs, 0.2);
    assert.ok(sim.alertes.includes('noCapTable'));
    assert.equal(sim.partsNouvelles, null);
    assert.deepEqual((await ok('POST', '/levees/simulation', { valorisationAvant: 0, apport: 1 })).alertes, ['valuationNotPositive']);

    await ok('PUT', '/associes/capital', { partsAutorisees: 10_000 });
    const amina = (await ok('POST', '/associes', { nom: 'Amina', categorie: 'fondateur' })).associes[0];
    await ok('POST', '/associes/emissions', { associeId: amina.id, parts: 1000, date: '2026-01-10' });

    sim = await ok('POST', '/levees/simulation', { valorisationAvant: 80_000_000, apport: 20_000_000, options: 0.1, plafondDilution: 0.25 });
    assert.equal(sim.dilution, 0.3);
    assert.ok(sim.alertes.includes('aboveCap'));
    // T = 1000 / (1 − 0.2 − 0.1) ≈ 1428.57: 286 new shares, 143 in the pool.
    assert.equal(sim.partsNouvelles, 286);
    assert.equal(sim.partsOptions, 143);
    assert.equal(sim.partFondateursApres, 0.6998, '1000 / 1429 shares');

    const scenario = (await ok('POST', '/levees', { libelle: 'Amorçage', valorisationAvant: 80_000_000, apport: 20_000_000 })).scenario;
    assert.equal((await ok('GET', '/levees')).scenarios.length, 1);
    const csv = await call('GET', `/levees/${scenario.id}/export`);
    assert.equal(csv.status, 200);
    const liberal = await setUp('PUB-01');
    assert.equal((await liberal.call('GET', '/levees')).status, 403, 'not a startup module');
  });
});

describe('ECR-0220 / ECR-0070 — data room and investor pack', () => {
  test('completeness, versions; the pack leaves out the confidential piece; public link opened then revoked (410)', async () => {
    const { ok, call } = await setUp();
    assert.equal((await ok('GET', '/salle-documentaire')).completude.complets, 0);

    const statuts = (await ok('POST', '/salle-documentaire', { categorie: 'statuts', titre: 'Statuts signés' })).document;
    const pacte = (await ok('POST', '/salle-documentaire', { categorie: 'pacte', titre: 'Pacte', confidentiel: true })).document;
    assert.equal((await call('POST', `/salle-documentaire/${statuts.id}/controler`, {})).body.error.details.reason, 'noFile');
    await ok('POST', `/salle-documentaire/${statuts.id}/fichier`, undefined, fileForm(PDF, { name: 'statuts.pdf', type: 'application/pdf' }));
    await ok('POST', `/salle-documentaire/${statuts.id}/fichier`, undefined, fileForm(PDF, { name: 'statuts-v2.pdf', type: 'application/pdf' }));
    await ok('POST', `/salle-documentaire/${pacte.id}/fichier`, undefined, fileForm(PDF, { name: 'pacte.pdf', type: 'application/pdf' }));
    const room = await ok('GET', '/salle-documentaire');
    const doc = room.documents.find((d) => d.id === statuts.id);
    assert.equal(doc.versions.length, 2);
    assert.match(doc.versions[0].empreinte, /^[0-9a-f]{64}$/);
    assert.equal(room.completude.complets, 2);

    const period = { du: '2026-01-01', au: '2026-12-31', documents: [statuts.id, pacte.id] };
    const preview = (await ok('POST', '/dossiers-investisseurs/apercu', period)).apercu;
    assert.equal(preview.traction.etat, 'avantRevenus');
    assert.deepEqual(preview.annexes.map((a) => a.id), [statuts.id]);
    assert.equal(preview.exclues[0].raison, 'confidential');

    assert.equal((await call('POST', '/dossiers-investisseurs', { ...period, destinataire: 'Fonds Atlas', joursValidite: 30 })).status, 400, 'no consent, no pack');
    const made = await ok('POST', '/dossiers-investisseurs', { ...period, destinataire: 'Fonds Atlas', joursValidite: 30, consentement: true });
    assert.ok(made.secret);
    const stored = await t.prisma.finBusinessInvestorPack.findUnique({ where: { id: made.dossier.id } });
    assert.notEqual(stored.tokenHash, made.secret, 'only the fingerprint is kept');

    const opened = await t.request('GET', `/investisseurs/dossiers/${made.secret}`);
    assert.equal(opened.status, 200);
    assert.equal(opened.body.destinataire, 'Fonds Atlas');
    assert.equal((await t.request('GET', `/investisseurs/dossiers/${made.secret}/pieces/${pacte.id}`)).status, 404, 'the excluded piece is not served');
    assert.equal((await t.request('GET', `/investisseurs/dossiers/${made.secret}/pieces/${statuts.id}`)).status, 200);
    const listed = (await ok('GET', '/dossiers-investisseurs')).dossiers[0];
    assert.equal(listed.consultations, 1);
    assert.equal(listed.telechargements, 1);

    await ok('POST', `/dossiers-investisseurs/${made.dossier.id}/revoquer`, {});
    assert.equal((await t.request('GET', `/investisseurs/dossiers/${made.secret}`)).status, 410);
    assert.equal((await call('POST', `/dossiers-investisseurs/${made.dossier.id}/revoquer`, {})).status, 409);
  });
});
