import {Link, Route, Routes} from 'react-router';
import {RequireAdmin, RequireAuth} from './auth.jsx';
import {Layout} from './components/Layout.jsx';
import {Empty, ToastProvider} from './components/ui.jsx';
import {Admin} from './pages/Admin.jsx';
import {AuthPage} from './pages/Auth.jsx';
import {Budget} from './pages/Budget.jsx';
import {Dashboard} from './pages/Dashboard.jsx';
import {Fridge} from './pages/Fridge.jsx';
import {Planner} from './pages/Planner.jsx';
import {Profile} from './pages/Profile.jsx';
import {Recipe} from './pages/Recipe.jsx';
import {Recipes} from './pages/Recipes.jsx';
import {Shopping} from './pages/Shopping.jsx';

const NotFound = () => <Empty><p>That page does not exist.</p><Link className="btn mt-3" to="/">Go to the dashboard</Link></Empty>;

export function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="sign-in" element={<AuthPage mode="sign-in" />} />
        <Route path="sign-up" element={<AuthPage mode="sign-up" />} />
        <Route element={<Layout />}>
          {/* Guests may browse recipes (Table 2.1). */}
          <Route path="recipes" element={<Recipes />} />
          <Route path="recipes/:recipeId" element={<Recipe />} />
          <Route element={<RequireAuth />}>
            <Route index element={<Dashboard />} />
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
    </ToastProvider>
  );
}
