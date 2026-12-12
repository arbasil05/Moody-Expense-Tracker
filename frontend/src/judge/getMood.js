import {
  CRITICAL_EXIT_DAYS, CRITICAL_RUNWAY_DAYS, HYSTERESIS, MIN_BURN_DAYS, RUNWAY_THRESHOLDS,
} from './moodConfig.js';

export function getMood({ inHand, spentThisMonth, hasTransactions, now }, previousState) {
  if (!Number.isFinite(inHand) || !Number.isFinite(spentThisMonth) || spentThisMonth < 0 ||
      typeof hasTransactions !== 'boolean' || !(now instanceof Date) ||
      !Number.isFinite(now.getTime())) return null;
  if (!hasTransactions || spentThisMonth === 0) return { state: 'untouched' };
  if (inHand <= 0) return { state: 'broke' };

  const daysElapsed = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - daysElapsed + 1;
  const dailyBurn = spentThisMonth / Math.max(daysElapsed, MIN_BURN_DAYS);
  const runwayDays = inHand / dailyBurn;
  const ratio = runwayDays / daysLeft;
  if (!Number.isFinite(ratio)) return null;
  if (runwayDays < CRITICAL_RUNWAY_DAYS ||
      (previousState === 'critical' && runwayDays <= CRITICAL_EXIT_DAYS)) {
    return { state: 'critical' };
  }

  const previous = RUNWAY_THRESHOLDS.findIndex(([state]) => state === previousState);
  let index = previous < 0 ? 0 : previous;
  while (index + 1 < RUNWAY_THRESHOLDS.length) {
    const threshold = RUNWAY_THRESHOLDS[index + 1][1];
    if (ratio < threshold * (previous < 0 ? 1 : 1 + HYSTERESIS)) break;
    index += 1;
  }
  while (index > 0 && ratio >= 0 && ratio < RUNWAY_THRESHOLDS[index][1] * (1 - HYSTERESIS)) {
    index -= 1;
  }
  return { state: RUNWAY_THRESHOLDS[index][0] };
}
