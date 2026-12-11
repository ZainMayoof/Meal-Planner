import {Link, useParams, useSearchParams} from 'react-router';
import {asset} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Icon} from '../components/Icons.jsx';
import {Badge, Callout, Loaded, PageHead} from '../components/ui.jsx';
import {bhd, capitalise, grams} from '../format.js';
import {useApi, usePageTitle} from '../hooks.js';

const STATUS = {available: ['ok', 'In fridge'], partial: ['warn', 'Partly'], missing: ['danger', 'Missing']};
const NUTRIENTS = [['Energy', 'kcal', 'kcal'], ['Protein', 'proteinG', 'g'], ['Carbs', 'carbsG', 'g'], ['Fat', 'fatG', 'g'], ['Fibre', 'fiberG', 'g']];

const RecipeSkeleton = () => (
  <div role="status" aria-label="Loading" className="grid gap-6 lg:grid-cols-[340px_1fr]">
    <div className="skeleton aspect-square rounded-full" />
    <div className="grid gap-4"><div className="skeleton h-12 max-w-lg" /><div className="skeleton h-64" /></div>
  </div>
);

function Details({recipe, servings, setServings, match, signedIn}) {
  const lines = new Map(match.data?.ingredients.map(line => [line.ingredientId, line]));
  const diet = recipe.diet.vegan ? 'Vegan' : recipe.diet.vegetarian ? 'Vegetarian' : null;
  usePageTitle(recipe.title, `${recipe.title}: ${recipe.estimatedMinutes} minutes, ${Math.round(recipe.nutrition.perServing?.kcal ?? 0)} kcal a serving. Ingredients, method and estimated cost in Bahraini dinar.`);
  return (
    <article>
      <Link to="/recipes" className="mb-4 inline-flex items-center gap-1 text-[14px] font-semibold text-forest hover:underline"><Icon name="left" className="size-4" />All recipes</Link>
      <PageHead title={recipe.title}>
        {recipe.servingDescription}.
      </PageHead>

      <div className="grid gap-8 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <div className="relative mx-auto w-full max-w-[340px] rounded-[2rem] bg-mint p-6">
            <img src={asset(recipe.imageUrl)} alt={recipe.title} width="292" height="292" className="plate aspect-square w-full border-[6px]" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral" icon="clock">{recipe.estimatedMinutes} min</Badge>
            {recipe.eligibleMeals.map(meal => <Badge key={meal} tone="neutral">{capitalise(meal)}</Badge>)}
            {diet && <Badge icon="leaf">{diet}</Badge>}
          </div>
          <section className="panel" aria-labelledby="serving-title">
            <h2 id="serving-title" className="font-semibold">One serving</h2>
            <dl className="mt-3 grid grid-cols-5 gap-2 text-center">
              {NUTRIENTS.map(([name, key, unit]) => (
                <div key={key} className="flex flex-col-reverse rounded-xl bg-white px-1 py-2.5">
                  <dt className="mt-1 text-[11px] text-muted">{unit === 'kcal' ? 'Energy' : name}</dt>
                  <dd className="num font-display text-[18px] leading-none font-bold">{Math.round(recipe.nutrition.perServing?.[key] ?? 0)}<small className="ml-0.5 font-sans text-[11px] font-semibold text-muted">{unit}</small></dd>
                </div>
              ))}
            </dl>
            <p className="num mt-4 text-[14px]"><strong>{bhd(recipe.cost.totalBhd)}</strong> <span className="text-muted">for {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}, estimated</span></p>
            {recipe.allergens.length > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-[14px] text-amber"><Icon name="alert" className="mt-0.5 size-4 shrink-0" />Contains {recipe.allergens.join(', ')}</p>
            )}
          </section>
        </div>

        <div className="grid content-start gap-6">
          <section aria-labelledby="ingredients-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <h2 id="ingredients-title" className="font-display text-2xl font-semibold tracking-[-0.02em]">Ingredients</h2>
              <label className="flex items-center gap-2 text-[14px] font-semibold">
                Servings
                <select className="input h-10 w-20" value={servings} onChange={event => setServings(event.target.value)}>
                  {Array.from({length: 12}, (_, index) => index + 1).map(count => <option key={count}>{count}</option>)}
                </select>
              </label>
            </div>
            {match.data && (
              <div className="mb-3 flex items-center gap-3 rounded-xl bg-mint px-4 py-3 text-[14px]">
                <span className="num font-display text-xl font-bold text-forest">{match.data.summary.coveragePct}%</span>
                <span>of the ingredients are already in your fridge.</span>
              </div>
            )}
            {match.error && <div className="mb-3"><Callout tone="warn">The fridge check is not available: {match.error.message}</Callout></div>}
            {!signedIn && <p className="mb-3 text-[14px] text-muted"><Link to="/sign-in" className="font-semibold text-forest underline">Sign in</Link> to compare this recipe with your fridge.</p>}
            <ul className="surface divide-y divide-line">
              {recipe.ingredients.map(line => {
                const found = lines.get(line.ingredientId);
                return (
                  <li key={line.ingredientId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p><span className="font-medium">{line.name}</span> <span className="num text-muted">{grams(line.grams)}</span></p>
                      {line.preparation && <p className="text-[13px] text-muted">{line.preparation}</p>}
                      {found?.substitutions?.length > 0 && (
                        <p className="text-[13px] text-forest-soft">Or use {found.substitutions.map(item => `${item.name ?? item.ingredientId}${item.ratio !== 1 ? ` (${grams(line.grams * item.ratio)})` : ''}`).join(', ')}</p>
                      )}
                    </div>
                    {found && <Badge tone={STATUS[found.status][0]}>{STATUS[found.status][1]}</Badge>}
                    {found?.expiringSoon && <Badge tone="warn">Use soon</Badge>}
                    {line.talabatUrl && found?.status !== 'available' && (
                      <a href={line.talabatUrl} target="_blank" rel="noopener noreferrer" className="btn-talabat">
                        Talabat<Icon name="external" className="size-3.5" /><span className="sr-only"> (buy {line.name}, opens in a new tab)</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section aria-labelledby="method-title">
            <h2 id="method-title" className="font-display mb-3 text-2xl font-semibold tracking-[-0.02em]">Method</h2>
            <ol className="grid max-w-[68ch] gap-4">
              {recipe.instructions.map((step, index) => (
                <li key={index} className="flex gap-3">
                  <span className="num mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-forest text-[13px] font-bold text-white">{index + 1}</span>
                  <p className="leading-relaxed">{step}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-[13px] text-muted">
              {!recipe.kitchenTested && 'Not yet kitchen tested. '}Recipe idea from <a href={recipe.source.url} target="_blank" rel="noopener noreferrer" className="underline">{recipe.source.title}</a>.
            </p>
          </section>
        </div>
      </div>
    </article>
  );
}

export function Recipe() {
  const {recipeId} = useParams();
  const [params, setParams] = useSearchParams();
  const servings = Number(params.get('servings')) || 2;
  const id = encodeURIComponent(recipeId);
  const request = useApi(`/recipes/${id}?servings=${servings}`, {keep: true});
  const {signedIn} = useAuth();
  // Comparing with the fridge needs an account; guests see the recipe only.
  const match = useApi(signedIn ? `/recipes/${id}/match?servings=${servings}` : null);

  return (
    <Loaded request={request} fallback={<RecipeSkeleton />}>
      {recipe => <Details recipe={recipe} servings={servings} match={match} signedIn={signedIn}
        setServings={value => setParams({servings: value}, {replace: true})} />}
    </Loaded>
  );
}
