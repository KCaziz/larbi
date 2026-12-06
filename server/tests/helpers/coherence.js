import assert from 'node:assert/strict';

// Audit de cohérence entre écrans (2026-12-03) — partagé par finCoherence et
// finCoherenceWorkflows. `ctx.t` est le serveur de test, `ctx.user` la personne
// dont on lit les écrans ; les tests les renseignent avant chaque profil.
export const ctx = { t: null, user: null };

export const now = new Date();
export const monthStart = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
export const monthEnd = (offset) => new Date(monthStart(offset + 1).getTime() - 1);
export const ym = (offset) => monthStart(offset).toISOString().slice(0, 7);
// A day of a month, never after now (a movement of the future is not real yet).
export const day = (offset, date) => {
  const at = new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), date, 10));
  return (at > now ? new Date(Math.max(monthStart(offset).getTime() + 3_600_000, now.getTime() - 3_600_000)) : at).toISOString();
};



export const req = async (method, path, json) => {
  const res = await ctx.t.request(method, `/fin${path}`, { user: ctx.user, json });
  assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
};
export const cat = async (key) => (await ctx.t.prisma.finCategory.findFirst({ where: { key, userId: null }, select: { id: true } })).id;
export const account = async (label, type, openingBalance, openingDate, extra = {}) => (await req('POST', '/comptes', { label, type, currency: 'DZD', openingBalance, openingDate, ...extra })).account;
export const expense = async (accountId, value, at, key = 'variable.alimentation_boissons') => req('POST', '/transactions', { kind: 'expense', value, currency: 'DZD', occurredAt: at, accountId, categoryId: await cat(key) });
export const income = async (accountId, value, at, key = 'income.salaire_net') => req('POST', '/transactions', { kind: 'income', value, currency: 'DZD', occurredAt: at, accountId, categoryId: await cat(key) });
export const transfer = (fromAccountId, toAccountId, value, at) => req('POST', '/transferts', { fromAccountId, toAccountId, value, occurredAt: at });
export async function salary(accountId, value, dueDay, monthsBack, extra = {}) {
  const recurrence = (await req('POST', '/recurrences', { label: 'Salaire', kind: 'income', value, currency: 'DZD', frequency: 'mensuel', nextDate: day(-monthsBack, dueDay), accountId, categoryId: await cat('income.salaire_net'), weekendRule: 'none', ...extra })).recurrence;
  for (let back = monthsBack; back >= 1; back -= 1) {
    await req('POST', '/calendrier/occurrences', { recurrenceId: recurrence.id, dueDate: day(-back, dueDay), action: 'confirm' });
  }
  return recurrence;
}

// ---- the audit ---------------------------------------------------------------

export const value = (answer) => (answer && typeof answer === 'object' && 'resultat' in answer ? answer.resultat : answer ?? null);
export const same = (a, b) => (a ?? 0) === (b ?? 0) && (a === null) === (b === null);

