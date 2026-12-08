import {Link, useSearchParams} from 'react-router';
import {asset} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Callout, Empty, Loaded, PageHead} from '../components/ui.jsx';
import {ALLERGENS, bhd, capitalise, SLOTS} from '../format.js';
import {useApi} from '../hooks.js';

const PAGE_SIZE = 12;
const FILTER_NAMES = {q: 'search text', meal: 'meal', diet: 'diet', maxMinutes: 'time limit'};

export function Recipes() {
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
      <PageHead title="Recipes" />
      <form className="panel mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={event => event.preventDefault()} role="search">
        <label className="label">
          Search
          <input className="input" type="search" maxLength={60} placeholder="Title or ingredient" value={params.get('q') ?? ''} onChange={event => set('q', event.target.value)} />
        </label>
        {select('meal', 'Meal', [['', 'Any meal'], ...SLOTS.map(slot => [slot, capitalise(slot)])])}
        {select('diet', 'Diet', [['', 'Any diet'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan']])}
        {select('maxMinutes', 'Time', [['', 'Any time'], ['15', '15 minutes or less'], ['30', '30 minutes or less'], ['45', '45 minutes or less']])}
        {select('sort', 'Sort by', [['', 'Name'], ['minutes', 'Quickest'], ['cost', 'Cheapest'], ['kcal', 'Fewest calories']])}
        <details className="text-sm sm:col-span-2 lg:col-span-4">
          <summary className="font-bold text-muted">Leave out allergens{excluded.length > 0 && ` (${excluded.length})`}</summary>
          <fieldset className="mt-2 flex flex-wrap gap-3">
            {ALLERGENS.map(tag => (
              <label key={tag} className="flex items-center gap-1.5">
                <input type="checkbox" className="accent-forest" checked={excluded.includes(tag)}
                  onChange={event => set('excludeAllergens', (event.target.checked ? [...excluded, tag] : excluded.filter(item => item !== tag)).join(','))} />
                {tag}
              </label>
            ))}
          </fieldset>
        </details>
        {signedIn && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-forest" checked={params.get('usePreferences') === 'true'} onChange={event => set('usePreferences', event.target.checked ? 'true' : '')} />
            Use my preferences
          </label>
        )}
      </form>

      <Loaded request={request}>
        {({items, total, suggestion}) => (
          <>
            {items.length === 0 ? (
              <Empty>
                <p>{suggestion?.message ?? 'No recipes found.'}</p>
                {suggestion?.relaxations?.filter(item => params.has(item.removeFilter)).map(item => (
                  <button key={item.removeFilter} type="button" className="btn btn-small mt-3 mr-2" onClick={() => set(item.removeFilter, '')}>
                    Remove {FILTER_NAMES[item.removeFilter] ?? item.removeFilter} ({item.resultCount} {item.resultCount === 1 ? 'recipe' : 'recipes'})
                  </button>
                ))}
              </Empty>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map(recipe => (
                  <li key={recipe.id} className="overflow-hidden rounded-2xl border border-line bg-white">
                    <Link to={`/recipes/${recipe.id}`} className="group block">
                      <img src={asset(recipe.imageUrl)} alt="" loading="lazy" className="h-44 w-full object-cover" />
                      <div className="p-4">
                        <h2 className="font-bold group-hover:underline">{recipe.title}</h2>
                        <p className="mt-1 text-xs text-muted">{recipe.estimatedMinutes} min, {Math.round(recipe.kcalPerServing)} kcal, {Math.round(recipe.proteinGPerServing)} g protein</p>
                        <p className="mt-1 text-xs text-muted">{bhd(recipe.costPerServingBhd)} a serving (estimate)</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {total > PAGE_SIZE && (
              <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-3">
                <button type="button" className="btn btn-small" disabled={page <= 1} onClick={() => set('page', page > 2 ? String(page - 1) : '')}>Previous</button>
                <span className="text-sm text-muted">Page {page} of {Math.ceil(total / PAGE_SIZE)}</span>
                <button type="button" className="btn btn-small" disabled={page * PAGE_SIZE >= total} onClick={() => set('page', String(page + 1))}>Next</button>
              </nav>
            )}
            {signedIn && params.get('usePreferences') === 'true' && <div className="mt-4"><Callout>Showing recipes that fit your saved diet and allergies.</Callout></div>}
          </>
        )}
      </Loaded>
    </>
  );
}
