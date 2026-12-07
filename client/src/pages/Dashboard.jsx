import {useEffect, useState} from 'react';
import {Link} from 'react-router';
import {api, asset} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Badge, Loaded, NoPlan, Progress, useAction, useToast} from '../components/ui.jsx';
import {bhd, capitalise, expiryText, shortDate} from '../format.js';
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

function MealCard({meal, recipe, busy, onChange}) {
  const done = meal.status !== 'planned';
  return (
    <article className="mt-16 flex flex-col rounded-3xl border border-line bg-[#eef5e9] p-4">
      <img src={asset(meal.imageUrl)} alt="" className={`mx-auto -mt-20 size-44 rounded-full border-4 border-white object-cover shadow-md ${done ? 'opacity-60' : ''}`} />
      <p className="mt-4 text-xs font-bold text-forest-soft">{capitalise(meal.slot)}</p>
      <h3 className="text-xl font-bold tracking-tight">
        <Link to={`/recipes/${meal.recipeId}`} className="hover:underline">{meal.title}</Link>
      </h3>
      <p className="mt-1 text-xs text-muted">{recipe ? `${recipe.estimatedMinutes} min, ` : ''}{Math.round(meal.kcalPerServing)} kcal a serving</p>
      <p className="mt-2 mb-3 flex-1 text-xs text-muted">{recipe?.ingredients.slice(0, 3).map(line => line.name).join(', ')}</p>
      {done ? (
        <button type="button" className="btn" disabled={busy} onClick={() => onChange(meal, 'reset')}>
          Undo {meal.status === 'cooked' ? 'cooked' : 'skip'}
        </button>
      ) : (
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary flex-1" disabled={busy} onClick={() => onChange(meal, 'cook')}>
            <Icon name="check" className="size-4" />Mark cooked
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => onChange(meal, 'skip')}>Skip</button>
        </div>
      )}
    </article>
  );
}

const MACROS = [['Protein', 'proteinG', 4, 'bg-[#66a36b]'], ['Carbs', 'carbsG', 4, 'bg-[#5b7ee5]'], ['Fat', 'fatG', 9, 'bg-[#e8d654]']];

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
    <section className="mt-4 rounded-2xl border border-line bg-white p-5" aria-labelledby="nutrition-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="nutrition-title" className="font-bold">Daily nutrition</h2>
          <p className="text-xs text-muted">Planned meals, one serving each. {nutrition.pct}% of your {nutrition.targetKcal} kcal target.</p>
        </div>
        <p className="text-3xl font-bold">{Math.round(nutrition.kcal).toLocaleString('en')} <small className="text-xs font-normal text-muted">kcal</small></p>
      </div>
      {!complete ? <p className="mt-3 text-sm text-muted">Protein, carbs and fat show once every recipe has loaded. Reload the page if they do not.</p> : (
        <>
          <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-mint" aria-hidden="true">
            {rows.map(row => <span key={row.name} className={row.colour} style={{flex: row.kcal || 0}} />)}
          </div>
          <dl className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-3">
            {rows.map(row => (
              <div key={row.name} className="flex items-center justify-between gap-2 text-xs text-muted">
                <dt className="flex items-center gap-2"><i className={`size-2 rounded-sm ${row.colour}`} />{row.name}</dt>
                <dd><strong className="text-base text-ink">{row.grams} g</strong> {energy ? Math.round(row.kcal / energy * 100) : 0}%</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

function Today({data, reload}) {
  const toast = useToast();
  const {run, busy} = useAction();
  const recipes = useRecipes(data.todaysMeals);
  const {expiringSoon, shoppingPreview, budget} = data;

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
      <p className="mt-2 text-muted">Hello {data.user.name}. {shortDate(data.today)}.</p>
      <h1 className="mt-1 mb-2 text-lg font-bold">Today’s meals</h1>
      {data.planId === null && <NoPlan />}
      {data.planId !== null && data.todaysMeals.length === 0 && <p className="text-muted">Nothing is planned for today.</p>}
      {data.todaysMeals.length > 0 && (
        <>
          <div className="grid gap-4 pt-4 lg:grid-cols-3">
            {data.todaysMeals.map(meal => <MealCard key={meal.id} meal={meal} recipe={recipes[meal.recipeId]} busy={busy} onChange={change} />)}
          </div>
          <Nutrition nutrition={data.nutritionToday} meals={data.todaysMeals} recipes={recipes} />
        </>
      )}

      <h2 className="mt-6 mb-3 font-bold">Kitchen essentials</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel">
          <h3 className="font-bold">Expiring soon</h3>
          {expiringSoon.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing expires in the next 3 days.</p> : (
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white px-3">
              {expiringSoon.map(lot => (
                <li key={lot.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  {lot.name}<Badge tone={lot.daysToExpiry <= 1 ? 'warn' : 'ok'}>{expiryText(lot.daysToExpiry)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">Shopping list</h3>
            <Link to="/shopping" className="text-sm underline">View all</Link>
          </div>
          {shoppingPreview.totalCount === 0 ? <p className="mt-2 text-sm text-muted">Nothing to buy.</p> : (
            <>
              <ul className="mt-2 grid grid-cols-2 gap-x-4 text-xs">
                {shoppingPreview.items.map(item => (
                  <li key={item.ingredientId} className={`border-b border-line py-2 ${item.purchased ? 'text-muted line-through' : ''}`}>{item.name}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">{shoppingPreview.toBuyCount} of {shoppingPreview.totalCount} still to buy</p>
            </>
          )}
        </section>
        <section className="panel">
          <h3 className="font-bold"><Link to="/budget" className="hover:underline">Weekly budget</Link></h3>
          {!budget ? <p className="mt-2 text-sm text-muted">Plan a week to see its cost.</p> : (
            <>
              <p className="mt-3 text-3xl font-bold text-forest">{bhd(budget.estimatedCostBhd)} <small className="text-sm font-normal text-muted">of {bhd(budget.weeklyBudgetBhd)}</small></p>
              <div className="my-3"><Progress label="Estimated cost against budget" over={budget.overBudget} value={budget.estimatedCostBhd / budget.weeklyBudgetBhd * 100} /></div>
              <p className="text-xs text-muted">{budget.overBudget ? `Over by ${bhd(budget.overByBhd)}. ` : ''}Estimated groceries.</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}

export function Dashboard() {
  const request = useApi('/dashboard', {keep: true});
  return <Loaded request={request}>{data => <Today data={data} reload={request.reload} />}</Loaded>;
}
