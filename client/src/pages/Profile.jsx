import {useState} from 'react';
import {Link, useNavigate} from 'react-router';
import {api} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Icon} from '../components/Icons.jsx';
import {Callout, FormError, Loaded, Modal, PageHead, useAction, useToast} from '../components/ui.jsx';
import {passwordProblems} from './Auth.jsx';
import {ALLERGENS, capitalise} from '../format.js';
import {useApi} from '../hooks.js';

const ALLERGEN_NAMES = {egg: 'Egg', milk: 'Milk', wheat: 'Wheat', peanut: 'Peanut', 'tree-nut': 'Tree nuts', fish: 'Fish', soy: 'Soy', crustacean: 'Shellfish'};

// A settings block: what it is on the left, the controls on the right.
const Section = ({title, description, children, id}) => (
  <section aria-labelledby={id} className="grid gap-4 border-t border-line py-8 first:border-t-0 first:pt-0 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10">
    <div>
      <h2 id={id} className="font-display text-xl font-semibold tracking-[-0.01em]">{title}</h2>
      {description && <p className="mt-1 text-[14px] text-muted">{description}</p>}
    </div>
    <div className="min-w-0">{children}</div>
  </section>
);

function Preferences({preferences}) {
  const toast = useToast();
  const {run, busy, error} = useAction();
  const [form, setForm] = useState({...preferences, proteinTargetG: preferences.proteinTargetG ?? ''});
  const [saved, setSaved] = useState(preferences);
  const update = key => event => setForm(current => ({...current, [key]: event.target.value}));
  const toggle = tag => event => setForm(current => ({
    ...current,
    allergies: event.target.checked ? [...current.allergies, tag] : current.allergies.filter(item => item !== tag)
  }));

  const save = async event => {
    event.preventDefault();
    const body = {
      diet: form.diet,
      allergies: form.allergies,
      dailyCalorieTarget: Number(form.dailyCalorieTarget),
      proteinTargetG: form.proteinTargetG === '' ? null : Number(form.proteinTargetG),
      householdServings: Number(form.householdServings),
      weeklyBudgetBhd: Number(String(form.weeklyBudgetBhd).replace(/\s*BD$/i, ''))
    };
    // Send only what changed, so changes saved elsewhere are not undone.
    const changes = Object.fromEntries(Object.entries(body)
      .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key] ?? null)));
    if (Object.keys(changes).length === 0) {
      toast('Nothing to save.');
      return;
    }
    if (await run(() => api('/me/preferences', {method: 'PATCH', body: changes}))) {
      setSaved(body);
      toast('Preferences saved. Your next plan will use them.');
    }
  };

  return (
    <form className="grid gap-5 sm:grid-cols-2" onSubmit={save}>
      <label className="label">Diet
        <select className="input" value={form.diet} onChange={update('diet')}>
          {['balanced', 'vegetarian', 'vegan'].map(diet => <option key={diet} value={diet}>{capitalise(diet)}</option>)}
        </select>
        {form.diet === 'vegan' && <span className="hint">The catalogue has no vegan breakfast yet, so a full vegan week cannot be planned.</span>}
      </label>
      <label className="label">People you cook for<input className="input num" type="number" inputMode="numeric" required min="1" max="8" value={form.householdServings} onChange={update('householdServings')} /></label>
      <label className="label">Daily calories<input className="input num" type="number" inputMode="numeric" required min="800" max="5000" value={form.dailyCalorieTarget} onChange={update('dailyCalorieTarget')} /><span className="hint">800 to 5000 kcal</span></label>
      <label className="label">Daily protein in grams<input className="input num" type="number" inputMode="decimal" min="0" max="500" step="any" placeholder="Optional" value={form.proteinTargetG} onChange={update('proteinTargetG')} /></label>
      <label className="label sm:col-span-2">Weekly grocery budget in BD
        <input className="input num sm:max-w-[calc(50%-0.625rem)]" required inputMode="decimal" pattern="\s*\d+(\.\d+)?\s*([Bb][Dd])?\s*" title="An amount like 40 or 40 BD" value={form.weeklyBudgetBhd} onChange={update('weeklyBudgetBhd')} />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-[13px] font-semibold">Allergies to avoid</legend>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map(tag => (
            <label key={tag} className="chip">
              <input type="checkbox" className="sr-only" checked={form.allergies.includes(tag)} onChange={toggle(tag)} />
              {form.allergies.includes(tag) && <Icon name="check" className="size-3.5" strokeWidth={2.6} />}{ALLERGEN_NAMES[tag]}
            </label>
          ))}
        </div>
        <p className="hint mt-2">Recipes with these are never planned for you.</p>
      </fieldset>
      <div className="sm:col-span-2"><FormError error={error} /></div>
      <div className="sm:col-span-2"><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save preferences'}</button></div>
    </form>
  );
}

