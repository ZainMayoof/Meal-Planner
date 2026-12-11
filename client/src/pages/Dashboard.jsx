import {useEffect, useState} from 'react';
import {Link} from 'react-router';
import {api, asset} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Badge, Loaded, PageHead, Progress, useAction, useToast} from '../components/ui.jsx';
import {bhd, capitalise, expiryText, firstName, greeting, longDate, plural} from '../format.js';
import {useApi} from '../hooks.js';

// Minutes, ingredients and macros come from each recipe.
function useRecipes(meals) {
  const key = [...new Set(meals.map(meal => meal.recipeId))].join(',');
  const [recipes, setRecipes] = useState({});
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    Promise.all(key.split(',').map(id => api(`/recipes/${id}`, {signal: controller.signal}).catch(() => null)))
      .then(list => {
        if (!controller.signal.aborted) setRecipes(Object.fromEntries(list.filter(Boolean).map(recipe => [recipe.id, recipe])));
      });
    return () => controller.abort();
  }, [key]);
  return recipes;
}

const STATUS = {cooked: ['Cooked', 'check', 'solid'], skipped: ['Skipped', 'skip', 'neutral']};

function MealCard({meal, recipe, busy, onChange}) {
  const done = meal.status !== 'planned';
  const [statusLabel, statusIcon, statusTone] = STATUS[meal.status] ?? [];
  return (
    <article className="relative mt-[72px] flex flex-col rounded-3xl border border-line bg-mint p-5 pt-0">
      <Link to={`/recipes/${meal.recipeId}`} tabIndex={-1} aria-hidden="true" className="mx-auto -mt-[72px] block">
        <img src={asset(meal.imageUrl, 360)} alt="" width="160" height="160"
          className={`plate size-40 border-[5px] transition-[filter,opacity] duration-300 ${done ? 'opacity-70 grayscale-[35%]' : ''}`} />
      </Link>
      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-forest-soft">{capitalise(meal.slot)}</p>
        {done && <Badge tone={statusTone} icon={statusIcon}>{statusLabel}</Badge>}
      </div>
      <h3 className="font-display mt-0.5 text-[21px] leading-tight font-semibold tracking-[-0.02em]">
        <Link to={`/recipes/${meal.recipeId}`} className={`hover:underline ${meal.status === 'skipped' ? 'line-through decoration-2' : ''}`}>{meal.title}</Link>
      </h3>
      <p className="num mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
        {recipe && <span className="inline-flex items-center gap-1"><Icon name="clock" className="size-4" />{recipe.estimatedMinutes} min</span>}
        <span className="inline-flex items-center gap-1"><Icon name="flame" className="size-4" />{Math.round(meal.kcalPerServing)} kcal</span>
        <span className="inline-flex items-center gap-1"><Icon name="user" className="size-4" />{plural(meal.servings, 'serving')}</span>
      </p>
      <p className="mt-2 mb-4 line-clamp-2 flex-1 text-[13px] text-muted">{recipe?.ingredients.slice(0, 4).map(line => line.name).join(', ')}</p>
      {done ? (
        <button type="button" className="btn" disabled={busy} onClick={() => onChange(meal, 'reset')}>
          <Icon name="undo" className="size-4" />Undo {meal.status === 'cooked' ? 'cooked' : 'skip'}
        </button>
      ) : (
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary flex-1" disabled={busy} onClick={() => onChange(meal, 'cook')}>
            <Icon name="check" className="size-4" strokeWidth={2.2} />Mark cooked
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => onChange(meal, 'skip')}>Skip</button>
        </div>
      )}
    </article>
  );
}

const MACROS = [['Protein', 'proteinG', 4, 'bg-[#5f9a63]'], ['Carbs', 'carbsG', 4, 'bg-[#6487d8]'], ['Fat', 'fatG', 9, 'bg-[#e2c84a]']];

