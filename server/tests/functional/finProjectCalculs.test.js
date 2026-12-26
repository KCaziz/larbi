import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runFormula } from '../../src/services/finFormulas.js';

// test.txt V2-Y (2026-12-23) — the client's sets of the project workbook (sheet « Formules », CAL-002 to CAL-057): each
// formula gives the expected value of its set. A rate is a ratio (0.6 = 60 %), as the client's expected values are.

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

// The number of the recette case (sheet « Recette ») each set answers.
const CASE_NUMBER = {'001': 'TCAL-001', '002': 'TCAL-002', '003': 'TCAL-003', '004': 'TCAL-004', '005': 'TCAL-005', '006': 'TCAL-006', '007': 'TCAL-007', '008': 'TCAL-008', '009': 'TCAL-009', '010': 'TCAL-010', '011': 'TCAL-011', '012': 'TCAL-012', '013': 'TCAL-013', '014': 'TCAL-014', '015': 'TCAL-015', '016': 'TCAL-016', '017': 'TCAL-017', '018': 'TCAL-018', '019': 'TCAL-019', '020': 'TCAL-020', '021': 'TCAL-021', '022': 'TCAL-022', '023': 'TCAL-023', '024': 'TCAL-024', '025': 'TCAL-025', '026': 'TCAL-026', '027': 'TCAL-027', '028': 'TCAL-028', '029': 'TCAL-029', '030': 'TCAL-030', '031': 'TCAL-031', '032': 'TCAL-032', '033': 'TCAL-033', '034': 'TCAL-034', '035': 'TCAL-035', '036': 'TCAL-036', '037': 'TCAL-037', '038': 'TCAL-038', '039': 'TCAL-039', '040': 'TCAL-040', '041': 'TCAL-041', '042': 'TCAL-042', '043': 'TCAL-043', '044': 'TCAL-044', '045': 'TCAL-045', '046': 'TCAL-046', '047': 'TCAL-047', '048': 'TCAL-048', '049': 'TCAL-049', '050': 'TCAL-050', '051': 'TCAL-051', '052': 'TCAL-052', '053': 'TCAL-053', '054': 'TCAL-054', '055': 'TCAL-055', '056': 'TCAL-056', '057': 'TCAL-057'};

