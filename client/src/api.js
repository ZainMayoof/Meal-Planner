const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
// Long enough for a sleeping host to wake up, short enough not to load for ever.
const TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  constructor(status, error = {}) {
    super(error.message ?? 'The server did not answer. Check that the API is running.');
    this.status = status;
    this.code = error.code ?? 'NETWORK_ERROR';
    this.details = error.details;
  }
}

// Set by the AuthProvider: where the login token comes from, and what to do when the API rejects it.
let session = {token: () => null, onExpired: () => {}};
export const connectSession = handlers => { session = handlers; };

export async function api(path, {method = 'GET', body, signal, token = session.token()} = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response;
  let data = null;
  try {
    response = await fetch(`${BASE}/api${path}`, {
      method, headers, body: body && JSON.stringify(body), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      // The token travels in a header, never in cookies.
      credentials: 'omit'
    });
    if (response.status === 204) return null;
    data = await response.json();
  } catch (error) {
    // A cancelled request is not a failure. A body that is not JSON is handled below.
    if (signal?.aborted) throw error;
    if (!response || timeout.aborted) throw new ApiError(0);
  }
  if (!response.ok || data === null) {
    const error = new ApiError(response.status, data?.error);
    // A token that has expired or was revoked ends the session everywhere in the app.
    if (token && (error.code === 'UNAUTHENTICATED' || error.code === 'ACCOUNT_DISABLED')) session.onExpired(error);
    throw error;
  }
  return data;
}

// Recipe photos come back as /images/... when the API has no PUBLIC_BASE_URL.
export const asset = url => (url?.startsWith('/') ? `${BASE}${url}` : url);
