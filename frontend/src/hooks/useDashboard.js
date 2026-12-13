import { useSyncExternalStore } from 'react';
import { getOverview } from '../services/analyticsService.js';
import { invalidateTransactions, prefetchTransactions } from '../pages/Transactions/Transactions.jsx';

import {
  getSnapshotUserId, onSnapshotUserChange, readHomeSnapshot, writeHomeSnapshot,
} from '../core/snapshot.js';

import { applyChange, transactionReadRevision } from '../core/transactionWrites.js';
import { homePeriods } from '../core/homePeriods.js';

let dashboardCache = readHomeSnapshot();
let confirmedTransactions = dashboardCache?.hasTransactions;
let loading = !dashboardCache;
let pending = null;
let pendingPeriods;
let scope = 0;
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((listener) => listener());
}

onSnapshotUserChange(() => {
  scope += 1;
  pending = null;
  dashboardCache = readHomeSnapshot();
  loading = !dashboardCache;
  confirmedTransactions = dashboardCache?.hasTransactions;
  notify();
});

const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

export function updateHomeForTransaction(change, { remainingRows, confirmed, now = new Date() } = {}) {
  if (confirmed) confirmedTransactions = true;
  if (!dashboardCache) return;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const today = dayFormatter.format(now);
  const todayAmount = (row) => row && !row.isInitial && row.type === 'expense' &&
    dayFormatter.format(new Date(row.date)) === today ? row.amount : 0;
  const summary = applyChange(dashboardCache, change, monthStart, now);
  summary.todaySpent += todayAmount(change.next) - todayAmount(change.previous);
  if (remainingRows !== undefined) {
    summary.hasTransactions = Boolean(confirmedTransactions || remainingRows);
  }
  dashboardCache = summary;
  writeHomeSnapshot(summary);
  notify();
}

export async function refreshHomeOverview({ force = false, boundariesOnly = false } = {}) {
  const userId = getSnapshotUserId();
  const revision = transactionReadRevision();
  if (!userId || revision === null) return;
  const now = new Date();
  const periods = homePeriods(now);
  const signature = JSON.stringify(periods);
  if (pending && !force && pendingPeriods === signature) return pending;
  if (boundariesOnly && signature === JSON.stringify(dashboardCache?.periods)) return;
  const requestScope = ++scope;
  pendingPeriods = signature;
  pending = getOverview(now, periods).then((overview) => {
    if (scope !== requestScope || transactionReadRevision() !== revision) return;
    dashboardCache = {
      inHand: overview.inHand ?? overview.balance,
      spentThisMonth: overview.spentThisMonth ?? overview.totalExpenses,
      spentByPeriod: overview.spentByPeriod,
      periods,
      incomeThisMonth: overview.incomeThisMonth,
      hasTransactions: overview.hasTransactions,
      todaySpent: overview.todaySpent,
    };
    confirmedTransactions = dashboardCache.hasTransactions;
    writeHomeSnapshot(dashboardCache);
    if (overview.recurringCreated > 0) {
      invalidateTransactions();
      prefetchTransactions({ force: true }).catch(() => {});
    }
  }).finally(() => {
    if (scope !== requestScope) return;
    pending = null;
    loading = false;
    notify();
  });
  return pending;
}

export function formatInrFromPaise(paise) {
  const rupees = Math.round((Number(paise) || 0) / 100);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function useDashboard(period, now) {
  const overview = useSyncExternalStore(subscribe, () => dashboardCache);
  const isLoading = useSyncExternalStore(subscribe, () => loading);
  const current = homePeriods(now).find(item => item.key === period);
  const cached = overview?.periods?.find(item => item.key === period);
  return {
    periodSpent: !overview?.periods || (cached && cached.from === current.from && cached.to === current.to)
      ? overview?.spentByPeriod?.[period] : undefined,
    totalSpent: overview?.spentThisMonth ?? 0,
    todaySpent: overview?.todaySpent ?? 0,
    balance: overview?.inHand ?? 0,
    hasTransactions: overview?.hasTransactions,
    isLoading,
  };
}

export function getDashboardSummary() {
  return dashboardCache;
}
