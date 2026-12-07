import {useState} from 'react';
import {Link} from 'react-router';
import {api} from '../api.js';
import {FormError, Loaded, PageHead, useAction, useToast} from '../components/ui.jsx';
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

export function Profile() {
  const request = useApi('/me');
  return (
    <>
      <PageHead title="Make Cooked yours" actions={<Link className="btn" to="/sign-in">Sign out</Link>}>
        These preferences shape your nutrition and weekly meal plan.
      </PageHead>
      <Loaded request={request}>
        {me => (
          <div className="grid gap-4">
            <p className="text-muted">{me.name}{me.email ? `, ${me.email}` : ''}</p>
            <Preferences preferences={me.preferences} />
          </div>
        )}
      </Loaded>
    </>
  );
}
