import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { investControls, investPath } from '../../src/constants/finInvestAlgeria.js';

// test.txt D1 (2026-12-20) — ECR-0379 « Investir en Algérie » (09_FINCLUDIA_Diaspora): entries → path, pieces,
// contacts; « Constituer checklist » follows the référentiel public P14 (P15 for a foreign form); the completeness
// is the pieces obtained over the pieces asked. Built only on the client's référentiel (P14, P15, I01–I04).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'EUR', publicKey: 'PUB-10' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

describe('the investment path (pure)', () => {
  test('a house built from France by a person: land and permit, no company, the procuration asked', () => {
    const p = investPath({ typeProjet: 'construction', paysResidence: 'FR', forme: 'J01' });
    const steps = p.etapes.map((s) => s.id);
    assert.deepEqual(steps.slice(0, 2), ['residence', 'mandataire']);
    assert.ok(steps.includes('foncier') && steps.includes('autorisations'));
    const pieces = p.pieces.map((x) => x.id);
    for (const id of ['procuration', 'titre_foncier', 'certificat_urbanisme', 'permis_construire', 'origine_fonds']) assert.ok(pieces.includes(id), id);
    assert.ok(!pieces.includes('statuts'), 'no company: no articles');
    assert.ok(!pieces.includes('attestation_aapi'), 'no advantages asked: no AAPI certificate');
    assert.ok(p.interlocuteurs.some((c) => c.id === 'apc'));
    assert.deepEqual(p.publics, ['P14']);
  });

  test('a foreign subsidiary asking advantages: AAPI before realisation, transfer guarantee, P14 + P15', () => {
    const p = investPath({ typeProjet: 'industrie', paysResidence: 'CA', forme: 'J18', avantages: true });
    assert.equal(p.etapes.find((s) => s.id === 'secteur').ref, 'I01');
    assert.equal(p.etapes.find((s) => s.id === 'banque').ref, 'I02');
    assert.ok(p.pieces.some((x) => x.id === 'attestation_aapi') && p.pieces.some((x) => x.id === 'statuts'));
    assert.deepEqual(p.circuits, ['I01', 'I02', 'I03', 'I04']);
    assert.deepEqual(p.publics, ['P14', 'P15']);
  });

  test('a flat bought by a person living in Algeria: no creation, no social step, no procuration', () => {
    const steps = investPath({ typeProjet: 'immobilier', paysResidence: 'DZ', forme: 'J01' }).etapes.map((s) => s.id);
    assert.ok(!steps.includes('mandataire') && !steps.includes('creation') && !steps.includes('social') && !steps.includes('autorisations'));
  });
});

describe('the screen « Investir en Algérie »', () => {
  test('entries saved, pieces obtained, completeness, checklist built — every change journaled', async () => {
    const { call } = await setUp();
    const empty = (await call('GET', '/investir')).body;
    assert.equal(empty.parcours, null);
    assert.deepEqual(empty.manquants, ['typeProjet', 'statut', 'region', 'apport', 'paysResidence']);
    assert.equal((await call('PUT', '/investir', { typeProjet: 'construction', statut: 'preparation', region: 'Tizi Ouzou', apport: 2_000_000, devise: 'EUR', paysResidence: 'FR', forme: 'J21' })).body.error.details.reason, 'formNotForInvest');
    const saved = (await call('PUT', '/investir', { typeProjet: 'construction', statut: 'preparation', region: 'Tizi Ouzou', apport: 2_000_000, devise: 'EUR', paysResidence: 'FR', forme: 'J01' })).body;
    assert.deepEqual(saved.manquants, []);
    const asked = saved.parcours.pieces.length;
    assert.equal(saved.parcours.completude, 0);
    assert.equal((await call('PUT', '/investir/pieces/statuts', { obtenue: true })).body.error.details.reason, 'pieceNotInPath');
    await call('PUT', '/investir/pieces/passeport', { obtenue: true });
    const two = (await call('PUT', '/investir/pieces/procuration', { obtenue: true })).body;
    assert.equal(two.parcours.obtenues, 2);
    assert.equal(two.parcours.completude, Math.round((2 / asked) * 100) / 100);

    assert.equal(two.checklistConstituee, false);
    const built = (await call('POST', '/investir/checklist', {})).body;
    assert.equal(built.checklistConstituee, true);
    const checklist = (await call('GET', '/checklist')).body;
    assert.ok(checklist.publics.includes('P14'));
    assert.equal(checklist.forme, 'J01');
    const journal = JSON.stringify((await call('GET', '/journal')).body);
    for (const action of ['invest.entries', 'invest.piece', 'invest.checklist']) assert.ok(journal.includes(action), action);
    // The checklists of the référentiel are kept beside the investment path (nothing lost).
    await call('PUT', '/checklist/actions/P14-01', { etat: 'fait' });
    assert.equal((await call('GET', '/investir')).body.parcours.obtenues, 2);
  });

  test('a member who may not change the file reads the path, does not change it', async () => {
    const { call } = await setUp();
    await call('PUT', '/investir', { typeProjet: 'agriculture', statut: 'idee', region: 'Biskra', apport: 0, devise: 'DZD', paysResidence: 'DZ' });
    const stranger = await t.adult();
    assert.equal((await call('GET', '/investir', undefined, stranger)).status, 404);
  });
});

