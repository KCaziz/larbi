import { formatAmount } from './format.js';

// 2026-12-20 (the client: « la marge activée ne marche pas en cliquant sur elle »): what the margin card shows when it is
// opened — the sales and the costs it was computed from, and the invoices left out because their cost is unknown.
export function marginDetail(answer, t, language) {
  const e = answer?.entrees_snapshot;
  if (!answer || !e) return null;
  const money = (v) => formatAmount(language, v ?? 0, answer.unite ?? e.devise);
  if (answer.resultat === null || answer.resultat === undefined) return t('business.inv.marginNoCost', { count: e.factures_sans_cout ?? 0 });
  return t('business.inv.marginDetail', { sales: money(e.ventes_ht), costs: money(e.couts), margin: money(answer.resultat), withCost: e.factures_avec_cout ?? 0, withoutCost: e.factures_sans_cout ?? 0 });
}
