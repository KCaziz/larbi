import { useLocation, useNavigate } from 'react-router-dom';
import { spaceByKey, spaceOfPath } from '../../config/spaces.js';
import { TAB_SLUGS } from './businessTabs.js';

// test.txt A5 (2026-12-16): the manual's scheme proposed at the operation itself — an invoice, a purchase, a payroll
// run, an import — and not only in Accounting. The operation opens the entry form filled with the scheme's accounts,
// the operation's date, number and amounts; the person checks it and saves it as a draft, then validates it as any
// other entry. Nothing is posted by itself.
//
// Amounts are given per account of the ledger (the manual's 445-D / 445-C become 4456 / 4457, ledgerAccountOf); a line
// of the scheme the operation gives no amount for (no VAT, for instance) is left out of the entry.

// A purchase's family of expense (EXPENSE_CATEGORIES) → the manual's scheme.
const PURCHASE_SCHEME = { marchandises: 'E001', matieres: 'E004', honoraires: 'E043', sous_traitance: 'E010' };

const purchaseSchemeOf = (category) => PURCHASE_SCHEME[category] ?? 'E010';
// A PMI sells what it makes (E029); the others sell goods (E028). The scheme can be changed in the form.
const saleSchemeOf = (publicKey) => (publicKey === 'PUB-07' ? 'E029' : 'E028');
const SALE_ACCOUNT = { E028: '700', E029: '701' };
const PURCHASE_ACCOUNT = { E001: '380', E004: '381', E043: '622', E010: '607' };

const day = (value) => (value ? String(value).slice(0, 10) : null);

/** The entry an issued invoice (sale or purchase) proposes, or null. */
export function proposalOfDocument(doc, publicKey) {
  // 2026-12-20 (the client): no accounting scheme for the auto-entrepreneur — its register of receipts and expenses only.
  if (publicKey === 'PUB-02') return null;
  if (doc.docType !== 'invoice' || doc.state !== 'issued' || !['sale', 'purchase'].includes(doc.kind)) return null;
  const excl = doc.amountExcl ?? 0;
  const tax = doc.taxAmount ?? 0;
  if (doc.kind === 'sale') {
    const schemeId = saleSchemeOf(publicKey);
    return { schemeId, journal: 'VT', date: day(doc.issuedAt), number: doc.number ?? '', label: doc.label ?? '', source: { kind: 'invoice', number: doc.number ?? '' }, amounts: { 411: excl + tax, [SALE_ACCOUNT[schemeId]]: excl, 4457: tax } };
  }
  const schemeId = purchaseSchemeOf(doc.category);
  return { schemeId, journal: 'AC', date: day(doc.issuedAt), number: doc.number ?? '', label: doc.label ?? '', source: { kind: 'purchase', number: doc.number ?? '' }, amounts: { [PURCHASE_ACCOUNT[schemeId]]: excl, 4456: tax, 401: excl + tax } };
}

/**
 * The entry a validated payroll run proposes (E089: gross, employee contributions, IRG, net). The IRG of the
 * irregular bonuses goes to 442 with the rest; the deductions from the net (an advance repaid…) have no line in the
 * scheme and are added on 425, so the entry balances: gross = contributions + IRG + deductions + net.
 */
export function proposalOfPayrollRun(lot) {
  if (!['validated', 'closed'].includes(lot.status) || !lot.totaux) return null;
  const [y, m] = String(lot.period).split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const { gross, employeeContrib, irg, irgIrregular = 0, net, netDeductions = 0 } = lot.totaux;
  return {
    schemeId: 'E089',
    journal: 'PA',
    date: last,
    number: '',
    label: `Paie ${lot.period}`,
    source: { kind: 'payroll', number: lot.period },
    amounts: { 631: gross, 431: employeeContrib, 442: irg + irgIrregular, 421: net },
    extra: netDeductions > 0 ? [{ account: '425', side: 'credit', amount: netDeductions }] : [],
  };
}

/** The entry a cost line of an import proposes: the goods (E153) or the customs duties (E154). */
export function proposalOfImportCost(op, line) {
  if (op.kind === 'export' || line.converted === null || line.converted === undefined) return null;
  const date = day(line.paidAt) ?? new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const label = [op.reference, line.label].filter(Boolean).join(' · ');
  if (line.kind === 'goods') return { schemeId: 'E153', journal: 'AC', date, number: '', label, source: { kind: 'import', number: op.reference }, amounts: { 380: line.converted, 401: line.converted } };
  if (line.kind === 'duties') return { schemeId: 'E154', journal: 'BQ', date, number: '', label, source: { kind: 'import', number: op.reference }, amounts: { 380: line.converted, 512: line.converted } };
  return null;
}

/** Opens the space's accounting with the entry proposed; null where there is no accounting to open. */
export function useOpenEntry() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const space = spaceOfPath(pathname);
  const home = space ? spaceByKey(space)?.home : null;
  if (!home || !['professionnel', 'international'].includes(space)) return null;
  return (proposal) => navigate(`${home}/${TAB_SLUGS.accounting}`, { state: { entryProposal: proposal } });
}