function Nutrition({nutrition, meals, recipes}) {
  const counted = meals.filter(meal => meal.status !== 'skipped');
  const eaten = counted.map(meal => recipes[meal.recipeId]?.nutrition.perServing).filter(Boolean);
  const complete = eaten.length === counted.length;
  const rows = MACROS.map(([name, key, kcalPerGram, colour]) => {
    const total = eaten.reduce((sum, item) => sum + (item[key] ?? 0), 0);
    return {name, colour, grams: Math.round(total), kcal: total * kcalPerGram};
  });
  const energy = rows.reduce((sum, row) => sum + row.kcal, 0);
  return (
    <section className="surface mt-5 grid gap-5 p-5 md:grid-cols-[minmax(0,260px)_1fr] md:gap-8 md:p-6" aria-labelledby="nutrition-title">
      <div>
        <h2 id="nutrition-title" className="font-display text-lg font-semibold">Today’s nutrition</h2>
        <p className="num mt-1 font-display text-[36px] leading-none font-bold tracking-[-0.02em]">
          {Math.round(nutrition.kcal).toLocaleString('en')}{" "}<small className="ml-1 font-sans text-[14px] font-medium tracking-normal text-muted">of {nutrition.targetKcal.toLocaleString('en')} kcal</small>
        </p>
        <div className="mt-3"><Progress label="Calories against your daily target" value={nutrition.pct} over={nutrition.pct > 110} /></div>
        <p className="mt-2 text-[13px] text-muted">{nutrition.pct}% of your target, one serving of each planned meal.</p>
      </div>
      {!complete ? <p className="self-center text-[14px] text-muted">Protein, carbs and fat appear once every recipe has loaded.</p> : (
        <div className="self-center">
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-mint" aria-hidden="true">
            {rows.map(row => <span key={row.name} className={row.colour} style={{flex: row.kcal || 0}} />)}
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3">
            {rows.map(row => (
              <div key={row.name}>
                <dt className="flex items-center gap-2 text-[13px] text-muted"><i className={`size-2.5 rounded-full ${row.colour}`} />{row.name}</dt>
                <dd className="num mt-0.5"><strong className="font-display text-xl">{row.grams} g</strong> <span className="text-[13px] text-muted">{energy ? Math.round(row.kcal / energy * 100) : 0}%</span></dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

function Getting({hasPlan}) {
  return (
    <section className="surface grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-8">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">{hasPlan ? 'Nothing is planned for today' : 'Let’s plan your week'}</h2>
        <ol className="mt-4 grid gap-3 text-[15px]">
          {[['fridge', 'Add what is in your fridge, with expiry dates.', '/fridge', 'Open the fridge'],
            ['planner', 'Plan the week. Food that expires soon is used first.', '/planner', 'Open the planner'],
            ['shopping', 'Buy only what is missing, with Talabat Mart links.', '/shopping', 'Open the list']].map(([icon, text, to, link], index) => (
            <li key={icon} className="flex items-start gap-3">
              <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-mint text-[13px] font-bold text-forest">{index + 1}</span>
              <span>{text} <Link to={to} className="font-semibold text-forest underline">{link}</Link></span>
            </li>
          ))}
        </ol>
      </div>
      <Link to="/planner" className="btn btn-primary h-12 px-6 text-[15px]"><Icon name="planner" className="size-5" />Plan this week</Link>
    </section>
  );
}

function Today({data, reload}) {
  const toast = useToast();
  const {run, busy} = useAction();
  const recipes = useRecipes(data.todaysMeals);
  const {expiringSoon, shoppingPreview, budget} = data;
  const left = data.todaysMeals.filter(meal => meal.status === 'planned').length;

  const change = (meal, action) => run(async () => {
    try {
      const result = await api(`/meal-plans/${data.planId}/meals/${meal.id}/${action}`, {method: 'POST', body: {}});
      const missing = result.unrestored?.length;
      toast(action === 'cook' ? 'Marked as cooked. Fridge updated.' : action === 'skip' ? 'Meal skipped.' : missing ? 'Undone. Some stock could not be put back.' : 'Undone.');
    } catch (error) {
      toast(error.message, 'error');
    }
    reload();
  });

  return (
    <>
      <PageHead title={`${greeting()}, ${firstName(data.user.name)}`} documentTitle="Today"
        actions={data.planId && <Link to="/planner" className="btn"><Icon name="planner" className="size-4" />Week plan</Link>}>
        {longDate(data.today)}. {data.todaysMeals.length === 0 ? 'No meals planned today.' : left === 0 ? 'All of today’s meals are done.' : `${plural(left, 'meal')} still to cook today.`}
      </PageHead>

      {data.todaysMeals.length === 0 ? <Getting hasPlan={data.planId !== null} /> : (
        <>
          <h2 className="sr-only">Today’s meals</h2>
          <div className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.todaysMeals.map(meal => <MealCard key={meal.id} meal={meal} recipe={recipes[meal.recipeId]} busy={busy} onChange={change} />)}
          </div>
          <Nutrition nutrition={data.nutritionToday} meals={data.todaysMeals} recipes={recipes} />
        </>
      )}

      <h2 className="font-display mt-10 mb-4 text-xl font-semibold tracking-[-0.01em]">In your kitchen</h2>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="panel flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Use soon</h3>
            <Link to="/fridge" className="text-[13px] font-semibold text-forest underline">Fridge</Link>
          </div>
          {expiringSoon.length === 0 ? <p className="mt-3 text-[14px] text-muted">Nothing expires in the next 3 days.</p> : (
            <ul className="surface mt-3 divide-y divide-line px-3.5">
              {expiringSoon.map(lot => (
                <li key={lot.id} className="flex items-center justify-between gap-2 py-2.5 text-[14px]">
                  <span className="min-w-0 truncate">{lot.name}</span>
                  <Badge tone={lot.daysToExpiry < 0 ? 'danger' : lot.daysToExpiry <= 1 ? 'warn' : 'ok'}>{expiryText(lot.daysToExpiry)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Shopping list</h3>
            <Link to="/shopping" className="text-[13px] font-semibold text-forest underline">View all</Link>
          </div>
          {shoppingPreview.totalCount === 0 ? <p className="mt-3 text-[14px] text-muted">Nothing to buy.</p> : (
            <>
              <div className="mt-3 flex items-baseline justify-between text-[13px] text-muted">
                <span><strong className="num font-display text-xl text-ink">{shoppingPreview.toBuyCount}</strong> still to buy</span>
                <span className="num">{shoppingPreview.totalCount - shoppingPreview.toBuyCount} of {shoppingPreview.totalCount} bought</span>
              </div>
              <div className="mt-2"><Progress label="Shopping list bought" value={(shoppingPreview.totalCount - shoppingPreview.toBuyCount) / shoppingPreview.totalCount * 100} className="h-1.5" /></div>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 text-[13px]">
                {shoppingPreview.items.map(item => (
                  <li key={item.ingredientId} className={`flex items-center gap-1.5 truncate border-b border-line py-1.5 ${item.purchased ? 'text-muted line-through' : ''}`}>
                    {item.purchased && <Icon name="check" className="size-3.5 shrink-0 text-forest" strokeWidth={2.4} />}<span className="truncate">{item.name}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="panel flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Weekly budget</h3>
            <Link to="/budget" className="text-[13px] font-semibold text-forest underline">Details</Link>
          </div>
          {!budget ? <p className="mt-3 text-[14px] text-muted">Plan a week to see its cost.</p> : (
            <>
              <p className="num mt-3 font-display text-[28px] leading-tight font-bold tracking-[-0.02em] text-forest">
                {bhd(budget.estimatedCostBhd)}{" "}<small className="ml-1 font-sans text-[13px] font-medium tracking-normal text-muted">of {bhd(budget.weeklyBudgetBhd)}</small>
              </p>
              <div className="my-3"><Progress label="Estimated cost against budget" over={budget.overBudget} value={budget.estimatedCostBhd / budget.weeklyBudgetBhd * 100} /></div>
              <p className="text-[13px] text-muted">{budget.overBudget ? `Over by ${bhd(budget.overByBhd)}. ` : `${bhd(Math.max(0, budget.weeklyBudgetBhd - budget.estimatedCostBhd))} to spare. `}Estimated from Talabat Mart prices.</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <div className="skeleton mb-8 h-16 max-w-md" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map(index => <div key={index} className="skeleton mt-[72px] h-72 rounded-3xl" />)}
      </div>
    </div>
  );
}

export function Dashboard() {
  const request = useApi('/dashboard', {keep: true});
  return <Loaded request={request} fallback={<DashboardSkeleton />}>{data => <Today data={data} reload={request.reload} />}</Loaded>;
}

