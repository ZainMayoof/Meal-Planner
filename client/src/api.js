const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const USER_ID = import.meta.env.VITE_USER_ID;

export class ApiError extends Error {
  constructor(status, error = {}) {
    super(error.message ?? 'The server did not answer. Check that the API is running.');
    this.status = status;
    this.code = error.code ?? 'NETWORK_ERROR';
    this.details = error.details;
  }
}

export async function api(path, {method = 'GET', body, signal} = {}) {
  const headers = {};
  if (USER_ID) headers['X-User-Id'] = USER_ID;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${BASE}/api${path}`, {method, headers, signal, body: body && JSON.stringify(body)});
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0);
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new ApiError(response.status, data?.error);
  return data;
}

// Recipe photos come back as /images/... when the API has no PUBLIC_BASE_URL.
export const asset = url => (url?.startsWith('/') ? `${BASE}${url}` : url);
