import {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';
import {usePageTitle} from '../hooks.js';
import {Icon} from './Icons.jsx';

export function PageHead({title, children, actions, documentTitle}) {
  usePageTitle(documentTitle ?? title);
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 md:mb-8">
      <div className="min-w-0">
        <h1 className="font-display text-[32px] leading-[1.05] font-bold tracking-[-0.03em] md:text-[44px]">{title}</h1>
        {children && <p className="mt-2 max-w-[62ch] text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

const BADGES = {
  ok: 'bg-mint text-[#3d5c35]',
  warn: 'bg-amber-soft text-amber',
  danger: 'bg-coral-soft text-coral-deep',
  neutral: 'bg-canvas text-muted',
  solid: 'bg-forest text-white'
};
export const Badge = ({tone = 'ok', children, icon}) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] leading-5 font-semibold whitespace-nowrap ${BADGES[tone]}`}>
    {icon && <Icon name={icon} className="size-3.5" strokeWidth={2.2} />}{children}
  </span>
);

const CALLOUTS = {
  info: ['bg-mint text-[#36533a]', 'info'],
  warn: ['bg-amber-soft text-amber', 'alert'],
  error: ['bg-coral-soft text-coral-deep', 'alert']
};
export function Callout({tone = 'info', children}) {
  const [classes, icon] = CALLOUTS[tone];
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={`flex gap-2.5 rounded-xl px-4 py-3 text-[14px] ${classes}`}>
      <Icon name={icon} className="mt-0.5 size-[18px] shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export const Empty = ({icon, title, children, action}) => (
  <div className="grid justify-items-center rounded-2xl border border-dashed border-line-strong bg-panel/60 px-6 py-10 text-center">
    {icon && <span className="mb-3 grid size-12 place-items-center rounded-full bg-mint text-forest"><Icon name={icon} className="size-6" /></span>}
    {title && <p className="font-display text-lg font-semibold">{title}</p>}
    {children && <div className="mt-1 max-w-[46ch] text-[14px] text-muted">{children}</div>}
    {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
  </div>
);

export const Progress = ({value, over = false, label, className = 'h-2.5'}) => (
  <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, Math.max(0, value)))}
    className={`overflow-hidden rounded-full bg-mint-deep ${className}`}>
    <div className={`h-full rounded-full transition-[width] duration-500 ease-(--ease-out-quint) ${over ? 'bg-coral' : 'bg-leaf'}`}
      style={{width: `${Math.min(100, Math.max(0, value))}%`}} />
  </div>
);

export const Metric = ({value, unit, className = ''}) => (
  <p className={`num font-display text-[30px] leading-tight font-bold tracking-[-0.02em] text-forest ${className}`}>
    {value}{unit && ' '}{unit && <small className="ml-1 font-sans text-[14px] font-medium tracking-normal text-muted">{unit}</small>}
  </p>
);

// A placeholder in the shape of the content that is on its way.
export function Skeleton({lines = 3}) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4">
      <div className="skeleton h-28" />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({length: lines}, (_, index) => <div key={index} className="skeleton h-40" />)}
      </div>
    </div>
  );
}

// Shows loading and errors for a useApi result, and the children once data arrives.
export function Loaded({request, children, fallback}) {
  const {data, error, reload} = request;
  if (error) {
    return (
      <Callout tone="error">
        <p>{error.message}</p>
        <button type="button" className="btn btn-small mt-2" onClick={reload}><Icon name="refresh" className="size-4" />Try again</button>
      </Callout>
    );
  }
  return data ? children(data) : (fallback ?? <Skeleton />);
}

export const NoPlan = ({children = 'There is no meal plan for this week yet.'}) => (
  <Empty icon="planner" title="No plan for this week" action={<Link className="btn btn-primary" to="/planner">Plan this week</Link>}>
    {children}
  </Empty>
);

export function Modal({title, onClose, children, wide = false, header}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === ref.current) onClose(); }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] overflow-auto rounded-3xl bg-paper p-0 text-ink shadow-pop ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
      <div className="p-5 sm:p-6">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            {header}
            <h2 id="dialog-title" className="font-display text-[22px] leading-tight font-bold tracking-[-0.02em]">{title}</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-forest transition-colors hover:bg-mint-deep">
            <Icon name="close" className="size-4" strokeWidth={2.2} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function FormError({error}) {
  if (!error) return null;
  return (
    <Callout tone="error">
      <p>{error.message}</p>
      {Array.isArray(error.details) && (
        <ul className="mt-1 list-disc pl-5">
          {error.details.map((detail, index) => (
            <li key={index}>{detail.suggestion ?? detail.message}{detail.field ? ` (${detail.field})` : ''}</li>
          ))}
        </ul>
      )}
    </Callout>
  );
}

// One segmented row of filter buttons, such as All / Use soon / Expired.
export function Segmented({label, value, onChange, options}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([key, text, count]) => (
        <button key={key} type="button" className="chip" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}{count !== undefined && <span className={`num rounded-full px-1.5 text-[12px] ${value === key ? 'bg-white/20' : 'bg-mint'}`}>{count}</span>}
        </button>
      ))}
    </div>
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
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-6">
        {toast && (
          <p key={toast.id} className={`toast-in flex items-center gap-2 rounded-xl px-4 py-3 text-[14px] font-medium text-white shadow-pop ${toast.tone === 'error' ? 'bg-coral-deep' : 'bg-ink'}`}>
            <Icon name={toast.tone === 'error' ? 'alert' : 'check'} className="size-4 shrink-0" strokeWidth={2.2} />{toast.message}
          </p>
        )}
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
