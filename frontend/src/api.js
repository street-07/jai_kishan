const OWNER_TOKEN_KEY = 'tractorops_owner_token';
const OFFICE_TOKEN_KEY = 'tractorops_office_token';

export function getToken(portal) {
  return localStorage.getItem(portal === 'owner' ? OWNER_TOKEN_KEY : OFFICE_TOKEN_KEY);
}

export function setToken(portal, token) {
  const key = portal === 'owner' ? OWNER_TOKEN_KEY : OFFICE_TOKEN_KEY;
  if (token) localStorage.setItem(key, token);
  else localStorage.removeItem(key);
}

export async function apiFetch(path, { method = 'GET', body, portal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = portal ? getToken(portal) : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
