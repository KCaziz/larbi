import { HttpError } from '../utils/httpError.js';
import { firmMember, mandateFor } from './finAccountingFirm.service.js';
import { entryTotals, isValidAccount } from './finLedgerView.js';
import { regimeOf } from './finTax.service.js';

// C9 (2026-12-21) — the diagnostic at the entry of a client (doc 02 §02 « Diagnostic et reprise »). Read-only, from what
// the organisation already holds: the regime it declared against the one the firm confirmed, the opening balance, the
// journals in use, the fixed assets, the third parties, the earlier returns, the balance of the entries and the doubles.
// Each line says « ok », « a_verifier » or « manquant »; nothing is decided for the firm.

const line = (key, status, detail = {}) => ({ key, statut: status, ...detail });

export async function entryDiagnostic(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  const mandate = await mandateFor(prisma, member, mandateId, 'finance');
  const businessId = mandate.businessId;
  const [entries, contacts, filings] = await Promise.all([
    prisma.finLedgerEntry.findMany({ where: { businessId }, include: { lines: true }, orderBy: { date: 'asc' }, take: 5000 }),
    prisma.finBusinessContact.count({ where: { businessId, archivedAt: null } }),
    prisma.finTaxFiling.findMany({ where: { businessId }, orderBy: { filedAt: 'desc' }, take: 50, select: { obligation: true, period: true, filedAt: true } }),
  ]);
  // The company's fixed assets live in the ledger (class 2, amortisation 28 aside): the accounts carrying a movement.
  const assets = new Set(entries.flatMap((e) => e.lines.map((l) => l.account)).filter((a) => /^2[0-7]/.test(a))).size;
  const declared = regimeOf(mandate.business);
  const confirmed = mandate.confirmedRegime ?? null;
  const opening = entries.filter((e) => e.journal === 'AN');
  const journals = [...new Set(entries.map((e) => e.journal))].sort();
  const unbalanced = entries.filter((e) => !entryTotals(e.lines).balanced);
  const unknown = entries.filter((e) => e.lines.some((l) => !isValidAccount(l.account)));
  const seen = new Map();
  for (const e of entries) {
    const total = Math.round(entryTotals(e.lines).debit);
    const key = `${e.journal}|${new Date(e.date).toISOString().slice(0, 10)}|${total}|${e.label.trim().toLowerCase()}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const doubles = [...seen.values()].filter((n) => n > 1).length;
  return {
    mandateId,
    regime: { declare: declared, confirme: confirmed },
    controles: [
      line('regime', !confirmed ? 'manquant' : confirmed === declared ? 'ok' : 'a_verifier', { declare: declared, confirme: confirmed }),
      line('balanceOuverture', opening.length ? 'ok' : 'manquant', { ecritures: opening.length }),
      line('journaux', journals.length ? 'ok' : 'manquant', { liste: journals }),
      line('immobilisations', assets ? 'ok' : 'a_verifier', { nombre: assets }),
      line('tiers', contacts ? 'ok' : 'a_verifier', { nombre: contacts }),
      line('declarationsAnterieures', filings.length ? 'ok' : 'a_verifier', { nombre: filings.length, derniere: filings[0] ? { obligation: filings[0].obligation, periode: filings[0].period } : null }),
      line('equilibre', unbalanced.length ? 'a_verifier' : 'ok', { ecritures: unbalanced.length }),
      line('comptesInconnus', unknown.length ? 'a_verifier' : 'ok', { ecritures: unknown.length }),
      line('doublons', doubles ? 'a_verifier' : 'ok', { groupes: doubles }),
    ],
  };
}
