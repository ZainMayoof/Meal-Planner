// One stroke icon set (24 grid, 1.7 stroke), drawn for Cooked.
const PATHS = {
  dashboard: 'M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z',
  planner: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 3v4M16 3v4M4 10h16M8 14h3M13 14h3M8 17h3',
  recipes: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
  fridge: 'M6 3h12v18H6zM6 10h12M9 6v2M9 13v3',
  shopping: 'M4 5h2l2 11h9l2-8H7M10 20h.01M17 20h.01',
  budget: 'M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M15 14h3',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c0-4 3-6 7-6s7 2 7 6',
  check: 'M5 12l5 5L19 7',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  unlock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 5.8-1',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  flame: 'M12 21c-3.9 0-7-2.8-7-6.5 0-3.2 2.4-5.4 3.6-7.5.4 1.7 1.3 2.8 2.4 3.5C11 6.5 13 4.5 14.5 3c.6 3.2 4.5 6 4.5 11 0 3.9-3.1 7-7 7z',
  protein: 'M7 17c-2-2-2-5 0-7l3-3c2-2 5-2 7 0s2 5 0 7l-3 3c-2 2-5 2-7 0zM5 19l2-2',
  coins: 'M9 11c3.3 0 6-1.3 6-3s-2.7-3-6-3-6 1.3-6 3 2.7 3 6 3zM3 8v4c0 1.7 2.7 3 6 3M3 12v4c0 1.7 2.7 3 6 3s6-1.3 6-3M15 12c3.3 0 6-1.3 6-3M21 9v7c0 1.7-2.7 3-6 3',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  refresh: 'M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4',
  swap: 'M7 7h12l-3-3M17 17H5l3 3',
  skip: 'M6 6l12 12M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3',
  leaf: 'M5 19c0-8 5-14 15-14 0 10-6 15-14 15M5 19c3-4 6-7 10-9',
  calendar: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 3v4M16 3v4M4 10h16',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4'
};

export function Icon({name, className = 'size-5', strokeWidth = 1.7}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

// The tomato mark on its own, for small places such as the phone header.
export function Mark({className = 'size-8'}) {
  return (
    <svg viewBox="0 0 32 36" aria-hidden="true" className={className}>
      <path d="M16 11C8 6 2 11 2 20c0 8 6 13 14 13s14-5 14-13c0-9-6-14-14-9Z" fill="#ed664b" stroke="#aa422f" strokeWidth="1.2" />
      <path d="M16 13C12 8 8 8 5 9l7 3-5 3 8-1 5 3-2-5 8-3c-5-1-8 0-10 4Z" fill="#79a869" />
      <path d="M16 10c-1-3 0-5 2-7" fill="none" stroke="#79a869" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({className = '', tone = 'light'}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Mark className="h-9 w-8 shrink-0" />
      <span className={`font-display text-[26px] leading-none font-bold tracking-[-0.03em] ${tone === 'light' ? 'text-[#fffdf7]' : 'text-forest'}`}>Cooked</span>
    </span>
  );
}
