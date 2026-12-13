const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

let csrfToken = '';
let sessionRequest;
let userId;

function rememberSession(data) {
  csrfToken = data?.csrfToken || '';
  userId = data?.user?.id;
  return data?.user || null;
}

/**
 * Authenticate the user with email and password using HttpOnly cookies.
 */
export async function login({ email, password }) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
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
    throw new Error(data?.message || 'Invalid email or password');
  }

  return rememberSession(data.data);
}

async function restoreSession() {
  let response = await fetch(API_BASE_URL + '/auth/me', { credentials: 'include', cache: 'no-store' });
  if (response.status === 401) {
    const token = (await response.json()).data?.csrfToken;
    if (!token) return rememberSession(null);
    response = await fetch(API_BASE_URL + '/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': token },
    });
    if (response.status === 401) return rememberSession(null);
  }
  if (!response.ok) throw new Error('Could not restore the session');
  const { data } = await response.json();
  if (!data?.user || !data.csrfToken) throw new Error('Incomplete session response');
  return rememberSession(data);
}

export function getCurrentUser() {
  // Check the current cookies inside the lock so another tab can finish rotating them first.
  if (!sessionRequest) {
    const request = navigator.locks
      ? navigator.locks.request('expense:session', restoreSession)
      : restoreSession();
    sessionRequest = request.finally(() => { sessionRequest = null; });
  }
  return sessionRequest;
}

export async function authFetch(url, options = {}) {
  const owner = userId;
  const token = csrfToken;
  function send() {
    const headers = new Headers(options.headers);
    if (options.method && options.method !== 'GET') headers.set('X-CSRF-Token', csrfToken);
    return fetch(url, { ...options, headers, credentials: 'include' });
  }

  const response = await send();
  if (response.status === 403) {
    const body = await response.clone().json().catch(() => null);
    if (!['Invalid CSRF token', 'CSRF token missing'].includes(body?.message)) return response;
  } else if (response.status !== 401) {
    return response;
  }

  if (owner !== userId) return response;
  if (token === csrfToken) await getCurrentUser();
  if (!userId || userId !== owner) {
    window.dispatchEvent(new Event('expense:session-expired'));
    return response;
  }
  return send();
}

export async function logout() {
  if (sessionRequest) await sessionRequest;
  const response = await authFetch(`${API_BASE_URL}/auth/logout`, { method: 'POST' });
  if (!response.ok) throw new Error('Could not log out');
  rememberSession(null);
}

export async function saveOpeningBalance(openingBalance) {
  const response = await authFetch(`${API_BASE_URL}/auth/onboarding`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ openingBalance }),
  });
  if (!response.ok) throw new Error('Could not save opening balance');
  const result = await response.json();
  return result.data.user;
}
