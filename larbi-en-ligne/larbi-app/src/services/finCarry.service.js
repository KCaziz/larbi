import { accountsWithBalances } from './finAccount.service.js';
import { HttpError } from '../utils/httpError.js';

/**
 * R33 (client, 2026-12-05): « le mois d'après, si le solde est encore créditeur, il doit figurer dans le
 * revenu, mais comme solde restant » — shown APART from the income of the period (the person chose: « il
 * est distinct du revenu du mois, c'est un autre revenu »), in another colour. Negative, « la proportion
 * doit être signalée et visible sur le camembert », and the person says what to do with it: settle it with
 * the income of the period, leave it visible, or hide it.
 *
 * ONE computation for every screen (« il faut une synchronisation »): the balance of the scope just before
 * the period starts, without what is already counted IN the period — the opening balance of an account
 * opened in it (« revenu initial ») and an income received before it for it (a salary of the 27th, R31).
 * The monthly report's « solde de début » is the same number.
 */
export const CARRY_CHOICES = ['settle', 'visible', 'hide'];
// No answer yet: a negative balance is shown and deducted (settled) — the money is really missing. A
// default, modifiable by the person on the screen.
export const DEFAULT_CARRY_CHOICE = 'settle';

export const carryKey = (periodStart, accountId = null) => `${new Date(periodStart).toISOString().slice(0, 7)}|${accountId ?? 'total'}`;

export async function carryOver(prisma, user, { period, accountId = null, currency, openings = [], advances = null, startAccounts = null }) {
  const balances = startAccounts ?? (await accountsWithBalances(prisma, user.id, { now: new Date(new Date(period.start).getTime() - 1) }));
  const one = accountId ? balances.accounts.find((account) => account.id === accountId) : null;
  const start = accountId ? (one?.solde?.resultat ?? null) : (balances.totals.find((total) => total.currency === currency)?.soldeTotal?.resultat ?? null);
  if (start === null) return null;
  const opened = openings.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.value, 0);
  const advanced = (advances?.into ?? []).filter((row) => row.currency === currency).reduce((sum, row) => sum + row.montant, 0);
  const amount = start - opened - advanced;
  const key = carryKey(period.start, accountId);
  const stored = (user.finCarryChoices ?? {})[key];
  const choice = amount < 0 ? (CARRY_CHOICES.includes(stored) ? stored : DEFAULT_CARRY_CHOICE) : null;
  return {
    montant: amount,
    currency,
    cle: key,
    // Negative: what the person chose, and whether they chose it (null = not asked yet, the default applies).
    choix: choice,
    choixFait: amount < 0 && CARRY_CHOICES.includes(stored),
    // What is deducted from the income of the period (settled), or nothing.
    deduit: amount < 0 && choice === 'settle' ? -amount : 0,
    affiche: amount !== 0 && choice !== 'hide',
  };
}

export async function saveCarryChoice(prisma, userId, { key, choice }) {
  if (!CARRY_CHOICES.includes(choice)) throw new HttpError(422, 'Unknown choice', { reason: 'choice' });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { finCarryChoices: true } });
  await prisma.user.update({ where: { id: userId }, data: { finCarryChoices: { ...(user?.finCarryChoices ?? {}), [key]: choice } } });
}
