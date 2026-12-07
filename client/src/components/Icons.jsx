const PATHS = {
  dashboard: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  planner: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 3v4M16 3v4M4 10h16M8 14h3M13 14h3M8 17h3',
  recipes: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
  fridge: 'M6 4h12v16H6zM6 11h12M9 7v2M9 14v3',
  shopping: 'M4 5h2l2 11h9l2-8H7M10 20h.01M17 20h.01',
  budget: 'M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M15 14h3',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c0-4 3-6 7-6s7 2 7 6',
  check: 'M5 12l5 5L19 7',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3'
};

export function Icon({name, className = 'size-5'}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Logo({className = 'h-9 w-[150px]'}) {
  return (
    <svg viewBox="0 0 150 36" role="img" aria-label="Cooked" className={className}>
      <path d="M16 11C8 6 2 11 2 20c0 8 6 13 14 13s14-5 14-13c0-9-6-14-14-9Z" fill="#ed664b" stroke="#aa422f" strokeWidth="1.2" />
      <path d="M16 13C12 8 8 8 5 9l7 3-5 3 8-1 5 3-2-5 8-3c-5-1-8 0-10 4Z" fill="#79a869" />
      <path d="M16 10c-1-3 0-5 2-7" fill="none" stroke="#79a869" strokeWidth="2" strokeLinecap="round" />
      <text x="40" y="27" fill="#fffdf7" fontSize="26" fontWeight="700" letterSpacing="-.6">Cooked</text>
    </svg>
  );
}
