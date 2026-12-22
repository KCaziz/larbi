import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-3 (2026-12-22): what a position requires, and the HR measures that follow, reach the HR screens.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('R61-3 — HR measures on the HR screens', () => {
  test('seniority on the register; position requirements give coverage and index; training completion', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const ok = async (method, path, json) => {
      const res = await call(method, path, json);
      assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
      return res.body;
    };

    const employee = (await ok('POST', '/personnel', { fullName: 'Karim A.', position: 'Technicien', contract: 'cdi', startedAt: '2020-01-01T00:00:00.000Z' })).salarie;
    const register = (await ok('GET', '/personnel')).salaries.find((e) => e.id === employee.id);
    assert.equal(register.anciennete.formule_id, 'CAL-0277');
    assert.ok(register.anciennete.annees >= 6, JSON.stringify(register.anciennete));

    // No requirement yet: not computed.
    let staff = await ok('GET', '/rh');
    assert.deepEqual([staff.salaries[0].competencesPoste.couverture.resultat, staff.salaries[0].competencesPoste.couverture.raison], [null, 'noRequirement']);

    assert.equal((await call('POST', '/rh/exigences', { position: 'Technicien', skill: 'Soudure', level: 5 })).status, 400, 'a level is 1 to 4');
    await ok('POST', '/rh/exigences', { position: 'technicien ', skill: 'Soudure', level: 3, weight: 3 });
    const second = (await ok('POST', '/rh/exigences', { position: 'Technicien', skill: 'Lecture de plans', level: 2 })).exigence;
    await ok('POST', `/rh/salaries/${employee.id}/competences`, { skill: 'Soudure', level: 4 });
    await ok('POST', '/rh/formations', { title: 'Sécurité', plannedAt: '2026-10-01' });
    const done = (await ok('POST', '/rh/formations', { title: 'Soudure TIG', plannedAt: '2026-09-01' })).formation;
    await ok('PUT', `/rh/formations/${done.id}`, { status: 'done' });

    staff = await ok('GET', '/rh');
    const c = staff.salaries[0].competencesPoste;
    // Soudure reached (weight 3, mastery 1), Lecture de plans not held (weight 1, mastery 0): coverage 1/2, index 3/4.
    assert.deepEqual([c.couverture.resultat, c.indice.resultat, c.manquantes.map((m) => m.skill)], [0.5, 0.75, ['Lecture de plans']]);
    assert.equal(staff.exigences.length, 2);
    assert.deepEqual([staff.completionFormations.resultat, staff.completionFormations.entrees], [0.5, { inscriptions: 2, terminees: 1 }]);

    await ok('DELETE', `/rh/exigences/${second.id}`);
    assert.equal((await ok('GET', '/rh')).salaries[0].competencesPoste.couverture.resultat, 1);
    assert.equal((await call('DELETE', `/rh/exigences/${second.id}`)).status, 404);

    // Another organisation does not reach this requirement.
    const stranger = await t.adult();
    const other = await t.request('POST', '/fin/entreprise', { user: stranger, json: { name: 'Autre', currency: 'DZD', publicKey: 'PUB-06' } });
    const first = staff.exigences.find((r) => r.skill === 'Soudure');
    assert.equal((await t.request('DELETE', `/fin/entreprise/rh/exigences/${first.id}`, { user: stranger, headers: { 'X-Organisation': other.body.entreprise.id } })).status, 404);
  });
});
