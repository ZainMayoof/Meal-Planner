import {useState} from 'react';
import {Link} from 'react-router';
import {api, asset} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Badge, Callout, Empty, FormError, Loaded, Modal, PageHead, useAction, useToast} from '../components/ui.jsx';
import {WeekPicker} from '../components/WeekPicker.jsx';
import {bhd, capitalise, shortDate, SLOTS, todayDate, weekdayName, weekStartOf} from '../format.js';
import {useApi} from '../hooks.js';

const newSeed = () => Math.floor(Math.random() * 1_000_000);

function MealDialog({plan, meal, today, onClose, onChanged}) {
  const toast = useToast();
  const {run, busy, error, setError} = useAction();
  const [swapping, setSwapping] = useState(false);
  const [allergen, setAllergen] = useState(null);
  const url = `/meal-plans/${plan.id}/meals/${meal.id}`;
  const suggestions = useApi(swapping ? `${url}/suggestions?limit=6` : null);
  const editable = meal.status === 'planned' && meal.date >= today;

  const apply = async (work, message) => {
    const done = await run(async () => {
      try {
        await work();
      } catch (failure) {
        // The plan changed elsewhere, so load it again before the next try.
        if (failure.code === 'CONFLICT') onChanged();
        throw failure;
      }
    });
    if (done) {
      toast(message);
      onChanged();
    }
    return done;
  };
  const patch = (change, message) => apply(() => api(url, {method: 'PATCH', body: {...change, revision: plan.revision}}), message);
  const act = (action, message) => apply(() => api(`${url}/${action}`, {method: 'POST', body: {revision: plan.revision}}), message);

  const choose = async (recipeId, acknowledgeAllergen) => {
    setAllergen(null);
    const done = await run(async () => {
      try {
        await api(url, {method: 'PATCH', body: {recipeId, revision: plan.revision, ...(acknowledgeAllergen && {acknowledgeAllergen})}});
      } catch (failure) {
        if (failure.code === 'ALLERGEN_CONFLICT') setAllergen(recipeId);
        if (failure.code === 'CONFLICT') onChanged();
        throw failure;
      }
    });
    if (done) {
      toast('Meal changed.');
      setSwapping(false);
      onChanged();
    }
  };

  return (
    <Modal title={meal.title} onClose={onClose} wide>
      <div className="grid gap-3">
        <p className="text-sm text-muted">
          {capitalise(meal.slot)} on {weekdayName(meal.date)} {shortDate(meal.date)}. {Math.round(meal.kcalPerServing)} kcal a serving. {bhd(meal.estCostBhd)} estimated.
        </p>
        <FormError error={error} />
        {allergen && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => choose(allergen, true)}>I understand, use it anyway</button>}
        {meal.shortfall?.length > 0 && <Callout tone="warn">The fridge did not have everything when this was cooked.</Callout>}
        <div className="flex flex-wrap gap-2">
          <Link className="btn" to={`/recipes/${meal.recipeId}?servings=${meal.servings}`}>View recipe</Link>
          {meal.status === 'planned' ? (
            <>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('cook', 'Marked as cooked. Fridge updated.')}>Mark cooked</button>
              <button type="button" className="btn" disabled={busy} onClick={() => act('skip', 'Meal skipped.')}>Skip</button>
            </>
          ) : (
            <button type="button" className="btn" disabled={busy} onClick={() => act('reset', 'Undone.')}>Undo {meal.status}</button>
          )}
          <button type="button" className="btn" disabled={busy} onClick={() => patch({locked: !meal.locked}, meal.locked ? 'Meal unlocked.' : 'Meal locked.')}>
            <Icon name="lock" className="size-4" />{meal.locked ? 'Unlock' : 'Lock'}
          </button>
        </div>
        {editable && (
          <>
            <label className="label max-w-40">
              Servings
              <select className="input" value={meal.servings} disabled={busy} onChange={event => patch({servings: Number(event.target.value)}, 'Servings updated.')}>
                {Array.from({length: 12}, (_, index) => index + 1).map(count => <option key={count}>{count}</option>)}
              </select>
            </label>
            <button type="button" className="btn justify-self-start" onClick={() => { setError(null); setSwapping(value => !value); }}>
              {swapping ? 'Hide other recipes' : 'Swap recipe'}
            </button>
          </>
        )}
        {editable && swapping && (
          <Loaded request={suggestions}>
            {({items}) => items.length === 0 ? <Empty>No other recipe fits this meal.</Empty> : (
              <ul className="grid gap-2">
                {items.map(item => (
                  <li key={item.recipeId} className="flex items-center gap-3 rounded-xl border border-line bg-white p-2">
                    <img src={asset(item.imageUrl)} alt="" className="size-14 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{item.title}</p>
                      <p className="text-xs text-muted">{item.estimatedMinutes} min, {Math.round(item.kcalPerServing)} kcal, {bhd(item.estCostBhd)} estimated</p>
                    </div>
                    <button type="button" className="btn btn-small" disabled={busy} onClick={() => choose(item.recipeId)}>Choose</button>
                  </li>
                ))}
              </ul>
            )}
          </Loaded>
        )}
      </div>
    </Modal>
  );
}

