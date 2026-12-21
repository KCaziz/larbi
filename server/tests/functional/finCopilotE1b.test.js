import '../helpers/setup-env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectIntent } from '../../src/services/finBusinessTools.service.js';

// test.txt E1 (2026-12-22): the client's keywords of BOT-026 … BOT-042 reach their part of the space.
const CASES = [
  ['Je veux faire un devis', 'goInvoice'],
  ['Où gérer un avoir ?', 'goInvoice'],
  ['Mon crédit professionnel : capacité de remboursement', 'goCredit'],
  ['Leasing ou mourabaha ?', 'goLeasing'],
  ['Entrepôt et rupture de stock', 'goStockPlace'],
  ['Je veux saisir une écriture, plan de compte', 'goAccounting'],
  ['Une absence à poser', 'goLeave'],
  ['Un nouveau texte de loi, quel changement ?', 'goWatch'],
  ['Synchroniser la clôture du mois', 'goClosing'],
];
test('E1: client keywords reach the right part', () => {
  for (const [q, want] of CASES) assert.equal(detectIntent(q), want, q);
});
test('E1: the numeric stock question is not hijacked', () => {
  assert.equal(detectIntent('Quel est mon stock ?'), 'stock');
});
