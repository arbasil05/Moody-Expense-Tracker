import { useCallback, useEffect, useState } from 'react';
import { getCategoryBreakdown, getOverview } from '../services/analyticsService.js';

let dashboardCache = null;

function balanceValue(transaction) {
  return transaction.type === 'income' ? transaction.amount : -transaction.amount;
}

function isInMonth(transaction, month, year) {
  const date = new Date(transaction.date);
  return date.getMonth() + 1 === month && date.getFullYear() === year;
}

function isToday(transaction, now) {
  const date = new Date(transaction.date);
  return date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
}

export function applyOptimisticHomeOverviewUpdate(previous, next) {
  if (!dashboardCache) return () => {};
  const originalCache = dashboardCache;
  const { month, year } = originalCache;
  const now = new Date();
  const overview = {
    ...originalCache.overview,
    balance: originalCache.overview.balance + balanceValue(next) - balanceValue(previous),
  };

  if (isInMonth(previous, month, year) && !previous.isInitial) {
    if (previous.type === 'expense') overview.totalExpenses -= previous.amount;
    else {
      overview.totalIncome -= previous.amount;
      overview.incomeThisMonth = Math.max(0, (overview.incomeThisMonth || 0) - previous.amount);
    }
  }
  if (isInMonth(next, month, year) && !next.isInitial) {
    if (next.type === 'expense') overview.totalExpenses += next.amount;
    else {
      overview.totalIncome += next.amount;
      overview.incomeThisMonth = (overview.incomeThisMonth || 0) + next.amount;
    }
  }

  if (isToday(previous, now) && !previous.isInitial && previous.type === 'expense') {
    overview.todaySpent -= previous.amount;
  }
  if (isToday(next, now) && !next.isInitial && next.type === 'expense') {
    overview.todaySpent += next.amount;
  }

  dashboardCache = { ...originalCache, overview };
  const optimisticCache = dashboardCache;
  return () => {
    if (dashboardCache === optimisticCache) dashboardCache = originalCache;
  };
}

export async function refreshHomeOverview() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const overview = await getOverview({ month, year });
  dashboardCache = { month, year, overview, breakdown: dashboardCache?.breakdown || [] };
}

export function formatInrFromPaise(paise) {
  const rupees = Math.round((Number(paise) || 0) / 100);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function useDashboard(initialDate = new Date(), preview = false) {
  const [month, setMonth] = useState(initialDate.getMonth() + 1);
  const [year, setYear] = useState(initialDate.getFullYear());
  const cached = dashboardCache?.month === month && dashboardCache?.year === year
    ? dashboardCache : null;
  const [overview, setOverview] = useState(cached?.overview ?? null);
  const [breakdown, setBreakdown] = useState(cached?.breakdown ?? []);
  const [isLoading, setIsLoading] = useState(!cached);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setIsLoading(!(dashboardCache?.month === month && dashboardCache?.year === year));
    setError('');
    try {
      const [ov, cb] = await Promise.all([
        getOverview({ month, year }),
        getCategoryBreakdown({ month, year, type: 'expense' }),
      ]);
      setOverview(ov);
      setBreakdown(cb?.breakdown || []);
      dashboardCache = { month, year, overview: ov, breakdown: cb?.breakdown || [] };
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    if (preview) return;
    loadDashboard();
  }, [loadDashboard, preview]);

  useEffect(() => {
    if (preview) return undefined;

    const refreshForCurrentMonth = () => {
      if (document.visibilityState !== 'visible') return;
      const now = new Date();
      const currentMonth = now.getMonth() + 1;
      const currentYear = now.getFullYear();
      if (currentMonth !== month || currentYear !== year) {
        setOverview((current) => current
          ? { ...current, incomeThisMonth: 0 }
          : current);
        setMonth(currentMonth);
        setYear(currentYear);
      } else {
        loadDashboard();
      }
    };

    let timer;
    const scheduleMonthRefresh = () => {
      const now = new Date();
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      timer = setTimeout(() => {
        refreshForCurrentMonth();
        scheduleMonthRefresh();
      }, Math.max(0, nextMonth.getTime() - now.getTime() + 25));
    };

    scheduleMonthRefresh();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshForCurrentMonth();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadDashboard, month, preview, year]);

  const totalSpent = overview?.totalExpenses ?? 0;
  const todaySpent = overview?.todaySpent ?? 0;
  const balance = overview?.balance ?? 0;
  const incomeThisMonth = overview?.incomeThisMonth ?? 0;
  return {
    month,
    year,
    currentDay: initialDate.getDate(),
    setMonth,
    setYear,
    totalSpent,
    todaySpent,
    balance,
    incomeThisMonth,
    breakdown,
    isLoading,
    error,
    refresh: loadDashboard,
  };
}
