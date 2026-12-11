const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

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

  return data?.data?.user || null;
}

/**
 * Check if the user has an active authenticated session.
 */
export async function getCurrentUser() {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    return null;
  }
  const data = await response.json();
  return data?.data?.user || null;
}

export async function saveOpeningBalance(openingBalance) {
  const csrfToken = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrfToken='))?.slice('csrfToken='.length) || '';
  const response = await fetch(`${API_BASE_URL}/auth/onboarding`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrfToken) },
    body: JSON.stringify({ openingBalance }),
  });
  if (!response.ok) throw new Error('Could not save opening balance');
  const result = await response.json();
  return result.data.user;
}
