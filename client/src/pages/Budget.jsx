import {useState} from 'react';
import {api} from '../api.js';
import {Callout, Empty, FormError, Loaded, Metric, Modal, NoPlan, PageHead, Progress, useAction, useToast} from '../components/ui.jsx';
import {WeekPicker} from '../components/WeekPicker.jsx';
import {bhd, capitalise, shortDate, todayDate, weekStartOf} from '../format.js';
import {useApi} from '../hooks.js';

function EditBudget({current, onClose, onSaved}) {
  const {run, busy, error} = useAction();
  const [value, setValue] = useState(current);
  const save = async event => {
    event.preventDefault();
    if (await run(() => api('/me/preferences', {method: 'PATCH', body: {weeklyBudgetBhd: Number(value)}}))) onSaved();
  };
  return (
    <Modal title="Set weekly budget" onClose={onClose}>
      <form className="grid gap-3" onSubmit={save}>
        <label className="label">Budget in BD<input className="input" type="number" required min="0.001" step="any" value={value} onChange={event => setValue(event.target.value)} /></label>
        <FormError error={error} />
        <button type="submit" className="btn btn-primary" disabled={busy}>Save budget</button>
      </form>
    </Modal>
  );
}

export function Budget() {
  const [weekStart, setWeekStart] = useState(() => weekStartOf(todayDate()));
  const request = useApi(`/budget?weekStart=${weekStart}`, {keep: true});
  const budget = request.data?.weekStart === weekStart ? request.data : null;
  const toast = useToast();
  const {run, busy, error, setError} = useAction();
  const [editing, setEditing] = useState(false);

  const swap = async option => {
    const done = await run(async () => {
      const plan = await api(`/meal-plans/week/${weekStart}`);
      if (plan.meals.find(meal => meal.id === option.mealId)?.title !== option.currentTitle) {
        throw new Error('That meal has changed since these swaps were worked out. Choose again.');
      }
      await api(`/meal-plans/${plan.id}/meals/${option.mealId}`, {method: 'PATCH', body: {recipeId: option.alternativeRecipeId, revision: plan.revision}});
    });
    if (done) toast('Meal swapped.');
    request.reload();
  };

  return (
    <>
      <PageHead title="Weekly budget" actions={
        <>
          <WeekPicker weekStart={weekStart} onChange={value => { setError(null); setWeekStart(value); }} />
          {budget && <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>Edit budget</button>}
        </>
      } />
      {request.error?.code === 'NOT_FOUND' ? <NoPlan /> : (
        <Loaded request={{...request, data: budget}}>
          {data => (
            <div className="grid gap-4">
              <FormError error={error} />
              {data.overBudget && <Callout tone="warn">This week is estimated {bhd(data.overByBhd)} over budget.</Callout>}
              <div className="grid gap-4 md:grid-cols-3">
                <section className="panel">
                  <h2 className="mb-2 font-bold">Estimated cost</h2>
                  <Metric value={bhd(data.estimatedCostBhd)} unit={`of ${bhd(data.weeklyBudgetBhd)}`} />
                  <div className="mt-3"><Progress label="Estimated cost against budget" over={data.overBudget} value={data.estimatedCostBhd / data.weeklyBudgetBhd * 100} /></div>
                </section>
                <section className="panel"><h2 className="mb-2 font-bold">Bought so far</h2><Metric value={bhd(data.spentBhd)} /><p className="mt-2 text-sm text-muted">{bhd(data.remainingBhd)} of the budget left.</p></section>
                <section className="panel"><h2 className="mb-2 font-bold">After buying everything</h2><Metric value={bhd(data.projectedRemainingBhd)} /><p className="mt-2 text-sm text-muted">left over</p></section>
              </div>
              {data.byCategory.length > 0 && (
                <section className="panel">
                  <h2 className="mb-3 font-bold">Cost by category</h2>
                  <div className="overflow-x-auto rounded-2xl border border-line bg-white">
                    <table className="w-full text-left">
                      <thead className="bg-panel text-xs text-muted"><tr><th className="px-4 py-3">Category</th><th className="px-4 py-3">Estimate</th><th className="px-4 py-3">Share</th></tr></thead>
                      <tbody className="divide-y divide-line">
                        {data.byCategory.map(row => (
                          <tr key={row.category}><td className="px-4 py-3">{row.category}</td><td className="px-4 py-3">{bhd(row.estCostBhd)}</td><td className="px-4 py-3">{Math.round(row.share * 100)}%</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              {data.overBudget && (
                <section className="panel">
                  <h2 className="mb-3 font-bold">Cheaper swaps</h2>
                  {!data.cheaperAlternatives?.length ? <Empty>No single swap would lower the cost.</Empty> : (
                    <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
                      {data.cheaperAlternatives.map(option => (
                        <li key={option.mealId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p><strong>{option.alternativeTitle}</strong> instead of {option.currentTitle}</p>
                            <p className="text-xs text-muted">{capitalise(option.slot)}, {shortDate(option.date)}. Saves about {bhd(option.savingBhd)}.</p>
                          </div>
                          <button type="button" className="btn btn-small" disabled={busy} onClick={() => swap(option)}>Swap</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
              <p className="text-xs text-muted">{data.note}</p>
            </div>
          )}
        </Loaded>
      )}
      {editing && budget && <EditBudget current={budget.weeklyBudgetBhd} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); toast('Weekly budget updated.'); request.reload(); }} />}
    </>
  );
}
