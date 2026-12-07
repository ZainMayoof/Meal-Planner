import {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';

export function PageHead({title, children, actions}) {
  return (
    <header className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{title}</h1>
        {children && <p className="mt-2 max-w-prose text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

const BADGES = {ok: 'bg-[#e6efdf] text-[#44603a]', warn: 'bg-[#fff0d9] text-[#7a5220]', danger: 'bg-[#fce1d8] text-[#8f3f2a]'};
export const Badge = ({tone = 'ok', children}) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${BADGES[tone]}`}>{children}</span>
);

const CALLOUTS = {info: 'bg-[#eef5e9] text-[#3f5d3c]', warn: 'bg-[#fff4df] text-[#7a5220]', error: 'bg-[#fce8e2] text-[#8f3f2a]'};
export const Callout = ({tone = 'info', children}) => (
  <div role={tone === 'error' ? 'alert' : undefined} className={`rounded-2xl px-4 py-3 text-sm ${CALLOUTS[tone]}`}>{children}</div>
);

export const Empty = ({children}) => (
  <div className="rounded-2xl border border-dashed border-[#cbd9c5] p-8 text-center text-muted">{children}</div>
);

export const Progress = ({value, over = false, label}) => (
  <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} className="h-2.5 overflow-hidden rounded-full bg-[#dae6d3]">
    <div className={`h-full rounded-full ${over ? 'bg-coral' : 'bg-leaf'}`} style={{width: `${Math.min(100, Math.max(0, value))}%`}} />
  </div>
);

export const Metric = ({value, unit}) => (
  <p className="text-3xl font-bold text-forest">{value} {unit && <small className="text-sm font-normal text-muted">{unit}</small>}</p>
);

// Shows loading and errors for a useApi result, and the children once data arrives.
export function Loaded({request, children}) {
  const {data, error, reload} = request;
  if (error) {
    return (
      <Callout tone="error">
        <p>{error.message}</p>
        {error.code === 'USER_REQUIRED' && (
          <p className="mt-1">Run <code>npm run seed:demo -w server</code>, put the printed <code>DEV_USER_ID</code> in the root <code>.env</code>, then restart the API.</p>
        )}
        <button type="button" className="btn btn-small mt-2" onClick={reload}>Try again</button>
      </Callout>
    );
  }
  return data ? children(data) : <p role="status" className="py-8 text-muted">Loading…</p>;
}

export const NoPlan = () => (
  <Empty>
    <p>There is no meal plan for this week yet.</p>
    <Link className="btn btn-primary mt-3" to="/planner">Plan this week</Link>
  </Empty>
);

export function Modal({title, onClose, children, wide = false}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-auto rounded-3xl bg-paper p-6 text-ink shadow-2xl backdrop:bg-ink/40 ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
      <header className="mb-4 flex items-start justify-between gap-4">
        <h2 className="text-xl font-bold">{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-full bg-mint text-xl text-forest">×</button>
      </header>
      {children}
    </dialog>
  );
}

export function FormError({error}) {
  if (!error) return null;
  return (
    <Callout tone="error">
      <p>{error.message}</p>
      {Array.isArray(error.details) && (
        <ul className="list-disc pl-5">
          {error.details.map((detail, index) => (
            <li key={index}>{detail.suggestion ?? detail.message}{detail.field ? ` (${detail.field})` : ''}</li>
          ))}
        </ul>
      )}
    </Callout>
  );
}

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({children}) {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  const show = useCallback((message, tone = 'ok') => setToast({message, tone, id: Date.now()}), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
        {toast && <p className={`rounded-xl px-4 py-3 text-white shadow-lg ${toast.tone === 'error' ? 'bg-coral' : 'bg-ink'}`}>{toast.message}</p>}
      </div>
    </ToastContext.Provider>
  );
}

// Runs a change, tracks that it is busy and keeps its error for the form.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = useCallback(async work => {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (failure) {
      setError(failure);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return {run, busy, error, setError};
}
