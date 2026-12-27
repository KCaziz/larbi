import { hasAccessLevel } from '../constants/roles.js';

/**
 * 27/12 (the user: « ajoute une période d'essai gratuite à la création de compte, modifiable dans la partie paiement
 * de l'admin »). The administrator sets a number of days (platform setting `premiumTrialDays`, 0 = no trial); a new
 * account receives that many days of premium. During the trial the account is premium everywhere the server
 * checks it; afterwards it is back to the level it paid for. Spaces opened during the trial are remembered as
 * granted (userSpaces.service.js), so a trial that ended never leaves a paid space open.
 */
export const TRIAL_SETTING = 'premiumTrialDays';
export const TRIAL_MAX_DAYS = 365;
const DAY = 24 * 60 * 60 * 1000;

export async function trialDays(prisma) {
  const row = await prisma.platformSetting.findUnique({ where: { key: TRIAL_SETTING } });
  const days = Number.parseInt(row?.value ?? '0', 10);
  return Number.isInteger(days) && days > 0 ? Math.min(days, TRIAL_MAX_DAYS) : 0;
}

export async function setTrialDays(prisma, days) {
  const value = String(Math.max(0, Math.min(TRIAL_MAX_DAYS, Math.trunc(days))));
  await prisma.platformSetting.upsert({ where: { key: TRIAL_SETTING }, create: { key: TRIAL_SETTING, value }, update: { value } });
  return Number(value);
}

/** The end of the trial of an account created now, or null without trial. */
export async function trialEndForNewAccount(prisma, now = new Date()) {
  const days = await trialDays(prisma);
  return days > 0 ? new Date(now.getTime() + days * DAY) : null;
}

export const trialActive = (user, now = new Date()) => Boolean(user?.trialEndsAt) && new Date(user.trialEndsAt) > now;

/**
 * Gives the loaded account its effective level, in memory only: premium while its trial runs. The stored level is
 * kept apart (`paidAccessLevel`), and `premiumSource` says why the account is premium: 'paid', 'trial' or null.
 */
export function applyTrial(user, now = new Date()) {
  if (!user) return user;
  const paid = user.paidAccessLevel ?? user.accessLevel;
  user.paidAccessLevel = paid;
  const onTrial = !hasAccessLevel(paid, 'premium') && trialActive(user, now);
  user.accessLevel = onTrial ? 'premium' : paid;
  user.premiumSource = hasAccessLevel(paid, 'premium') ? 'paid' : onTrial ? 'trial' : null;
  return user;
}
