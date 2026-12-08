import {useState} from 'react';
import {useNavigate} from 'react-router';
import {api} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Callout, FormError, Loaded, Modal, PageHead, useAction, useToast} from '../components/ui.jsx';
import {passwordProblems} from './Auth.jsx';
import {ALLERGENS, capitalise} from '../format.js';
import {useApi} from '../hooks.js';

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
    <form className="panel grid gap-4 sm:grid-cols-2" onSubmit={save}>
      <label className="label">Dietary preference
        <select className="input" value={form.diet} onChange={update('diet')}>
          {['balanced', 'vegetarian', 'vegan'].map(diet => <option key={diet} value={diet}>{capitalise(diet)}</option>)}
        </select>
        {form.diet === 'vegan' && <span className="font-normal">The catalogue has no vegan breakfast yet, so a full vegan week cannot be planned.</span>}
      </label>
      <label className="label">Daily calorie target<input className="input" type="number" required min="800" max="5000" value={form.dailyCalorieTarget} onChange={update('dailyCalorieTarget')} /></label>
      <label className="label">Daily protein target in grams (optional)<input className="input" type="number" min="0" step="any" value={form.proteinTargetG} onChange={update('proteinTargetG')} /></label>
      <label className="label">People you cook for<input className="input" type="number" required min="1" max="8" value={form.householdServings} onChange={update('householdServings')} /></label>
      <label className="label">Weekly grocery budget in BD
        <input className="input" required inputMode="decimal" pattern="\s*\d+(\.\d+)?\s*([Bb][Dd])?\s*" title="An amount like 40 or 40 BD" value={form.weeklyBudgetBhd} onChange={update('weeklyBudgetBhd')} />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-xs font-bold text-muted">Allergies to avoid</legend>
        <div className="flex flex-wrap gap-3">
          {ALLERGENS.map(tag => (
            <label key={tag} className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-forest" checked={form.allergies.includes(tag)} onChange={toggle(tag)} />{tag}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2"><FormError error={error} /></div>
      <button type="submit" className="btn btn-primary sm:col-span-2" disabled={busy}>Save preferences</button>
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
    <form className="panel grid gap-4 sm:grid-cols-3" onSubmit={save}>
      <h2 className="font-bold sm:col-span-3">Change password</h2>
      <label className="label">Current password<input className="input" type="password" required autoComplete="current-password" maxLength={200} value={form.currentPassword} onChange={update('currentPassword')} /></label>
      <label className="label">New password<input className="input" type="password" required autoComplete="new-password" maxLength={200} value={form.newPassword} onChange={update('newPassword')} /></label>
      <label className="label">Confirm new password<input className="input" type="password" required autoComplete="new-password" maxLength={200} value={form.confirm} onChange={update('confirm')} /></label>
      <p className="text-sm text-muted sm:col-span-3">At least 8 characters, with a letter and a number. Changing it signs you out on other devices.</p>
      <div className="sm:col-span-3"><FormError error={error} /></div>
      <button type="submit" className="btn sm:col-span-3" disabled={busy}>Change password</button>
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
    <section className="panel grid gap-3">
      <h2 className="font-bold">Support access</h2>
      <p className="text-sm text-muted">Admins cannot see your fridge, plans or preferences. If you need help, you can let them for a few days.</p>
      {current
        ? <Callout tone="warn">Support access is on until {new Date(current).toLocaleString()}.</Callout>
        : <p className="text-sm">Support access is off.</p>}
      <FormError error={error} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => change(3)}>Allow for 3 days</button>
        {current && <button type="button" className="btn btn-small" disabled={busy} onClick={() => change(0)}>Withdraw access</button>}
      </div>
    </section>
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
    <section className="panel grid gap-3">
      <h2 className="font-bold">Delete account</h2>
      <p className="text-sm text-muted">Removes your account, fridge, meal plans and shopping lists for good.</p>
      <button type="button" className="btn btn-danger justify-self-start" onClick={() => setOpen(true)}>Delete my account</button>
      {open && (
        <Modal title="Delete your account?" onClose={() => setOpen(false)}>
          <form className="grid gap-4" onSubmit={remove}>
            <p>This cannot be undone. Enter your password to confirm.</p>
            <label className="label">Password<input className="input" type="password" required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
            <FormError error={error} />
            <button type="submit" className="btn btn-danger" disabled={busy || !password}>Delete everything</button>
          </form>
        </Modal>
      )}
    </section>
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
      <PageHead title="Make Cooked yours" actions={(
        <>
          <button type="button" className="btn" onClick={leave}>Sign out</button>
          <button type="button" className="btn" onClick={leaveEverywhere}>Sign out everywhere</button>
        </>
      )}>
        These preferences shape your nutrition and weekly meal plan.
      </PageHead>
      <Loaded request={request}>
        {me => (
          <div className="grid gap-4">
            <p className="text-muted">{me.name}{me.email ? `, ${me.email}` : ''}{me.role === 'admin' ? ' (admin)' : ''}</p>
            <Preferences preferences={me.preferences} />
            <ChangePassword email={me.email} />
            <SupportAccess until={me.supportAccessUntil} />
            <DeleteAccount />
          </div>
        )}
      </Loaded>
    </>
  );
}
