import { authFetch } from './authService.js';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

async function fetchJson(path) {
  let response;
  try {
    response = await authFetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new Error('Unable to reach the server. Please check your connection.');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    throw new Error(data?.message || 'Failed to load analytics data');
  }

  return data?.data || null;
}

export async function getOverview(now, periods) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
  const params = new URLSearchParams({
    month: String(month),
    year: String(year),
    timeZone,
    monthStart: new Date(year, month - 1, 1).toISOString(),
    today,
    periods: JSON.stringify(periods),
  });
  return fetchJson(`/analytics/overview?${params.toString()}`);
}

export async function getCategoryBreakdown({ month, year, type = 'expense' }) {
  const params = new URLSearchParams({
    month: String(month),
    year: String(year),
    type,
  });
  return fetchJson(`/analytics/category-breakdown?${params.toString()}`);
}

export async function getRangeAnalytics({ from, to, tzOffset }) {
  const params = new URLSearchParams({ from, to, tzOffset: String(tzOffset) });
  return fetchJson(`/analytics/range?${params.toString()}`);
}
