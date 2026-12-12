import {Link, NavLink, Outlet} from 'react-router';
import {useAuth} from '../auth.jsx';
import {Icon, Logo, Mark} from './Icons.jsx';

// [path, label, short label for the phone tab bar, icon, who sees it]
const NAV = [
  ['/', 'Today', 'Today', 'dashboard', 'user'],
  ['/planner', 'Meal planner', 'Plan', 'planner', 'user'],
  ['/recipes', 'Recipes', 'Recipes', 'recipes', 'guest'],
  ['/fridge', 'Fridge', 'Fridge', 'fridge', 'user'],
  ['/shopping', 'Shopping list', 'Shop', 'shopping', 'user'],
  ['/budget', 'Budget', 'Budget', 'budget', 'user'],
  ['/admin', 'Admin', 'Admin', 'lock', 'admin']
];
const allowed = (who, user, signedIn) => who === 'guest' || (who === 'user' && signedIn) || (who === 'admin' && user?.role === 'admin');

// The active tab takes the page colour, so it reads as part of the page.
const sideClass = ({isActive}) => `group flex h-11 items-center gap-3 rounded-xl px-3.5 text-[14px] transition-colors duration-150 ${
  isActive ? 'bg-paper font-semibold text-forest' : 'font-medium text-sage hover:bg-white/10 hover:text-white'}`;

const tabClass = ({isActive}) => `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
  isActive ? 'text-forest' : 'text-muted hover:text-ink'}`;

const initials = name => (name ?? '').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?';

function Avatar({user, className = 'size-9 text-[13px]'}) {
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-sage font-bold text-forest ${className}`}>{initials(user?.name)}</span>;
}

export function Layout({children}) {
  const {user, signedIn} = useAuth();
  const items = NAV.filter(([, , , , who]) => allowed(who, user, signedIn));
  // The phone tab bar holds the six everyday screens; admin stays in the profile menu.
  const tabs = items.filter(([to]) => to !== '/admin');

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[236px_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-forest focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col bg-forest px-3 py-6 text-white md:flex">
        <Link to="/" aria-label="Cooked home" className="mb-8 px-3"><Logo /></Link>
        <nav aria-label="Main navigation" className="grid gap-1">
          {items.map(([to, label, , icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={sideClass}>
              <Icon name={icon} className="size-[19px] shrink-0" />{label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          {signedIn ? (
            <NavLink to="/profile" className={({isActive}) => `group flex items-center gap-3 rounded-xl p-2.5 transition-colors ${isActive ? 'bg-paper text-forest' : 'hover:bg-white/10'}`}>
              <Avatar user={user} />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">{user?.name ?? 'Your account'}</span>
                <span className="block text-[12px] text-sage group-aria-[current=page]:text-muted">Profile and settings</span>
              </span>
            </NavLink>
          ) : (
            <div className="grid gap-2 px-1">
              <Link to="/sign-up" className="btn border-paper bg-paper text-forest hover:bg-white">Create account</Link>
              <Link to="/sign-in" className="btn border-white/25 bg-transparent text-white hover:bg-white/10">Sign in</Link>
            </div>
          )}
        </div>
      </aside>

      {/* Phone header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-forest px-4 text-white md:hidden">
        <Link to="/" aria-label="Cooked home" className="flex items-center gap-2">
          <Mark className="h-8 w-7" /><span className="font-display text-[22px] font-bold tracking-[-0.03em]">Cooked</span>
        </Link>
        {signedIn ? (
          <Link to="/profile"><Avatar user={user} className="size-9 text-[13px]" /><span className="sr-only">Your profile and settings</span></Link>
        ) : (
          <div className="flex gap-2">
            <Link to="/sign-in" className="btn btn-small border-white/25 bg-transparent text-white hover:bg-white/10">Sign in</Link>
            <Link to="/sign-up" className="btn btn-small border-paper bg-paper">Join</Link>
          </div>
        )}
      </header>

      <main id="main" tabIndex={-1} className={`min-w-0 px-4 pt-6 sm:px-6 md:px-10 md:pt-10 md:pb-16 ${signedIn ? 'pb-28' : 'pb-12'}`}>
        <div className="mx-auto max-w-[1200px]">
          {children ?? <Outlet />}
        </div>
      </main>

      {/* Phone tab bar */}
      {signedIn && (
        <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-md">
            {tabs.map(([to, , short, icon]) => (
              <NavLink key={to} to={to} end={to === '/'} className={tabClass}>
                {({isActive}) => (
                  <>
                    <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${isActive ? 'bg-mint' : ''}`}><Icon name={icon} className="size-5" /></span>
                    {short}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