describe('Audit 26/12 — I01 capital national résident et I02 financement extérieur', () => {
  const base = { typeProjet: 'industrie', statut: 'idee', region: 'Oran', apport: 0, devise: 'EUR', paysResidence: 'FR' };

  test('I01 : un secteur restreint demande 51 % de capital national résident, sans autorisation automatique', () => {
    const find = (input) => investControls({ forme: 'J18', ...input }).find((c) => c.ref === 'I01');
    assert.equal(find({ secteurRestreint: true, capitalNationalPct: 51 }).etat, 'ok');
    assert.equal(find({ secteurRestreint: true, capitalNationalPct: 50.9 }).etat, 'avertissement');
    assert.equal(find({ secteurRestreint: true }).etat, 'a_renseigner');
    assert.equal(find({ secteurRestreint: true, capitalNationalPct: 0 }).etat, 'avertissement', '0 % est une valeur saisie, pas une absence');
    assert.equal(find({}).etat, 'libre', 'hors secteur restreint, 100 % étranger est possible');
    assert.equal(find({ secteurRestreint: true, capitalNationalPct: 60 }).seuil, 51);
  });

  test('I01 ne s’affiche pas pour une forme nationale hors secteur restreint', () => {
    assert.deepEqual(investControls({ forme: 'J01' }), []);
    assert.equal(investControls({ forme: 'J01', secteurRestreint: true, capitalNationalPct: 70 })[0].etat, 'ok');
  });

  test('I02 : la garantie de transfert demande 25 % de financement extérieur au moins', () => {
    const find = (input) => investControls({ forme: 'J18', ...input }).find((c) => c.ref === 'I02');
    assert.equal(find({}), undefined, 'garantie non demandée : rien');
    assert.equal(find({ garantieTransfert: true, financementExterieurPct: 25 }).etat, 'ok');
    assert.equal(find({ garantieTransfert: true, financementExterieurPct: 24.99 }).etat, 'avertissement');
    assert.equal(find({ garantieTransfert: true }).etat, 'a_renseigner');
  });

  test('les entrées sont enregistrées et le parcours porte les contrôles', async () => {
    const { call } = await setUp();
    const res = await call('PUT', '/investir', { ...base, forme: 'J18', secteurRestreint: true, capitalNationalPct: 40, garantieTransfert: true, financementExterieurPct: 30 });
    assert.equal(res.status, 200);
    const controls = res.body.parcours.controles;
    assert.deepEqual(controls.map((c) => [c.ref, c.etat]), [['I01', 'avertissement'], ['I02', 'ok']]);
    const bad = await call('PUT', '/investir', { ...base, capitalNationalPct: 120 });
    assert.equal(bad.status, 400, 'une part au-dessus de 100 % est refusée');
  });
});
