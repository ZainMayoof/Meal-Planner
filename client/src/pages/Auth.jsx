import {useState} from 'react';
import {Link, Navigate, useLocation, useNavigate} from 'react-router';
import {useAuth} from '../auth.jsx';
import {Icon, Logo} from '../components/Icons.jsx';
import {Plates} from '../components/Plates.jsx';
import {Callout, FormError} from '../components/ui.jsx';
import {capitalise} from '../format.js';
import {usePageTitle} from '../hooks.js';

const FEATURES = ['A week of meals built from your fridge', 'Shopping lists with Talabat Mart links', 'Recipes that fit your diet and allergies'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME = /^[\p{L}\p{M}\p{N} .'-]+$/u;

// The same rules the API enforces. Checked here only so people see problems before sending.
export function passwordProblems(password, email = '') {
  const problems = [];
  if (password.length < 8) problems.push('at least 8 characters');
  if (new TextEncoder().encode(password).length > 72) problems.push('at most 72 characters');
  if (!/\p{L}/u.test(password) || !/\p{N}/u.test(password)) problems.push('a letter and a number');
  if (password.trim() !== password) problems.push('no space at the start or end');
  const local = email.split('@')[0].toLowerCase();
  if (local.length >= 4 && password.toLowerCase().includes(local)) problems.push('not your email name');
  return problems;
}

function validate(form, signUp) {
  const errors = {};
  if (!EMAIL.test(form.email.trim())) errors.email = 'Enter a valid email address.';
  if (!signUp) {
    if (!form.password) errors.password = 'Enter your password.';
    return errors;
  }
  const name = form.name.trim();
  if (name.length < 2 || name.length > 60) errors.name = 'Use 2 to 60 characters.';
  else if (!NAME.test(name)) errors.name = 'Use letters, numbers, spaces, dots, hyphens and apostrophes only.';
  const problems = passwordProblems(form.password, form.email.trim());
  if (problems.length) errors.password = `Use ${problems.join(', ')}.`;
  if (form.confirm !== form.password) errors.confirm = 'The passwords do not match.';
  const kcal = Number(form.dailyCalorieTarget);
  if (!Number.isInteger(kcal) || kcal < 800 || kcal > 5000) errors.dailyCalorieTarget = 'Use a whole number from 800 to 5000.';
  return errors;
}

function Field({label, error, hint, children}) {
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className="label">
      <label htmlFor={id}>{label}</label>
      {children(id, error ? `${id}-error` : hint ? `${id}-hint` : undefined)}
      {error ? <span id={`${id}-error`} className="hint flex items-center gap-1 text-coral-deep"><Icon name="alert" className="size-3.5 shrink-0" />{error}</span>
        : hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
    </div>
  );
}

export function AuthPage({mode}) {
  const signUp = mode === 'sign-up';
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({name: '', email: '', password: '', confirm: '', diet: 'balanced', dailyCalorieTarget: '2000'});
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  usePageTitle(signUp ? 'Create an account' : 'Sign in', signUp
    ? 'Create a free Cooked account to plan a week of meals around your fridge, with shopping lists and a grocery budget in BD.'
    : 'Sign in to Cooked to see today’s meals, your fridge, shopping list and weekly budget.');

  if (auth.signedIn) return <Navigate to={location.state?.from?.pathname ?? '/'} replace />;

  const update = key => event => setForm(current => ({...current, [key]: event.target.value}));

  const submit = async event => {
    event.preventDefault();
    const found = validate(form, signUp);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const email = form.email.trim();
      if (signUp) {
        await auth.signUp({
          name: form.name.trim(), email, password: form.password,
          preferences: {diet: form.diet, dailyCalorieTarget: Number(form.dailyCalorieTarget)}
        }, remember);
      } else {
        await auth.signIn({email, password: form.password}, remember);
      }
      navigate(location.state?.from?.pathname ?? '/', {replace: true});
    } catch (error) {
      setFailure(error);
      // Never keep a rejected password in the form.
      setForm(current => ({...current, password: '', confirm: ''}));
    } finally {
      setBusy(false);
    }
  };

  const input = (key, extra = {}) => (id, describedBy) => (
    <input id={id} className="input" value={form[key]} onChange={update(key)} aria-invalid={Boolean(errors[key])} aria-describedby={describedBy} {...extra} />
  );
  const passwordType = showPassword ? 'text' : 'password';

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-1">
      <aside className="flex flex-col gap-8 bg-forest px-6 py-6 text-white md:px-12 md:py-10">
        <Link to="/" aria-label="Cooked home" className="self-start"><Logo /></Link>
        <div className="hidden lg:block">
          <Plates className="max-w-[400px]" />
          <p className="font-display mt-10 text-[40px] leading-[1.05] font-bold tracking-[-0.035em]">Make room<br />for good food.</p>
          <ul className="mt-5 grid gap-2.5 text-sage">
            {FEATURES.map(feature => <li key={feature} className="flex items-center gap-2.5"><Icon name="check" className="size-4 shrink-0 text-leaf" strokeWidth={2.4} />{feature}</li>)}
          </ul>
        </div>
        <Link to="/recipes" className="mt-auto hidden text-[14px] text-sage underline hover:text-white lg:block">Browse recipes without an account</Link>
      </aside>
      <section className="flex items-start justify-center px-5 py-10 md:px-10 lg:items-center">
        <div className="grid w-full max-w-[420px] gap-5">
          <div>
            <h1 className="font-display text-[30px] leading-tight font-bold tracking-[-0.03em]">{signUp ? 'Create your account' : 'Welcome back'}</h1>
            <p className="mt-1 text-muted">{signUp ? 'Free, and your first week is planned in a minute.' : 'Sign in to see today’s meals.'}</p>
          </div>
          {auth.notice && !failure && <Callout>{auth.notice}</Callout>}
          <form className="grid gap-4" onSubmit={submit} noValidate>
            {signUp && <Field label="Name" error={errors.name}>{input('name', {autoComplete: 'name', maxLength: 60})}</Field>}
            <Field label="Email" error={errors.email}>{input('email', {type: 'email', autoComplete: 'email', maxLength: 254, inputMode: 'email'})}</Field>
            <Field label="Password" error={errors.password} hint={signUp ? 'At least 8 characters, with a letter and a number.' : undefined}>
              {(id, describedBy) => (
                <span className="relative">
                  <input id={id} className="input pr-16" value={form.password} onChange={update('password')} aria-invalid={Boolean(errors.password)} aria-describedby={describedBy}
                    type={passwordType} autoComplete={signUp ? 'new-password' : 'current-password'} maxLength={200} />
                  <button type="button" className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg px-2 py-1 text-[13px] font-semibold text-forest hover:bg-mint"
                    aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}<span className="sr-only"> password</span></button>
                </span>
              )}
            </Field>
            {signUp && (
              <>
                <Field label="Confirm password" error={errors.confirm}>{input('confirm', {type: passwordType, autoComplete: 'new-password', maxLength: 200})}</Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Diet">
                    {id => (
                      <select id={id} className="input" value={form.diet} onChange={update('diet')}>
                        {['balanced', 'vegetarian', 'vegan'].map(diet => <option key={diet} value={diet}>{capitalise(diet)}</option>)}
                      </select>
                    )}
                  </Field>
                  <Field label="Daily calories" error={errors.dailyCalorieTarget}>{input('dailyCalorieTarget', {type: 'number', min: 800, max: 5000, inputMode: 'numeric'})}</Field>
                </div>
              </>
            )}
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" className="size-4" checked={remember} onChange={event => setRemember(event.target.checked)} />Keep me signed in on this device
            </label>
            <FormError error={failure} />
            <button type="submit" className="btn btn-primary h-12 text-[15px]" disabled={busy}>{busy ? 'Please wait…' : signUp ? 'Create account' : 'Sign in'}</button>
          </form>
          <p className="text-center text-[14px] text-muted">
            {signUp ? 'Already have an account? ' : 'New to Cooked? '}
            <Link to={signUp ? '/sign-in' : '/sign-up'} state={location.state} className="font-semibold text-forest underline">{signUp ? 'Sign in' : 'Create an account'}</Link>
          </p>
          <Link to="/recipes" className="text-center text-[14px] text-muted underline lg:hidden">Browse recipes without an account</Link>
        </div>
      </section>
    </main>
  );
}
