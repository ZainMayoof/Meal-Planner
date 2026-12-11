import {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {Navigate, Outlet, useLocation, useNavigate} from 'react-router';
import {api, connectSession} from './api.js';

const KEY = 'cooked.session';
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// "Keep me signed in" keeps the session in localStorage. Otherwise it lives in sessionStorage
// and ends when the tab closes. Either way the server ends it when the token expires.
function readStored() {
  for (const store of [sessionStorage, localStorage]) {
    try {
      const stored = JSON.parse(store.getItem(KEY));
      if (stored?.token && new Date(stored.expiresAt) > new Date()) return stored;
      store.removeItem(KEY);
    } catch {
      store.removeItem(KEY);
    }
  }
  return null;
}

function store(value, remember) {
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
  if (value) (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(value));
}

export function AuthProvider({children}) {
  const navigate = useNavigate();
  const [state, setState] = useState(() => ({session: readStored(), user: null, checked: false, notice: null}));
  const token = state.session?.token ?? null;

  const end = useCallback(notice => {
    store(null);
    setState({session: null, user: null, checked: true, notice});
  }, []);

  // Every API call reads the current token, and any rejected token signs the user out.
  // Set during render, not in an effect, so pages' first requests already carry the token.
  connectSession({
    token: () => token,
    onExpired: error => {
      end(error.message);
      navigate('/sign-in', {replace: true});
    }
  });

  // Loads the signed-in user, which also confirms the stored token still works.
  useEffect(() => {
    if (!token) {
      setState(current => ({...current, checked: true}));
      return undefined;
    }
    const controller = new AbortController();
    api('/me', {token, signal: controller.signal}).then(
      user => setState(current => ({...current, user, checked: true})),
      error => { if (error.name !== 'AbortError') setState(current => ({...current, checked: true})); }
    );
    return () => controller.abort();
  }, [token]);

  // Signs out when the token expires, even if the app stays open without calling the API.
  useEffect(() => {
    if (!state.session) return undefined;
    const left = new Date(state.session.expiresAt) - Date.now();
    const timer = setTimeout(() => {
      end('Your session has expired. Sign in again.');
      navigate('/sign-in', {replace: true});
    }, Math.min(left, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [state.session, end, navigate]);

  const start = useCallback(({token: next, expiresAt, user}, remember) => {
    const value = {token: next, expiresAt};
    store(value, remember ?? Boolean(localStorage.getItem(KEY)));
    setState({session: value, user, checked: true, notice: null});
  }, []);

  const value = useMemo(() => ({
    user: state.user,
    signedIn: Boolean(token),
    ready: state.checked,
    notice: state.notice,
    signIn: async (body, remember) => start(await api('/auth/login', {method: 'POST', body, token: null}), remember),
    signUp: async (body, remember) => start(await api('/auth/register', {method: 'POST', body, token: null}), remember),
    // A new token after a password change, which retires every other session.
    replaceSession: next => start(next),
    setUser: user => setState(current => ({...current, user})),
    signOut: () => end('You have signed out.'),
    signOutEverywhere: async () => {
      await api('/auth/logout-all', {method: 'POST'});
      end('You have signed out on every device.');
    },
    ended: () => end(null)
  }), [state, token, start, end]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const Waiting = () => <div role="status" aria-label="Loading" className="skeleton h-40" />;

// Pages for signed-in users only. Guests go to sign in, then come back.
export function RequireAuth() {
  const {signedIn, ready} = useAuth();
  const location = useLocation();
  if (!signedIn) return <Navigate to="/sign-in" replace state={{from: location}} />;
  return ready ? <Outlet /> : <Waiting />;
}

// Admin pages. The API checks the role again on every request; this only hides the screen.
export function RequireAdmin() {
  const {user} = useAuth();
  if (user?.role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}
