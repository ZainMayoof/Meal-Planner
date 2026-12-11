import {Link, useSearchParams} from 'react-router';
import {asset} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Icon} from '../components/Icons.jsx';
import {Callout, Empty, Loaded, PageHead} from '../components/ui.jsx';
import {ALLERGENS, bhd, capitalise, SLOTS} from '../format.js';
import {useApi, usePageTitle} from '../hooks.js';

const PAGE_SIZE = 12;
const FILTER_NAMES = {q: 'search text', meal: 'meal', diet: 'diet', maxMinutes: 'time limit', excludeAllergens: 'allergen filter', usePreferences: 'your preferences'};
const ALLERGEN_NAMES = {egg: 'Egg', milk: 'Milk', wheat: 'Wheat', peanut: 'Peanut', 'tree-nut': 'Tree nuts', fish: 'Fish', soy: 'Soy', crustacean: 'Shellfish'};

function RecipeCard({recipe}) {
  const diet = recipe.diet.vegan ? 'Vegan' : recipe.diet.vegetarian ? 'Vegetarian' : null;
  return (
    <li className="group surface overflow-hidden transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-soft">
      <Link to={`/recipes/${recipe.id}`} className="block focus-visible:outline-offset-[-3px]">
        <div className="relative aspect-[4/3] overflow-hidden bg-mint">
          <img src={asset(recipe.imageUrl)} srcSet={`${asset(recipe.imageUrl, 360)} 360w, ${asset(recipe.imageUrl)} 720w`}
            sizes="(min-width: 1280px) 370px, (min-width: 640px) 45vw, 92vw" alt="" loading="lazy" width="400" height="300"
            className="size-full object-cover transition-transform duration-500 ease-(--ease-out-quint) group-hover:scale-[1.03]" />
          {diet && <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-paper/95 px-2.5 py-1 text-[12px] font-semibold text-forest"><Icon name="leaf" className="size-3.5" />{diet}</span>}
        </div>
        <div className="p-4">
          <p className="text-[12px] font-semibold text-forest-soft">{recipe.eligibleMeals.map(capitalise).join(' or ')}</p>
          <h2 className="font-display mt-0.5 text-[18px] leading-snug font-semibold tracking-[-0.01em] group-hover:underline">{recipe.title}</h2>
          <p className="num mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
            <span className="inline-flex items-center gap-1"><Icon name="clock" className="size-4" />{recipe.estimatedMinutes} min</span>
            <span className="inline-flex items-center gap-1"><Icon name="flame" className="size-4" />{Math.round(recipe.kcalPerServing)} kcal</span>
            <span className="inline-flex items-center gap-1"><Icon name="protein" className="size-4" />{Math.round(recipe.proteinGPerServing)} g protein</span>
          </p>
          <p className="num mt-3 border-t border-line pt-3 text-[13px]"><strong className="font-semibold">{bhd(recipe.costPerServingBhd)}</strong> <span className="text-muted">a serving, estimated</span></p>
        </div>
      </Link>
    </li>
  );
}

export function Recipes() {
  usePageTitle('Recipes', 'Browse 40 Cooked recipes for breakfast, lunch and dinner, with calories, protein and estimated cost per serving in Bahraini dinar.');
  const {signedIn} = useAuth();
  // Filters live in the address, so a search can be shared and survives going back.
  const [params, setParams] = useSearchParams();
  const set = (key, value) => setParams(current => {
    const next = new URLSearchParams(current);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    return next;
  }, {replace: true});

  const query = new URLSearchParams(params);
  query.set('limit', PAGE_SIZE);
  const request = useApi(`/recipes?${query}`, {keep: true});
  const excluded = (params.get('excludeAllergens') ?? '').split(',').filter(Boolean);
  const page = Number(params.get('page') ?? 1);
  const filtered = [...params.keys()].some(key => key !== 'page' && key !== 'sort');

  const select = (key, label, options) => (
    <label className="label">
      {label}
      <select className="input" value={params.get(key) ?? ''} onChange={event => set(key, event.target.value)}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <PageHead title="Recipes">
        Every recipe lists its calories, protein and an estimated cost from Talabat Mart prices.
      </PageHead>
      <form className="panel mb-6 grid gap-4" onSubmit={event => event.preventDefault()} role="search">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
          <label className="label sm:col-span-2 lg:col-span-1">
            Search
            <span className="relative">
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input className="input pl-9" type="search" maxLength={60} placeholder="Title or ingredient" value={params.get('q') ?? ''} onChange={event => set('q', event.target.value)} />
            </span>
          </label>
          {select('meal', 'Meal', [['', 'Any meal'], ...SLOTS.map(slot => [slot, capitalise(slot)])])}
          {select('diet', 'Diet', [['', 'Any diet'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan']])}
          {select('maxMinutes', 'Time', [['', 'Any time'], ['15', '15 min or less'], ['30', '30 min or less'], ['45', '45 min or less']])}
          {select('sort', 'Sort by', [['', 'Name'], ['minutes', 'Quickest'], ['cost', 'Cheapest'], ['kcal', 'Fewest calories']])}
        </div>
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Leave out allergens</legend>
          <span aria-hidden="true" className="mr-1 text-[13px] font-semibold">Leave out</span>
          {ALLERGENS.map(tag => (
            <label key={tag} className="chip h-8 px-3">
              <input type="checkbox" className="sr-only" checked={excluded.includes(tag)}
                onChange={event => set('excludeAllergens', (event.target.checked ? [...excluded, tag] : excluded.filter(item => item !== tag)).join(','))} />
              {excluded.includes(tag) && <Icon name="close" className="size-3.5" strokeWidth={2.4} />}{ALLERGEN_NAMES[tag]}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          {signedIn ? (
            <label className="flex items-center gap-2 text-[14px] font-medium">
              <input type="checkbox" className="size-4" checked={params.get('usePreferences') === 'true'} onChange={event => set('usePreferences', event.target.checked ? 'true' : '')} />
              Only recipes that fit my diet and allergies
            </label>
          ) : <p className="text-[14px] text-muted"><Link to="/sign-up" className="font-semibold text-forest underline">Create an account</Link> to plan these into your week.</p>}
          {filtered && <button type="button" className="btn btn-quiet btn-small" onClick={() => setParams({}, {replace: true})}>Clear filters</button>}
        </div>
      </form>

      <Loaded request={request} fallback={<ul role="status" aria-label="Loading" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({length: 6}, (_, index) => <li key={index} className="skeleton h-80 rounded-2xl" />)}</ul>}>
        {({items, total, suggestion}) => (
          <>
            <p className="num mb-3 text-[14px] text-muted" aria-live="polite">{total === 1 ? '1 recipe' : `${total} recipes`}</p>
            {items.length === 0 ? (
              <Empty icon="search" title={suggestion?.message ?? 'No recipes found'}
                action={suggestion?.relaxations?.filter(item => params.has(item.removeFilter) && item.resultCount > 0).map(item => (
                  <button key={item.removeFilter} type="button" className="btn btn-small" onClick={() => set(item.removeFilter, '')}>
                    Remove {FILTER_NAMES[item.removeFilter] ?? item.removeFilter} ({item.resultCount} {item.resultCount === 1 ? 'recipe' : 'recipes'})
                  </button>
                ))} />
            ) : (
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {items.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} />)}
              </ul>
            )}
            {total > PAGE_SIZE && (
              <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-3">
                <button type="button" className="btn btn-small" disabled={page <= 1} onClick={() => set('page', page > 2 ? String(page - 1) : '')}><Icon name="left" className="size-4" />Previous</button>
                <span className="num text-[14px] text-muted">Page {page} of {Math.ceil(total / PAGE_SIZE)}</span>
                <button type="button" className="btn btn-small" disabled={page * PAGE_SIZE >= total} onClick={() => set('page', String(page + 1))}>Next<Icon name="right" className="size-4" /></button>
              </nav>
            )}
            {signedIn && params.get('usePreferences') === 'true' && <div className="mt-4"><Callout>Showing recipes that fit your saved diet and allergies.</Callout></div>}
          </>
        )}
      </Loaded>
    </>
  );
}
