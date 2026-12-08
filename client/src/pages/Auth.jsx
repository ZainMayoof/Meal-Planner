import {useState} from 'react';
import {Link, Navigate, useLocation, useNavigate} from 'react-router';
import {useAuth} from '../auth.jsx';
import {Logo} from '../components/Icons.jsx';
import {Callout, FormError} from '../components/ui.jsx';
import {capitalise} from '../format.js';

const FEATURES = ['Weekly meal planning', 'Shopping lists from your plan', 'Recipes that fit your diet'];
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
    <label className="label" htmlFor={id}>{label}
      {children(id, error ? `${id}-error` : hint ? `${id}-hint` : undefined)}
      {error ? <span id={`${id}-error`} className="font-normal text-[#8f3f2a]">{error}</span>
        : hint && <span id={`${id}-hint`} className="font-normal">{hint}</span>}
    </label>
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
    <main className="grid min-h-dvh md:grid-cols-2">
      <aside className="flex flex-col justify-between gap-10 bg-forest p-8 text-white md:p-12">
        <Link to="/recipes" aria-label="Browse recipes"><Logo /></Link>
        <div>
          <h1 className="text-4xl leading-tight font-bold md:text-5xl">Make room<br />for good food.</h1>
          <ul className="mt-6 grid gap-2 text-[#d2eadb]">{FEATURES.map(feature => <li key={feature}>{feature}</li>)}</ul>
        </div>
        <Link to="/recipes" className="text-sm text-[#d2eadb] underline">Browse recipes without an account</Link>
      </aside>
      <section className="m-auto grid w-full max-w-md gap-4 p-8">
        <h2 className="text-2xl font-bold">{signUp ? 'Create your Cooked account' : 'Sign in to Cooked'}</h2>
        {auth.notice && !failure && <Callout>{auth.notice}</Callout>}
        <form className="grid gap-4" onSubmit={submit} noValidate>
          {signUp && <Field label="Name" error={errors.name}>{input('name', {autoComplete: 'name', maxLength: 60})}</Field>}
          <Field label="Email" error={errors.email}>{input('email', {type: 'email', autoComplete: 'email', maxLength: 254})}</Field>
          <Field label="Password" error={errors.password} hint={signUp ? 'At least 8 characters, with a letter and a number.' : undefined}>
            {input('password', {type: passwordType, autoComplete: signUp ? 'new-password' : 'current-password', maxLength: 200})}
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
                <Field label="Daily calories" error={errors.dailyCalorieTarget}>{input('dailyCalorieTarget', {type: 'number', min: 800, max: 5000})}</Field>
              </div>
            </>
          )}
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-forest" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} />Show password
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-forest" checked={remember} onChange={event => setRemember(event.target.checked)} />Keep me signed in
            </label>
          </div>
          <FormError error={failure} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : signUp ? 'Create account' : 'Sign in'}</button>
        </form>
        <Link to={signUp ? '/sign-in' : '/sign-up'} state={location.state} className="text-center text-sm text-forest underline">
          {signUp ? 'I already have an account' : 'Create an account'}
        </Link>
      </section>
    </main>
  );
}
