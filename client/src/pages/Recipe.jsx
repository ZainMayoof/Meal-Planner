import {Link, useParams, useSearchParams} from 'react-router';
import {asset} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Badge, Callout, Loaded, PageHead} from '../components/ui.jsx';
import {bhd, grams} from '../format.js';
import {useApi} from '../hooks.js';

const STATUS = {available: ['ok', 'In fridge'], partial: ['warn', 'Partly'], missing: ['danger', 'Missing']};

export function Recipe() {
  const {recipeId} = useParams();
  const [params, setParams] = useSearchParams();
  const servings = Number(params.get('servings')) || 2;
  const id = encodeURIComponent(recipeId);
  const request = useApi(`/recipes/${id}?servings=${servings}`, {keep: true});
  const {signedIn} = useAuth();
  // Comparing with the fridge needs an account; guests see the recipe only.
  const match = useApi(signedIn ? `/recipes/${id}/match?servings=${servings}` : null);
  const lines = new Map(match.data?.ingredients.map(line => [line.ingredientId, line]));

  return (
    <Loaded request={request}>
      {recipe => (
        <article>
          <p><Link to="/recipes" className="text-sm underline">All recipes</Link></p>
          <PageHead title={recipe.title}>
            {recipe.estimatedMinutes} minutes. {recipe.servingDescription}.
          </PageHead>
          <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
            <div className="grid content-start gap-4">
              <img src={asset(recipe.imageUrl)} alt={recipe.title} className="h-64 w-full rounded-2xl object-cover" />
              <section className="panel">
                <h2 className="mb-2 font-bold">A serving</h2>
                <dl className="grid grid-cols-2 gap-1 text-sm">
                  {[['Energy', 'kcal', 'kcal'], ['Protein', 'proteinG', 'g'], ['Carbs', 'carbsG', 'g'], ['Fat', 'fatG', 'g'], ['Fibre', 'fiberG', 'g']].map(([name, key, unit]) => (
                    <div key={key} className="contents">
                      <dt className="text-muted">{name}</dt>
                      <dd className="text-right font-bold">{Math.round(recipe.nutrition.perServing?.[key] ?? 0)} {unit}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-sm">{bhd(recipe.cost.totalBhd)} for {recipe.servings} servings (estimate)</p>
                {recipe.allergens.length > 0 && <p className="mt-2 text-sm">Contains: {recipe.allergens.join(', ')}</p>}
              </section>
            </div>
            <div className="grid content-start gap-4">
              <section className="panel">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                  <h2 className="font-bold">Ingredients</h2>
                  <label className="label">
                    Servings
                    <select className="input" value={servings} onChange={event => setParams({servings: event.target.value}, {replace: true})}>
                      {Array.from({length: 12}, (_, index) => index + 1).map(count => <option key={count}>{count}</option>)}
                    </select>
                  </label>
                </div>
                {match.data && <p className="mb-3 text-sm text-muted">Your fridge covers {match.data.summary.coveragePct}% of the ingredients.</p>}
                {match.error && <div className="mb-3"><Callout tone="warn">The fridge check is not available: {match.error.message}</Callout></div>}
                {!signedIn && <p className="mb-3 text-sm text-muted"><Link to="/sign-in" className="underline">Sign in</Link> to compare this recipe with your fridge.</p>}
                <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                  {recipe.ingredients.map(line => {
                    const found = lines.get(line.ingredientId);
                    return (
                      <li key={line.ingredientId} className="flex flex-wrap items-center gap-2 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p>{line.name} <span className="text-muted">{grams(line.grams)}</span></p>
                          {found?.substitutions?.length > 0 && (
                            <p className="text-xs text-muted">Or use {found.substitutions.map(item => `${item.name ?? item.ingredientId}${item.ratio !== 1 ? ` (${grams(line.grams * item.ratio)})` : ''}`).join(', ')}</p>
                          )}
                        </div>
                        {found && <Badge tone={STATUS[found.status][0]}>{STATUS[found.status][1]}</Badge>}
                        {found?.expiringSoon && <Badge tone="warn">Use soon</Badge>}
                        {line.talabatUrl && found?.status !== 'available' && <a href={line.talabatUrl} target="_blank" rel="noopener noreferrer" className="btn btn-danger btn-small">Talabat</a>}
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section className="panel">
                <h2 className="mb-3 font-bold">Method</h2>
                <ol className="grid max-w-prose list-decimal gap-2 pl-5">{recipe.instructions.map((step, index) => <li key={index}>{step}</li>)}</ol>
                {!recipe.kitchenTested && <p className="mt-3 text-xs text-muted">This recipe has not been kitchen tested.</p>}
                <p className="mt-2 text-xs text-muted">Idea from <a href={recipe.source.url} target="_blank" rel="noopener noreferrer" className="underline">{recipe.source.title}</a></p>
              </section>
            </div>
          </div>
        </article>
      )}
    </Loaded>
  );
}