function ChangePassword({email}) {
  const toast = useToast();
  const {replaceSession} = useAuth();
  const {run, busy, error, setError} = useAction();
  const [form, setForm] = useState({currentPassword: '', newPassword: '', confirm: ''});
  const update = key => event => setForm(current => ({...current, [key]: event.target.value}));

  const save = async event => {
    event.preventDefault();
    const problems = passwordProblems(form.newPassword, email ?? '');
    if (problems.length) return setError({message: `Use ${problems.join(', ')}.`});
    if (form.newPassword !== form.confirm) return setError({message: 'The new passwords do not match.'});
    const done = await run(async () => replaceSession(await api('/me/password', {
      method: 'POST', body: {currentPassword: form.currentPassword, newPassword: form.newPassword}
    })));
    setForm({currentPassword: '', newPassword: '', confirm: ''});
    if (done) toast('Password changed. Other devices have been signed out.');
  };

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
      <label className="label sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">Current password<input className="input" type="password" required autoComplete="current-password" maxLength={200} value={form.currentPassword} onChange={update('currentPassword')} /></label>
      <label className="label">New password<input className="input" type="password" required autoComplete="new-password" maxLength={200} value={form.newPassword} onChange={update('newPassword')} /></label>
      <label className="label">Confirm new password<input className="input" type="password" required autoComplete="new-password" maxLength={200} value={form.confirm} onChange={update('confirm')} /></label>
      <p className="hint sm:col-span-2">At least 8 characters, with a letter and a number.</p>
      <div className="sm:col-span-2"><FormError error={error} /></div>
      <div className="sm:col-span-2"><button type="submit" className="btn" disabled={busy}>Change password</button></div>
    </form>
  );
}

function SupportAccess({until}) {
  const toast = useToast();
  const {setUser} = useAuth();
  const {run, busy, error} = useAction();
  const [current, setCurrent] = useState(until && new Date(until) > new Date() ? until : null);

  const change = days => run(async () => {
    const user = await api('/me/support-access', {method: 'PUT', body: {days}});
    setUser(user);
    setCurrent(user.supportAccessUntil);
    toast(days ? `Support can see your kitchen data for ${days} days.` : 'Support access withdrawn.');
  });

  return (
    <div className="grid gap-3">
      {current
        ? <Callout tone="warn">Support can see your kitchen until {new Date(current).toLocaleString('en-GB', {dateStyle: 'medium', timeStyle: 'short'})}.</Callout>
        : <p className="flex items-center gap-2 text-[14px]"><Icon name="lock" className="size-4 text-forest" />Support access is off.</p>}
      <FormError error={error} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => change(3)}>{current ? 'Extend to 3 days' : 'Allow for 3 days'}</button>
        {current && <button type="button" className="btn btn-small" disabled={busy} onClick={() => change(0)}>Withdraw access</button>}
      </div>
    </div>
  );
}

function DeleteAccount() {
  const {ended} = useAuth();
  const navigate = useNavigate();
  const {run, busy, error} = useAction();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');

  const remove = async event => {
    event.preventDefault();
    if (await run(() => api('/me', {method: 'DELETE', body: {password}}))) {
      ended();
      navigate('/sign-up', {replace: true});
    }
    setPassword('');
  };

  return (
    <>
      <button type="button" className="btn border-coral/40 text-coral-deep hover:border-coral hover:bg-coral-soft" onClick={() => setOpen(true)}><Icon name="trash" className="size-4" />Delete my account</button>
      {open && (
        <Modal title="Delete your account?" onClose={() => setOpen(false)}>
          <form className="grid gap-4" onSubmit={remove}>
            <p>This removes your account, fridge, meal plans and shopping lists for good. It cannot be undone.</p>
            <label className="label">Enter your password to confirm<input className="input" type="password" required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
            <FormError error={error} />
            <div className="flex gap-2">
              <button type="submit" className="btn btn-danger flex-1" disabled={busy || !password}>Delete everything</button>
              <button type="button" className="btn" onClick={() => setOpen(false)}>Keep my account</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Profile() {
  const request = useApi('/me');
  const toast = useToast();
  const navigate = useNavigate();
  const {signOut, signOutEverywhere} = useAuth();
  const leave = () => {
    signOut();
    navigate('/sign-in', {replace: true});
  };
  const leaveEverywhere = async () => {
    try {
      await signOutEverywhere();
      navigate('/sign-in', {replace: true});
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  return (
    <>
      <PageHead title="Make Cooked yours" documentTitle="Profile" actions={
        <button type="button" className="btn" onClick={leave}><Icon name="logout" className="size-4" />Sign out</button>
      }>
        These preferences shape your nutrition targets and every weekly plan.
      </PageHead>
      <Loaded request={request} fallback={<div role="status" aria-label="Loading" className="skeleton h-96" />}>
        {me => (
          <div className="surface p-5 md:p-8">
            <div className="mb-8 flex flex-wrap items-center gap-4 rounded-2xl bg-mint p-4">
              <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-forest font-display text-xl font-bold text-white">
                {me.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-semibold">{me.name}</p>
                <p className="truncate text-[14px] text-muted">{me.email}{me.role === 'admin' ? ', administrator' : ''}</p>
              </div>
              {me.role === 'admin' && <Link to="/admin" className="btn btn-small"><Icon name="lock" className="size-4" />Admin</Link>}
            </div>
            <Section id="prefs" title="Food and budget" description="Used for recipe filters, nutrition targets and the weekly plan."><Preferences preferences={me.preferences} /></Section>
            <Section id="password" title="Password" description="Changing it signs you out on your other devices."><ChangePassword email={me.email} /></Section>
            <Section id="support" title="Support access" description="Admins cannot see your fridge, plans or preferences. If you need help, you can let them for a few days.">
              <SupportAccess until={me.supportAccessUntil} />
            </Section>
            <Section id="sessions" title="Devices" description="Sign out on every phone and computer that uses your account.">
              <button type="button" className="btn" onClick={leaveEverywhere}><Icon name="logout" className="size-4" />Sign out everywhere</button>
            </Section>
            <Section id="delete" title="Delete account" description="Removes your account and all of its data for good."><DeleteAccount /></Section>
          </div>
        )}
      </Loaded>
    </>
  );
}
