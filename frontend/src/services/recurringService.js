import { authFetch } from './authService.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

async function request(path, options) {
  const response = await authFetch(`${API_BASE_URL}/recurring${path}`, options);
  if (!response.ok) throw new Error("Couldn't save. Try again.");
  return (await response.json()).data;
}

export async function getRecurringRules() {
  return (await request('')).rules;
}

export async function setRecurringAmount(id, amount) {
  return (await request(`/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount }),
  })).rule;
}

export function deleteRecurringRule(id) {
  return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function setRecurringActive(id, active) {
  const date = new Date();
  const today = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
  return (await request(`/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active, today }),
  })).rule;
}