function Slot({meal, slot, onOpen}) {
  if (!meal) return <div className="mt-2 rounded-xl border border-dashed border-line p-2 text-[11px] text-muted">{capitalise(slot)}: none</div>;
  return (
    <button type="button" onClick={onOpen} className={`mt-2 block w-full rounded-xl border-l-[3px] border-leaf bg-white p-2 text-left text-xs ${meal.status !== 'planned' ? 'opacity-60' : ''}`}>
      <span className="flex items-center justify-between text-[10px] text-muted">
        {capitalise(slot)}{meal.locked && <Icon name="lock" className="size-3" />}
      </span>
      <span className={meal.status === 'skipped' ? 'line-through' : ''}>{meal.title}</span>
      {meal.status === 'cooked' && <span className="block text-[10px] font-bold text-forest">Cooked</span>}
    </button>
  );
}

export function Planner() {
  const today = todayDate();
  const [weekStart, setWeekStart] = useState(() => weekStartOf(today));
  const request = useApi(`/meal-plans/week/${weekStart}`, {keep: true});
  const toast = useToast();
  const {run, busy, error, setError} = useAction();
  const [openId, setOpenId] = useState(null);

  const plan = request.data?.weekStart === weekStart ? request.data : null;
  const missing = request.error?.code === 'NOT_FOUND';
  const past = weekStart < weekStartOf(today);
  const meal = plan?.meals.find(item => item.id === openId);

  const build = async (work, message) => {
    if (await run(work)) toast(message);
    request.reload();
  };
  const generate = () => build(() => api('/meal-plans/generate', {method: 'POST', body: {weekStart, seed: newSeed()}}), 'Week planned.');
  const replan = () => build(() => api(`/meal-plans/${plan.id}/replan`, {method: 'POST', body: {seed: newSeed(), revision: plan.revision}}), 'Remaining meals replanned.');

  return (
    <>
      <PageHead title="Make it a good week" actions={
        <>
          <WeekPicker weekStart={weekStart} onChange={value => { setError(null); setWeekStart(value); }} />
          {plan && !past && <button type="button" className="btn" disabled={busy} onClick={replan}>{busy ? 'Planning…' : 'Replan remaining meals'}</button>}
        </>
      } />
      <div className="grid gap-4">
        <FormError error={error} />
        {missing ? (
          <Empty>
            <p>{past ? 'No plan was made for this week.' : 'This week has no plan yet.'}</p>
            {!past && <button type="button" className="btn btn-primary mt-3" disabled={busy} onClick={generate}>{busy ? 'Planning…' : 'Plan this week'}</button>}
          </Empty>
        ) : (
          <Loaded request={{...request, data: plan}}>
            {data => (
              <>
                {data.warnings.map((warning, index) => <Callout key={index} tone="warn">{warning.message}</Callout>)}
                <div className="overflow-x-auto pb-2">
                  <div className="grid min-w-[840px] grid-cols-7 gap-2">
                    {data.days.map(day => (
                      <article key={day.date} className={`rounded-2xl border p-3 ${day.date === today ? 'border-[#b9d1ad] bg-[#eef5e9]' : 'border-line bg-panel'}`}>
                        <h2 className="text-xs font-bold">{weekdayName(day.date)}</h2>
                        <time dateTime={day.date} className="text-xs text-muted">{shortDate(day.date)}</time>
                        {SLOTS.map(slot => <Slot key={slot} slot={slot} meal={day.meals[slot]} onOpen={() => setOpenId(day.meals[slot].id)} />)}
                        <p className="mt-2 text-[11px] text-muted">{Math.round(day.totals.kcal)} kcal</p>
                      </article>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  <Badge tone={data.budget.overBudget ? 'danger' : 'ok'}>{data.budget.overBudget ? 'Over budget' : 'Within budget'}</Badge>
                  <span>{data.meals.length} meals. {bhd(data.budget.estimatedCostBhd)} estimated when planned, budget {bhd(data.budget.weeklyBudgetBhd)}.</span>
                  <Link to="/shopping" className="underline">Shopping list</Link>
                </div>
              </>
            )}
          </Loaded>
        )}
      </div>
      {meal && <MealDialog plan={plan} meal={meal} today={today} onClose={() => setOpenId(null)} onChanged={request.reload} />}
    </>
  );
}
