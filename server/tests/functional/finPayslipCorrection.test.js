import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// MES-0551 (2026-12-24): the versioned correction of a validated payslip (« bulletin rectificatif »). Amounts in centimes.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;

async function validatedRun() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const hr = await t.adult();
  const invited = await call('POST', '/membres', { email: hr.email, role: 'hr_manager' });
  await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: hr });
  const employee = (await call('POST', '/personnel', { fullName: 'Nadia B.', position: 'Comptable', contract: 'cdi', startedAt: '2020-01-01T00:00:00.000Z' })).body.salarie;
  assert.equal((await call('PUT', `/paie/salaries/${employee.id}`, { baseSalary: DA(60000) })).status, 200);
  const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
  const slip = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];
  return { owner, hr, call, run, slip };
}

describe('MES-0551 — the corrected payslip', () => {
  test('a draft is edited, not corrected; once validated, a correction is a new version with its differences, the bulletin and its seal stay', async () => {
    const { hr, call, run, slip } = await validatedRun();
    const early = await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { bonuses: DA(5000), reason: 'prime oubliée' });
    assert.equal(early.status, 409);
    assert.equal(early.body.error.details.reason, 'runNotValidated');
    assert.equal((await call('POST', `/paie/lots/${run.id}/controler`, {}, hr)).status, 200);
    assert.equal((await call('POST', `/paie/lots/${run.id}/valider`, {}, hr)).status, 200);
    const sealed = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];

    assert.equal((await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { bonuses: DA(5000) })).status, 400, 'a reason is required');
    const first = await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { bonuses: DA(5000), reason: 'prime oubliée' });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.equal(first.body.rectificatif.version, 1);
    assert.equal(first.body.rectificatif.ecarts.gross, DA(5000));
    assert.ok(first.body.rectificatif.ecarts.net > 0 && first.body.rectificatif.ecarts.net < DA(5000), 'the net moves by less than the bonus: contributions and IRG follow');

    const second = await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { bonuses: DA(3000), reason: 'prime ramenée à 3 000' });
    assert.equal(second.status, 201);
    assert.equal(second.body.rectificatif.version, 2);
    assert.equal(second.body.rectificatif.ecarts.gross, -DA(2000), 'the difference is with the version before, not the bulletin');

    const same = await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { bonuses: DA(3000), reason: 'rien' });
    assert.equal(same.status, 422);

    const lot = (await call('GET', `/paie/lots/${run.id}`)).body.lot;
    assert.equal(lot.slips[0].gross, sealed.gross, 'the validated bulletin is never rewritten');
    assert.equal(lot.slips[0].sceau, sealed.sceau, 'its seal stays');
    assert.equal(lot.regularisations.lignes.length, 2);
    assert.equal(lot.regularisations.ecarts.gross, DA(3000));
    assert.equal(lot.regularisations.totauxApres.gross, sealed.gross + DA(3000));
    assert.equal(await t.prisma.finOrganizationJournal.count({ where: { action: 'payroll.slipCorrected' } }), 2);
  });

  test('outside the organisation, nothing exists', async () => {
    const { hr, call, run, slip } = await validatedRun();
    await call('POST', `/paie/lots/${run.id}/controler`, {}, hr);
    await call('POST', `/paie/lots/${run.id}/valider`, {}, hr);
    const stranger = await t.adult();
    assert.equal((await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { bonuses: DA(1), reason: 'x' }, stranger)).status, 404);
  });
});
