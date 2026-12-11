import {useState} from 'react';
import {Link} from 'react-router';
import {api, asset, hideBroken, recipePhoto} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Badge, Callout, Empty, FormError, Loaded, Modal, PageHead, useAction, useToast} from '../components/ui.jsx';
import {WeekPicker} from '../components/WeekPicker.jsx';
import {bhd, capitalise, dayNumber, plural, shortDate, SLOTS, todayDate, weekdayName, weekStartOf} from '../format.js';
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
    <Modal title={meal.title} onClose={onClose} wide
      header={<img src={recipePhoto(meal.recipeId)} onError={hideBroken} alt="" width="56" height="56" className="plate size-14 shrink-0 border-[3px]" />}>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
          <Badge tone="neutral">{capitalise(meal.slot)}, {weekdayName(meal.date)} {shortDate(meal.date)}</Badge>
          {meal.status !== 'planned' && <Badge tone={meal.status === 'cooked' ? 'solid' : 'neutral'} icon={meal.status === 'cooked' ? 'check' : 'skip'}>{capitalise(meal.status)}</Badge>}
          {meal.locked && <Badge tone="ok" icon="lock">Locked</Badge>}
          <span className="num">{Math.round(meal.kcalPerServing)} kcal a serving, {bhd(meal.estCostBhd)} estimated</span>
        </div>
        <FormError error={error} />
        {allergen && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => choose(allergen, true)}>I understand, use it anyway</button>}
        {meal.shortfall?.length > 0 && <Callout tone="warn">The fridge did not have everything when this was cooked.</Callout>}

        <div className="flex flex-wrap gap-2">
          {meal.status === 'planned' ? (
            <>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('cook', 'Marked as cooked. Fridge updated.')}>
                <Icon name="check" className="size-4" strokeWidth={2.2} />Mark cooked
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => act('skip', 'Meal skipped.')}>Skip</button>
            </>
          ) : (
            <button type="button" className="btn" disabled={busy} onClick={() => act('reset', 'Undone.')}><Icon name="undo" className="size-4" />Undo {meal.status}</button>
          )}
          <button type="button" className="btn" disabled={busy} onClick={() => patch({locked: !meal.locked}, meal.locked ? 'Meal unlocked.' : 'Meal locked. Replanning will keep it.')}>
            <Icon name={meal.locked ? 'unlock' : 'lock'} className="size-4" />{meal.locked ? 'Unlock' : 'Lock'}
          </button>
          <Link className="btn btn-quiet" to={`/recipes/${meal.recipeId}?servings=${meal.servings}`}>View recipe</Link>
        </div>

        {editable && (
          <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
            <label className="label w-32">
              Servings
              <select className="input" value={meal.servings} disabled={busy} onChange={event => patch({servings: Number(event.target.value)}, 'Servings updated.')}>
                {Array.from({length: 12}, (_, index) => index + 1).map(count => <option key={count}>{count}</option>)}
              </select>
            </label>
            <button type="button" className="btn" aria-expanded={swapping} onClick={() => { setError(null); setSwapping(value => !value); }}>
              <Icon name="swap" className="size-4" />{swapping ? 'Hide other recipes' : 'Swap recipe'}
            </button>
          </div>
        )}
        {editable && swapping && (
          <Loaded request={suggestions} fallback={<div role="status" aria-label="Loading" className="grid gap-2">{[0, 1, 2].map(index => <div key={index} className="skeleton h-[74px]" />)}</div>}>
            {({items}) => items.length === 0 ? <Empty icon="recipes" title="No other recipe fits">Nothing else in the catalogue suits this meal and your preferences.</Empty> : (
              <ul className="grid gap-2">
                {items.map(item => (
                  <li key={item.recipeId} className="surface flex items-center gap-3 p-2.5">
                    <img src={asset(item.imageUrl, 160)} alt="" width="52" height="52" loading="lazy" className="plate size-[52px] shrink-0 border-2" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{item.title}</p>
                      <p className="num text-[13px] text-muted">{item.estimatedMinutes} min, {Math.round(item.kcalPerServing)} kcal, {bhd(item.estCostBhd)}</p>
                    </div>
                    <button type="button" className="btn btn-small" disabled={busy} onClick={() => choose(item.recipeId)}>Choose<span className="sr-only"> {item.title}</span></button>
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
  if (!meal) {
    return (
      <div className="flex min-h-[68px] items-center rounded-xl border border-dashed border-line-strong px-3 text-[13px] text-muted">
        <span className="md:sr-only">{capitalise(slot)}:&nbsp;</span>not planned
      </div>
    );
  }
  const done = meal.status !== 'planned';
  return (
    <button type="button" onClick={onOpen}
      className={`group flex min-h-[68px] w-full items-center gap-3 rounded-xl border border-line bg-white p-2.5 text-left transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-soft ${done ? 'bg-white/70' : ''}`}>
      <span className="relative shrink-0">
        <img src={recipePhoto(meal.recipeId)} onError={hideBroken} alt="" width="48" height="48" className={`plate size-12 border-2 ${done ? 'opacity-60 grayscale-[40%]' : ''}`} />
        {meal.status === 'cooked' && <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border-2 border-white bg-forest text-white"><Icon name="check" className="size-3" strokeWidth={3} /></span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[12px] font-semibold text-forest-soft">
          <span className="md:sr-only">{capitalise(slot)}</span>
          {meal.status === 'cooked' && <span>Cooked</span>}
          {meal.status === 'skipped' && <span className="text-muted">Skipped</span>}
          {meal.locked && <span className="inline-flex items-center gap-0.5"><Icon name="lock" className="size-3" strokeWidth={2.2} />Locked</span>}
        </span>
        <span className={`line-clamp-2 text-[14px] leading-snug font-medium group-hover:underline ${meal.status === 'skipped' ? 'text-muted line-through' : ''}`}>{meal.title}</span>
      </span>
    </button>
  );
}

// One row per day, like a timetable: the day, then breakfast, lunch and dinner side by side.
function Day({day, today, onOpen}) {
  const isToday = day.date === today;
  const empty = SLOTS.every(slot => !day.meals[slot]);
  return (
    <li aria-label={`${weekdayName(day.date)} ${shortDate(day.date)}${isToday ? ', today' : ''}`}
      className={`grid gap-2.5 rounded-2xl border p-3 md:grid-cols-[96px_repeat(3,minmax(0,1fr))_84px] md:items-center md:gap-3 ${isToday ? 'border-forest/40 bg-mint' : 'border-line bg-panel'}`}>
      <div className="flex items-center gap-2 md:block md:pl-1">
        <p className="flex items-baseline gap-1.5">
          <span className="num font-display text-[24px] leading-none font-bold">{dayNumber(day.date)}</span>
          <span className="text-[14px] font-semibold text-muted">{weekdayName(day.date)}</span>
        </p>
        {isToday && <span className="md:mt-1.5 md:inline-block"><Badge tone="solid">Today</Badge></span>}
        {!empty && <span className="num ml-auto text-[13px] text-muted md:hidden">{Math.round(day.totals.kcal).toLocaleString('en')} kcal</span>}
      </div>
      {SLOTS.map(slot => <Slot key={slot} slot={slot} meal={day.meals[slot]} onOpen={() => onOpen(day.meals[slot].id)} />)}
      <p className="num hidden text-right text-[13px] text-muted md:block">{empty ? '' : `${Math.round(day.totals.kcal).toLocaleString('en')} kcal`}</p>
    </li>
  );
}

// Days before a mid-week plan started have no meals; they fold into one line.
function Week({days, today, onOpen}) {
  const before = days.filter(day => day.date < today && SLOTS.every(slot => !day.meals[slot]));
  const shown = days.filter(day => !before.includes(day));
  return (
    <div className="grid gap-2.5">
      <div aria-hidden="true" className="hidden px-3 text-[13px] font-semibold text-muted md:grid md:grid-cols-[96px_repeat(3,minmax(0,1fr))_84px] md:gap-3">
        <span />{SLOTS.map(slot => <span key={slot} className="pl-1">{capitalise(slot)}</span>)}<span className="text-right">Energy</span>
      </div>
      {before.length > 0 && (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-3 text-[14px] text-muted">
          {before.length === 1 ? weekdayName(before[0].date) : `${weekdayName(before[0].date)} to ${weekdayName(before.at(-1).date)}`} came before this plan started.
        </p>
      )}
      <ol className="grid gap-2.5">
        {shown.map(day => <Day key={day.date} day={day} today={today} onOpen={onOpen} />)}
      </ol>
    </div>
  );
}

const PlannerSkeleton = () => (
  <div role="status" aria-label="Loading" className="grid gap-2.5">
    {Array.from({length: 7}, (_, index) => <div key={index} className="skeleton h-[94px] rounded-2xl" />)}
  </div>
);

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

  const cooked = plan?.meals.filter(item => item.status === 'cooked').length ?? 0;

  return (
    <>
      <PageHead title="Make it a good week" documentTitle="Meal planner" actions={
        <>
          <WeekPicker weekStart={weekStart} onChange={value => { setError(null); setWeekStart(value); }} />
          {plan && !past && (
            <button type="button" className="btn h-[42px]" disabled={busy} onClick={replan} title="Plans every meal that is not locked, cooked or skipped again">
              <Icon name="refresh" className={`size-4 ${busy ? 'animate-spin' : ''}`} />{busy ? 'Planning…' : 'Replan the rest'}
            </button>
          )}
        </>
      }>
        Open a meal to cook, skip, swap or lock it. Food that expires soon is planned first.
      </PageHead>
      <div className="grid gap-4">
        <FormError error={error} />
        {missing ? (
          <Empty icon="planner" title={past ? 'No plan was made for this week' : 'This week has no plan yet'}
            action={!past && <button type="button" className="btn btn-primary h-11 px-5" disabled={busy} onClick={generate}>{busy ? 'Planning…' : 'Plan this week'}</button>}>
            {past ? 'Past weeks cannot be planned.' : 'Cooked picks breakfast, lunch and dinner for each day left this week from your fridge, diet and budget.'}
          </Empty>
        ) : (
          <Loaded request={{...request, data: plan}} fallback={<PlannerSkeleton />}>
            {data => (
              <>
                {data.warnings.map((warning, index) => <Callout key={index} tone="warn">{warning.message}</Callout>)}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-white px-4 py-3 text-[14px]">
                  <Badge tone={data.budget.overBudget ? 'danger' : 'ok'} icon={data.budget.overBudget ? 'alert' : 'check'}>{data.budget.overBudget ? 'Over budget' : 'Within budget'}</Badge>
                  <span className="num text-muted"><strong className="text-ink">{plural(data.meals.length, 'meal')}</strong>, {cooked} cooked</span>
                  <span className="num text-muted"><strong className="text-ink">{bhd(data.budget.estimatedCostBhd)}</strong> estimated when planned, budget {bhd(data.budget.weeklyBudgetBhd)}</span>
                  <Link to="/shopping" className="ml-auto inline-flex items-center gap-1.5 font-semibold text-forest underline"><Icon name="shopping" className="size-4" />Shopping list</Link>
                </div>
                <Week days={data.days} today={today} onOpen={setOpenId} />
              </>
            )}
          </Loaded>
        )}
      </div>
      {meal && <MealDialog plan={plan} meal={meal} today={today} onClose={() => setOpenId(null)} onChanged={request.reload} />}
    </>
  );
}