export async function audit({ months = [-2, -1, 0], budgets = [] } = {}) {
  const problems = [];
  const check = (ok, message) => {
    if (!ok) problems.push(message);
  };
  const accounts = (await req('GET', '/comptes')).accounts ?? (await req('GET', '/comptes')).comptes;
  const history = (await req('GET', '/argent/synthese/historique?months=6')).points;

  for (const offset of months) {
    const month = ym(offset);
    const range = `from=${monthStart(offset).toISOString()}&to=${monthEnd(offset).toISOString()}`;
    const home = offset === 0 ? (await req('GET', '/accueil')).synthese : (await req('GET', `/accueil?${range}`)).synthese;
    const money = (await req('GET', `/argent/synthese?${range}`)).synthese ?? (await req('GET', `/argent/synthese?${range}`));
    const report = (await req('GET', `/rapport?mois=${month}`)).rapport.sections;
    const point = history.find((row) => row.month === month);
    const views = {
      accueil: [value(home.revenus), value(home.depenses), value(home.fluxNet)],
      monArgent: [value(money.revenus), value(money.depenses), value(money.fluxNet)],
      rapport: [value(report.R01.revenus), value(report.R01.depenses), value(report.R01.fluxNet)],
      courbe: point ? [point.revenus, point.depenses, point.fluxNet] : null,
    };
    // I1 / I7 — the curve shows 0 for a month with nothing once the history began; the others say « non calculé ».
    for (const [name, figures] of Object.entries(views)) {
      if (!figures) continue;
      ['revenus', 'dépenses', 'flux'].forEach((label, index) => {
        const reference = views.accueil[index];
        const lenient = name === 'courbe' ? (figures[index] ?? 0) === (reference ?? 0) : same(figures[index], reference);
        check(lenient, `I1 ${month} ${label} : Accueil ${reference} ≠ ${name} ${figures[index]}`);
      });
    }

    // I1 — the calendar's real income and spending of the month = the Accueil's.
    if (offset === 0) {
      const calendar = (await req('GET', '/calendrier')).calendrier ?? (await req('GET', '/calendrier'));
      check(same(value(calendar.totalReelEntrees), views.accueil[0]), `I1 ${month} revenus : Accueil ${views.accueil[0]} ≠ calendrier ${value(calendar.totalReelEntrees)}`);
      check(same(value(calendar.totalReelSorties ?? calendar.totalReel), views.accueil[1]), `I1 ${month} dépenses : Accueil ${views.accueil[1]} ≠ calendrier ${value(calendar.totalReelSorties ?? calendar.totalReel)}`);
    }

    // I3 — the report adds up, every line explained.
    const r01 = report.R01;
    if (value(r01.soldeDebut) !== null && value(r01.soldeFin) !== null) {
      const explained = value(r01.soldeDebut) + (value(r01.fluxNet) ?? 0) + (r01.recuPourMoisSuivant ?? 0) + (r01.ecartExplique?.total ?? 0);
      check(explained === value(r01.soldeFin), `I3 ${month} : début ${value(r01.soldeDebut)} + flux ${value(r01.fluxNet)} + reçu pour le mois suivant ${r01.recuPourMoisSuivant ?? 0} + expliqué ${r01.ecartExplique?.total ?? 0} = ${explained} ≠ fin ${value(r01.soldeFin)}`);
    }

    // I2 — one account chosen: Accueil = rapport = page du compte.
    for (const row of accounts.filter((a) => !a.archivedAt && !a.liability)) {
      const scoped = offset === 0 ? (await req('GET', `/accueil?accountId=${row.id}`)).synthese : (await req('GET', `/accueil?${range}&accountId=${row.id}`)).synthese;
      const scopedReport = (await req('GET', `/rapport?mois=${month}&accountId=${row.id}`)).rapport.sections.R01;
      const flow = await req('GET', `/comptes/${row.id}/flux?from=${monthStart(offset).toISOString()}&to=${monthEnd(offset).toISOString()}`);
      check(same(value(scoped.revenus), value(scopedReport.revenus)), `I2 ${month} « ${row.label} » revenus : Accueil ${value(scoped.revenus)} ≠ rapport ${value(scopedReport.revenus)}`);
      check(same(value(scoped.depenses), value(scopedReport.depenses)), `I2 ${month} « ${row.label} » dépenses : Accueil ${value(scoped.depenses)} ≠ rapport ${value(scopedReport.depenses)}`);
      // R33: on one account, a transfer is an income or a spending « Transfert » (its own line on the page).
      const pageIncome = flow.entrees.revenus + flow.entrees.soldeInitial + flow.entrees.virementsRecus;
      const pageSpent = flow.sorties.depenses + flow.sorties.virementsEnvoyes;
      check((value(scoped.revenus) ?? 0) === pageIncome, `I2 ${month} « ${row.label} » revenus : Accueil ${value(scoped.revenus)} ≠ page du compte ${pageIncome} (revenus ${flow.entrees.revenus} + revenu initial ${flow.entrees.soldeInitial})`);
      check((value(scoped.depenses) ?? 0) === pageSpent, `I2 ${month} « ${row.label} » dépenses : Accueil ${value(scoped.depenses)} ≠ page du compte ${pageSpent}`);
      const scopedPoint = (await req('GET', `/argent/synthese/historique?months=6&accountId=${row.id}`)).points.find((p) => p.month === month);
      check(!scopedPoint || (scopedPoint.fluxNet ?? 0) === (value(scoped.fluxNet) ?? 0), `I2 ${month} « ${row.label} » flux : Accueil ${value(scoped.fluxNet)} ≠ courbe du compte ${scopedPoint?.fluxNet}`);
    }

    // I4 — the report's accounts at the end of the current month = « Mes comptes ».
    if (offset === 0) {
      for (const row of report.R02 ?? []) {
        const live = accounts.find((a) => a.id === row.id);
        check(live && row.fin === value(live.solde), `I4 « ${row.label} » : rapport fin ${row.fin} ≠ Mes comptes ${value(live?.solde)}`);
      }
    }
  }

  // I1b — the other periods of the Accueil (Semaine, 90 jours, Année): Accueil =
  // « Mon argent » = page of each account over the same range.
  const dayStart = (back) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back));
  const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - 1);
  for (const [label, from] of [['semaine', dayStart(6)], ['90 jours', dayStart(89)], ['année', new Date(Date.UTC(now.getUTCFullYear(), 0, 1))]]) {
    const range = `from=${from.toISOString()}&to=${endOfToday.toISOString()}`;
    const home = (await req('GET', `/accueil?${range}`)).synthese;
    const money = (await req('GET', `/argent/synthese?${range}`)).synthese;
    for (const key of ['revenus', 'depenses', 'fluxNet']) {
      check(same(value(home[key]), value(money[key])), `I1b ${label} ${key} : Accueil ${value(home[key])} ≠ Mon argent ${value(money[key])}`);
    }
    for (const row of accounts.filter((a) => !a.archivedAt && !a.liability)) {
      const scoped = (await req('GET', `/accueil?${range}&accountId=${row.id}`)).synthese;
      const flow = await req('GET', `/comptes/${row.id}/flux?${range}`);
      // R33: on one account, a transfer is an income or a spending « Transfert » (its own line on the page).
      const pageIncome = flow.entrees.revenus + flow.entrees.soldeInitial + flow.entrees.virementsRecus;
      const pageSpent = flow.sorties.depenses + flow.sorties.virementsEnvoyes;
      check((value(scoped.revenus) ?? 0) === pageIncome, `I1b ${label} « ${row.label} » revenus : Accueil ${value(scoped.revenus)} ≠ page du compte ${pageIncome}`);
      check((value(scoped.depenses) ?? 0) === pageSpent, `I1b ${label} « ${row.label} » dépenses : Accueil ${value(scoped.depenses)} ≠ page du compte ${pageSpent}`);
    }
  }

  // I4 — the total balance.
  // One total per currency: never an addition of dinars and euros.
  const totals = (await req('GET', '/comptes')).totals;
  for (const total of totals) {
    const counted = accounts.filter((a) => !a.archivedAt && a.includeInTotal && !a.liability && a.currency === total.currency).reduce((sum, a) => sum + value(a.solde), 0);
    check(value(total.soldeTotal) === counted, `I4 solde total ${total.currency} ${value(total.soldeTotal)} ≠ somme des comptes du total ${counted}`);
  }

  // I5 — the health index reads the Accueil's and the reserve's figures.
  const today = await req('GET', '/aujourdhui');
  const health = today.aujourdhui.santeFinanciere;
  const home = (await req('GET', '/accueil')).synthese;
  const by = Object.fromEntries((health?.dimensions ?? []).map((row) => [row.key, row]));
  // R32 (validated by the client): the health index reads the activity — (revenus − dépenses) ÷ revenus,
  // without transfers nor savings.
  const activityIncome = value(home.revenusActivite ?? home.revenus);
  if (activityIncome) {
    const ratio = value(home.fluxActivite ?? home.fluxNet) / activityIncome;
    check(by.balance && Math.abs(by.balance.mesure - ratio) < 1e-9, `I5 équilibre : santé ${by.balance?.mesure} ≠ (revenus − dépenses)/revenus de l'Accueil ${ratio}`);
  } else {
    check(by.balance?.score === null, `I5 équilibre noté ${by.balance?.score} sans revenus à l'Accueil`);
  }
  // I1 — « Aujourd'hui » shows the same flux as the Accueil.
  const kpi = (today.aujourdhui.kpis ?? []).find((row) => row.key === 'netFlow');
  check(!kpi || same(value(kpi.answer), value(home.fluxNet)), `I1 Aujourd'hui flux ${value(kpi?.answer)} ≠ Accueil ${value(home.fluxNet)}`);
  // The health index's reserve is the emergency fund (months of essential spending, R32);
  // the Accueil's card is the safety reserve (months of salary).
  const fund = await req('GET', '/reserve');
  check(same(by.reserve?.mesure ?? null, value(fund.moisReserve)), `I5 réserve : santé ${by.reserve?.mesure} ≠ fonds d'urgence ${value(fund.moisReserve)}`);
  const reserve = await req('GET', '/reserve/securite');
  const homeFull = await req('GET', '/accueil');
  check(same(value(homeFull.reserve.moisReserve), value(reserve.moisReserve)), `I5 réserve : carte de l'Accueil ${value(homeFull.reserve.moisReserve)} ≠ page Réserve ${value(reserve.moisReserve)}`);

  // I8 — a goal shows the same progress on the Accueil as on the goals page.
  const goalsPage = await req('GET', '/goals');
  const pageGoals = new Map((goalsPage.goals ?? goalsPage).map((goal) => [goal.id, value(goal.vue?.progres)]));
  for (const goal of homeFull.objectifs ?? []) {
    check(same(value(goal.view?.progres), pageGoals.get(goal.id) ?? null), `I8 objectif « ${goal.label} » : Accueil ${value(goal.view?.progres)} ≠ page Objectifs ${pageGoals.get(goal.id)}`);
  }

  // I9 (R34, 2026-12-06) — the patrimony is the accounts' balances, one line each (never one « type »):
  // every open account counted in the net worth with a positive balance is an asset line at « Mes comptes »'
  // balance; the shares add up to 100 %; the biggest share is the biggest LINE, the one named.
  // A person whose age is not known has no patrimony page (adults only, 403 « ageUnknown »): nothing to compare.
  const wealthRes = await ctx.t.request('GET', '/fin/patrimoine', { user: ctx.user });
  const wealth = wealthRes.status === 403 ? { actifs: [] } : wealthRes.body.patrimoine;
  check(wealthRes.status === 403 || wealthRes.status < 400, `I9 GET /patrimoine → ${wealthRes.status}`);
  const lines = new Map((wealth.actifs ?? []).map((row) => [row.id, row]));
  for (const row of (wealthRes.status === 403 ? [] : accounts).filter((a) => !a.archivedAt && a.includeInNetWorth !== false && !a.liability && a.currency === wealth.currency && (value(a.solde) ?? 0) > 0)) {
    const line = lines.get(`account:${row.id}`);
    check(line && line.value === value(row.solde), `I9 « ${row.label} » : Mes comptes ${value(row.solde)} ≠ patrimoine ${line?.value ?? 'absent'}`);
  }
  if (wealth.actifs?.length) {
    const sum = wealth.actifs.reduce((total, row) => total + row.value, 0);
    check(sum === wealth.totalActifs, `I9 total des actifs ${wealth.totalActifs} ≠ somme des lignes ${sum}`);
    const shares = wealth.actifs.map((row) => value(row.allocation)).filter((share) => share !== null);
    check(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-9, `I9 parts des actifs : total ${shares.reduce((a, b) => a + b, 0)} ≠ 100 %`);
    check(same(value(wealth.concentrationMax), Math.max(...shares)) && wealth.concentrationActif?.id === wealth.actifs.find((row) => value(row.allocation) === Math.max(...shares))?.id, `I9 concentration ${value(wealth.concentrationMax)} (« ${wealth.concentrationActif?.label} ») ≠ plus grande ligne ${Math.max(...shares)}`);
  }

  // I6 — budgets of one account over one period.
  const bodies = await Promise.all(budgets.map((id) => req('GET', `/budgets/${id}`)));
  const views = bodies.map((body) => body.vue);
  for (const [index, view] of views.entries()) {
    // A budget that does not count the starting balance shows none (countBalance false).
    const counted = bodies[index].budget?.countBalance !== false;
    const resources = (value(view.ressources) ?? 0) + (counted ? value(view.soldeDebut) ?? 0 : 0);
    check(value(view.ressourcesTotales) === resources, `I6 ressources ${value(view.ressourcesTotales)} ≠ revenus ${value(view.ressources)} + solde de début ${value(view.soldeDebut)}`);
  }
  if (views.length > 1) {
    check(new Set(views.map((view) => value(view.resteAAffecter))).size === 1, `I6 reste à affecter différent entre budgets du même compte : ${views.map((view) => value(view.resteAAffecter)).join(' / ')}`);
  }
  return problems;
}

export const report = (problems) => assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
export const budget = async (accountId, label, value, extra = {}) => {
  const row = (await req('POST', '/budgets', { label, periodStart: monthStart(0).toISOString(), periodEnd: new Date(monthStart(1).getTime() - 86_400_000).toISOString(), currency: 'DZD', countBalance: true, accountId, ...extra })).budget;
  await req('POST', `/budgets/${row.id}/enveloppes`, { categoryId: await cat('variable.alimentation_boissons'), kind: 'variable', value });
  return row.id;
};

