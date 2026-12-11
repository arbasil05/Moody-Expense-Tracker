import { useCallback, useEffect, useState } from 'react';
import { getCategoryBreakdown, getOverview } from '../services/analyticsService.js';

const DEFAULT_MONTHLY_LIMIT_PAISE = 2500000; // ₹25,000
let dashboardCache = null;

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

  const totalSpent = overview?.totalExpenses ?? 0;
  const todaySpent = overview?.todaySpent ?? 0;
  const balance = overview?.balance ?? 0;
  const monthlyLimit = DEFAULT_MONTHLY_LIMIT_PAISE;
  const spentPercentage =
    monthlyLimit > 0 ? Math.min(100, Math.round((totalSpent / monthlyLimit) * 100)) : 0;

  return {
    month,
    year,
    currentDay: initialDate.getDate(),
    setMonth,
    setYear,
    totalSpent,
    todaySpent,
    balance,
    monthlyLimit,
    spentPercentage,
    breakdown,
    isLoading,
    error,
    refresh: loadDashboard,
  };
}