// [id, inputs, expected] — straight from the « jeu / attendu » columns.
const SETS = [
  ['002', { probabilite: 3, impact: 5 }, 15],
  ['003', { poidsAcceptes: 60, totalApprouve: 100 }, 0.6],
  ['005', { soldeInitial: 100000, entrees: 40000, sorties: 25000 }, 115000],
  ['006', { coutConstate: 80000, reference: 100000 }, 0.8],
  ['011', { obligationsClosesAvecPreuve: 8, exigibles: 10 }, 0.8],
  ['012', { quantite: 20, prixNet: 5000 }, 100000],
  ['013', { quantite: 20, prix: 5000, coutVariableUnitaire: 1500 }, 70000],
  ['014', { margeVariable: 70000, caPrevu: 100000 }, 0.7],
  ['015', { chargesFixes: 35000, tauxMargeVariable: 0.7 }, 50000],
  ['016', { chargesFixes: 35000, prix: 5000, coutVariableUnitaire: 1500 }, 10],
  ['019', { caEncaisseNet: 92000, depensesReglees: 42000 }, 50000],
  ['020', { margeTresorerie: 50000, caEncaisseNet: 92000 }, 0.5434782608695652],
  ['021', { ht: 50000, tvaNonRecuperable: 9500, paiement: 30000 }, 29500],
  ['022', { achat: 50000, fraisAttribues: 20000, unitesRecues: 100 }, 700],
  ['023', { unitesVendues: 70, unitesRecues: 100 }, 0.7],
  ['024', { unitesVendues: 70, prixNet: 1000, coutUnitaire: 700 }, 21000],
  ['025', { intentionsValides: 3, testeursQualifies: 10 }, 0.3],
  ['026', { budget: 20000, coutsConstates: 12000 }, 8000],
  ['027', { piecesValidees: 9, piecesExigees: 10 }, 0.9],
  ['028', { souscrit: 1000000, libere: 400000 }, 600000],
  ['029', { cashDisponible: 600000, burnMensuel: 100000 }, 6],
  ['030', { mrrInitial: 100000, mrrFinal: 110000 }, 0.1],
  ['031', { clientsPerdus: 5, clientsDebut: 100 }, 0.05],
  ['032', { coutsAcquisition: 50000, nouveauxClients: 10 }, 5000],
  ['033', { base: 20, actuel: 16 }, 0.2],
  ['035', { recu: 80, prevu: 100 }, 0.8],
  ['036', { compte: 34500, ouverture: 10000, recettes: 30000, sorties: 5000 }, -500],
  ['037', { coutVentes: 120000, stockMoyen: 40000 }, 3],
  ['038', { stock: 100000, creances: 80000, dettes: 50000 }, 130000],
  ['039', { heuresFacturables: 30, heuresDisponibles: 40 }, 0.75],
  ['040', { honorairesNets: 60000, heuresMission: 15 }, 4000],
  ['041', { factureNet: 50000, encaisse: 20000 }, 30000],
  ['042', { gainsNets: 1300000, investissement: 1000000 }, 0.3],
  ['043', { commande: 100000, constate: 60000 }, 40000],
  ['044', { source: 100000, cle: 0.6 }, 60000],
  ['045', { disponibilite: 0.9, performance: 0.9, qualite: 0.95 }, 0.7695],
  ['046', { couts: 240000, unites: 1200 }, 200],
  ['047', { unitesRejetees: 20, produites: 1000 }, 0.02],
  ['048', { montantDevise: 10000, taux: 150 }, 1500000],
  ['049', { montantDevise: 10000, tauxReel: 155, tauxReference: 150 }, 50000],
  ['050', { apportsAvecPreuves: 800000, apportsRecus: 1000000 }, 0.8],
  ['051', { prix: 500000, fret: 50000, assurance: 10000, droits: 40000, autres: 0 }, 600000],
  ['052', { coutRendu: 600000, unitesRecues: 100 }, 6000],
  ['054', { factureNette: 10000, recettesRapprochees: 6000 }, 4000],
  ['055', { recettesRapprochees: 6000, exigible: 10000 }, 0.6],
  ['056', { caNetComparable: 1500000, coutsAttribues: 1100000 }, 400000],
  ['057', { marge: 400000, caNet: 1500000 }, 0.26666666666666666],
];

describe('the client’s sets of the project workbook', () => {
  for (const [id, inputs, expected] of SETS) {
    test(`CAL-${id}${CASE_NUMBER[id] ? ` (${CASE_NUMBER[id]})` : ''} gives ${expected}`, () => {
      const r = runFormula(`CAL-${id}`, inputs);
      assert.ok(r, `CAL-${id} is not in the engine`);
      assert.deepEqual(r.manquantes, []);
      near(r.resultat, expected);
    });
  }
});

describe('what cannot be calculated says « non calculé »', () => {
  test('no scope (0 of 0), no burn, a zero base or a flat margin give null, never Infinity', () => {
    assert.equal(runFormula('CAL-004', { poidsAcceptes: 0, totalApprouve: 0 }).resultat, null);
    assert.equal(runFormula('CAL-034', { cashDisponible: 1200000, burnMensuel: 0 }).resultat, null);
    assert.equal(runFormula('CAL-030', { mrrInitial: 0, mrrFinal: 100 }).resultat, null);
    assert.equal(runFormula('CAL-016', { chargesFixes: 100, prix: 1500, coutVariableUnitaire: 1500 }).resultat, null);
    assert.equal(runFormula('CAL-002', { probabilite: 6, impact: 3 }).resultat, null, 'out of the 1 to 5 scale');
  });
  test('a missing input is named, and nothing is guessed', () => {
    const r = runFormula('CAL-005', { soldeInitial: 100000, entrees: 40000 });
    assert.equal(r.resultat, null);
    assert.deepEqual(r.manquantes, ['sorties']);
  });
});
