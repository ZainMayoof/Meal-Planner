import {lazy, Suspense} from 'react';
import {Link, Route, Routes} from 'react-router';
import {RequireAdmin, RequireAuth, useAuth} from './auth.jsx';
import {Layout} from './components/Layout.jsx';
import {Empty, Skeleton, ToastProvider} from './components/ui.jsx';
import {usePageTitle} from './hooks.js';

// Each screen loads on first visit, so the sign-in page stays small.
const page = name => lazy(() => import(`./pages/${name}.jsx`).then(module => ({default: module[name]})));
const Admin = page('Admin');
const AuthPage = lazy(() => import('./pages/Auth.jsx').then(module => ({default: module.AuthPage})));
const Budget = page('Budget');
const Dashboard = page('Dashboard');
const Fridge = page('Fridge');
const Landing = page('Landing');
const Planner = page('Planner');
const Profile = page('Profile');
const Recipe = page('Recipe');
const Recipes = page('Recipes');
const Shopping = page('Shopping');

function NotFound() {
  usePageTitle('Page not found');
  return (
    <Empty icon="search" title="That page does not exist" action={<Link className="btn btn-primary" to="/">Go to the start page</Link>}>
      Check the address, or use the menu to find your way.
    </Empty>
  );
}

// Guests see what Cooked does; signed-in people land on today's meals.
function Home() {
  const {signedIn, ready} = useAuth();
  if (!signedIn) return <Landing />;
  return <Layout>{ready ? <Dashboard /> : <Skeleton />}</Layout>;
}

const Waiting = () => <div className="p-6 md:p-10"><Skeleton /></div>;

export function App() {
  return (
    <ToastProvider>
      <Suspense fallback={<Waiting />}>
        <Routes>
          <Route index element={<Home />} />
          <Route path="sign-in" element={<AuthPage mode="sign-in" />} />
          <Route path="sign-up" element={<AuthPage mode="sign-up" />} />
          <Route element={<Layout />}>
            {/* Guests may browse recipes (Table 2.1). */}
            <Route path="recipes" element={<Recipes />} />
            <Route path="recipes/:recipeId" element={<Recipe />} />
            <Route element={<RequireAuth />}>
              <Route path="planner" element={<Planner />} />
              <Route path="fridge" element={<Fridge />} />
              <Route path="shopping" element={<Shopping />} />
              <Route path="budget" element={<Budget />} />
              <Route path="profile" element={<Profile />} />
              <Route element={<RequireAdmin />}>
                <Route path="admin" element={<Admin />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </ToastProvider>
  );
}
