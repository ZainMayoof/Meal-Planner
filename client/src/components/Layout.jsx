import {Link, NavLink, Outlet} from 'react-router';
import {useAuth} from '../auth.jsx';
import {Icon, Logo} from './Icons.jsx';

// [path, label, icon, who sees it]
const NAV = [
  ['/', 'Dashboard', 'dashboard', 'user'],
  ['/planner', 'Meal planner', 'planner', 'user'],
  ['/recipes', 'Recipes', 'recipes', 'guest'],
  ['/fridge', 'Fridge', 'fridge', 'user'],
  ['/shopping', 'Shopping list', 'shopping', 'user'],
  ['/budget', 'Budget', 'budget', 'user'],
  ['/admin', 'Admin', 'lock', 'admin']
];
const allowed = (who, user, signedIn) => who === 'guest' || (who === 'user' && signedIn) || (who === 'admin' && user?.role === 'admin');

// The active tab takes the page colour, so it reads as part of the page.
const navClass = ({isActive}) => `flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-4 text-[13px] whitespace-nowrap md:rounded-r-none ${
  isActive ? 'bg-paper font-semibold text-forest md:-mr-3.5 md:pr-7' : 'font-medium text-[#d2eadb] hover:bg-white/10'}`;

export function Layout() {
  const {user, signedIn} = useAuth();
  return (
    <div className="min-h-dvh md:grid md:h-dvh md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 bg-forest px-3.5 py-4 text-white md:gap-7 md:py-6">
        <Link to={signedIn ? '/' : '/recipes'} aria-label="Cooked home" className="px-3.5"><Logo /></Link>
        <nav aria-label="Main navigation" className="flex gap-1.5 overflow-x-auto md:grid md:overflow-visible">
          {NAV.filter(([, , , who]) => allowed(who, user, signedIn)).map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={navClass}>
              <Icon name={icon} className="size-[18px]" />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 px-4 py-5 md:overflow-auto md:px-9 md:py-7">
        <div className="flex items-center justify-end gap-3">
          {signedIn ? (
            <Link to="/profile" aria-label="Your profile and preferences" className="grid size-10 place-items-center rounded-full bg-mint text-forest">
              <Icon name="user" />
            </Link>
          ) : (
            <>
              <Link to="/sign-in" className="btn btn-small">Sign in</Link>
              <Link to="/sign-up" className="btn btn-small btn-primary">Create account</Link>
            </>
          )}
        </div>
        <Outlet />
      </main>
    </div>
  );
}
