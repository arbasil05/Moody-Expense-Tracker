import {
  BIG_SPEND_SHARE, CATEGORY_SHARE, DAY, FRENZY_COUNT, HALF_BALANCE_SHARE,
} from './toastConfig.js';
import { TOAST_COPY } from './toastCopy.js';

const ADD_MOODS = {
  broke: 'addBroke', critical: 'addCritical', panic: 'addPanic', worried: 'addWorried',
  slipping: 'addSlipping',
};
const LOW_MOODS = ['panic', 'critical', 'broke'];
const CATEGORY_KEYS = {
  food: 'analyticsFood', transport: 'analyticsTransport', shopping: 'analyticsShopping',
  bills: 'analyticsBills', other: 'analyticsOther', medical: 'analyticsMedical',
};
const WORSE_MOODS = {
  worried: 'expenseWorried', panic: 'expensePanic', critical: 'expenseCritical', broke: 'expenseBroke',
};
const MOOD_ORDER = ['broke', 'critical', 'panic', 'worried', 'slipping', 'fine', 'smug'];

function line(context, key, group, priority, values = {}, tone = 'wry') {
  if (!key || context.blocked?.has(group)) return null;
  const textOptions = TOAST_COPY[key].map((text) =>
    text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? 0)))
    .filter((text) => text !== context.previousLine);
  if (!textOptions.length) return null;
  return { key, text: textOptions[Math.floor((context.random ?? 0) * textOptions.length)], tone, priority, group };
}

export function pageToast(context) {
  const { page, moodState, todayStats, lastTransactionAt, now, categories = [] } = context;
  if (page === '/add') {
    const moodKey = moodState === 'slipping' && (context.random ?? 0) >= 1 / 3
      ? null : ADD_MOODS[moodState];
    const hour = now.getHours();
    const days = lastTransactionAt ? Math.floor((now - lastTransactionAt) / DAY) : 0;
    return line(context, moodKey, 'addMood', 30) ||
      (hour < 5 && line(context, 'addLate', 'addLate', 20)) ||
      (days >= 2 && line(context, 'addQuiet', 'addQuiet', 10, { d: days })) || null;
  }
  if (page === '/transactions') {
    const { recentExpenses, todaySpend, quipSpend = todaySpend, startOfDayBalance, expenseCount } = todayStats;
    const frenzyKey = recentExpenses >= FRENZY_COUNT ? 'transactionsFrenzyCount'
      : startOfDayBalance > 0 && quipSpend >= startOfDayBalance * BIG_SPEND_SHARE
        ? 'transactionsFrenzySpend' : null;
    return line(context, frenzyKey, 'transactions', 45, { n: recentExpenses }) ||
      (LOW_MOODS.includes(moodState) && line(context, 'transactionsLow', 'transactions', 25)) ||
      (!expenseCount && ['smug', 'fine'].includes(moodState) &&
        line(context, 'transactionsQuiet', 'transactions', 20)) || null;
  }
  if (page === '/analytics') {
    const total = categories.reduce((sum, category) => sum + category.total, 0);
    const top = categories.reduce((largest, category) =>
      !largest || category.total > largest.total ? category : largest, null);
    const share = total > 0 ? top.total / total : 0;
    return (share >= CATEGORY_SHARE && line(context, CATEGORY_KEYS[top.categoryId], 'analytics', 60,
      { pct: Math.round(share * 100) }, top.categoryId === 'medical' ? 'kind' : 'wry')) ||
      (['broke', 'critical'].includes(moodState) && line(context, 'analyticsLow', 'analytics', 25)) ||
      (moodState === 'smug' && line(context, 'analyticsSmug', 'analytics', 20)) || null;
  }
  return page === '/settings' && ['broke', 'critical'].includes(moodState)
    ? line(context, 'settingsLow', 'settings', 20) : null;
}

export function amountToast(context) {
  const { amount, type, editing, categoryId, summary } = context;
  if (type !== 'expense' || editing || categoryId === 'medical' || !(amount > 0) ||
      !Number.isFinite(summary?.inHand)) return null;
  if (amount >= summary.inHand) return line(context, 'amountOver', 'amountOver', 80);
  return amount >= summary.inHand * HALF_BALANCE_SHARE ? line(context, 'amountHalf', 'amountHalf', 70) : null;
}

export function savedToast(context) {
  const { transaction, editing, before, beforeMood, moodState, todayStats } = context;
  if (transaction.categoryId === 'medical' || transaction.isInitial) return null;
  if (editing) return line(context, 'edit', 'edit', 100);
  const rank = MOOD_ORDER.indexOf(moodState);
  const previousRank = MOOD_ORDER.indexOf(beforeMood);
  if (transaction.type === 'income') {
    return (rank > previousRank && previousRank >= 0 && ['smug', 'fine'].includes(moodState) &&
      line(context, 'incomeRecovery', 'income', 110)) ||
      (Number.isFinite(before?.inHand) && transaction.amount >= before.inHand &&
        line(context, 'incomeBig', 'income', 100)) || line(context, 'income', 'income', 95);
  }
  return (rank >= 0 && rank < previousRank && line(context, WORSE_MOODS[moodState], 'expense', 120)) ||
    (todayStats.recentExpenses >= FRENZY_COUNT &&
      line(context, 'expenseFrenzy', 'expense', 110, { n: todayStats.recentExpenses })) ||
    (before?.inHand > 0 && transaction.amount >= before.inHand * BIG_SPEND_SHARE &&
      line(context, 'expenseBig', 'expense', 100)) || null;
}
