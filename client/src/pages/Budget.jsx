import {useState} from 'react';
import {api} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Callout, Empty, FormError, Loaded, Metric, Modal, NoPlan, PageHead, Progress, useAction, useToast} from '../components/ui.jsx';
import {WeekPicker} from '../components/WeekPicker.jsx';
import {bhd, capitalise, shortDate, todayDate, weekdayName, weekStartOf} from '../format.js';
import {useApi} from '../hooks.js';

function EditBudget({current, onClose, onSaved}) {
  const {run, busy, error} = useAction();
  const [value, setValue] = useState(current);
  const save = async event => {
    event.preventDefault();
    if (await run(() => api('/me/preferences', {method: 'PATCH', body: {weeklyBudgetBhd: Number(value)}}))) onSaved();
  };
  return (
    <Modal title="Weekly budget" onClose={onClose}>
      <form className="grid gap-4" onSubmit={save}>
        <label className="label">Budget in BD
          <input className="input num" type="number" inputMode="decimal" required min="0.001" max="10000" step="any" value={value} onChange={event => setValue(event.target.value)} />
          <span className="hint">Your next plan aims to stay under this.</span>
        </label>
        <FormError error={error} />
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1" disabled={busy}>Save budget</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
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
      <PageHead title="Weekly budget" documentTitle="Budget" actions={
        <>
          <WeekPicker weekStart={weekStart} onChange={value => { setError(null); setWeekStart(value); }} />
          {budget && <button type="button" className="btn btn-primary h-[42px]" onClick={() => setEditing(true)}><Icon name="edit" className="size-4" />Edit budget</button>}
        </>
      }>
        What this week’s groceries should cost, from Talabat Mart listing prices.
      </PageHead>
      {request.error?.code === 'NOT_FOUND' ? <NoPlan>Plan the week to see what it will cost.</NoPlan> : (
        <Loaded request={{...request, data: budget}} fallback={<div role="status" aria-label="Loading" className="grid gap-4"><div className="skeleton h-44" /><div className="skeleton h-64" /></div>}>
          {data => {
            const pct = data.estimatedCostBhd / data.weeklyBudgetBhd * 100;
            const maxShare = Math.max(...data.byCategory.map(row => row.share), 0.01);
            return (
              <div className="grid gap-5">
                <FormError error={error} />
                {data.overBudget && <Callout tone="warn">This week is estimated <strong>{bhd(data.overByBhd)}</strong> over budget. The swaps below can bring it down.</Callout>}

                <section className="surface grid gap-6 p-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] md:p-6" aria-label="Budget summary">
                  <div>
                    <h2 className="text-[14px] font-semibold text-muted">Estimated for the week</h2>
                    <Metric value={bhd(data.estimatedCostBhd)} unit={`of ${bhd(data.weeklyBudgetBhd)}`} className={data.overBudget ? 'text-coral-deep' : ''} />
                    <div className="mt-3"><Progress label="Estimated cost against budget" over={data.overBudget} value={pct} className="h-3" /></div>
                    <p className="num mt-2 text-[13px] text-muted">{Math.round(pct)}% of your budget</p>
                  </div>
                  <div className="md:border-l md:border-line md:pl-6">
                    <h2 className="text-[14px] font-semibold text-muted">Bought so far</h2>
                    <Metric value={bhd(data.spentBhd)} />
                    <p className="num mt-1 text-[13px] text-muted">{bhd(data.remainingBhd)} of the budget left</p>
                  </div>
                  <div className="md:border-l md:border-line md:pl-6">
                    <h2 className="text-[14px] font-semibold text-muted">Left after buying everything</h2>
                    <Metric value={bhd(data.projectedRemainingBhd)} className={data.projectedRemainingBhd < 0 ? 'text-coral-deep' : ''} />
                  </div>
                </section>

                <div className={`grid gap-5 lg:items-start ${data.overBudget ? 'lg:grid-cols-2' : 'lg:max-w-[720px]'}`}>
                  {data.byCategory.length > 0 && (
                    <section className="panel" aria-labelledby="by-category">
                      <h2 id="by-category" className="font-display text-lg font-semibold">Where the money goes</h2>
                      <ul className="mt-4 grid gap-3.5">
                        {data.byCategory.map(row => (
                          <li key={row.category}>
                            <div className="num flex items-baseline justify-between gap-2 text-[14px]">
                              <span className="font-medium">{row.category}</span>
                              <span><strong>{bhd(row.estCostBhd)}</strong> <span className="text-muted">{Math.round(row.share * 100)}%</span></span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mint-deep" aria-hidden="true">
                              <div className="h-full rounded-full bg-forest-soft" style={{width: `${row.share / maxShare * 100}%`}} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {data.overBudget && (
                    <section className="panel" aria-labelledby="swaps">
                      <h2 id="swaps" className="font-display text-lg font-semibold">Cheaper swaps</h2>
                      {!data.cheaperAlternatives?.length ? <p className="mt-2 text-[14px] text-muted">No single swap would lower the cost.</p> : (
                        <ul className="surface mt-4 divide-y divide-line">
                          {data.cheaperAlternatives.map(option => (
                            <li key={option.mealId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                              <div className="min-w-0 flex-1">
                                <p className="font-medium">{option.alternativeTitle}</p>
                                <p className="text-[13px] text-muted">instead of {option.currentTitle}, {capitalise(option.slot)} on {weekdayName(option.date)} {shortDate(option.date)}</p>
                              </div>
                              <span className="num text-[13px] font-semibold text-forest">Saves {bhd(option.savingBhd)}</span>
                              <button type="button" className="btn btn-small" disabled={busy} onClick={() => swap(option)}>Swap</button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                  {!data.overBudget && data.byCategory.length === 0 && <Empty icon="check" title="Nothing to buy">Your fridge covers this week.</Empty>}
                </div>
                <p className="text-[13px] text-muted">{data.note}</p>
              </div>
            );
          }}
        </Loaded>
      )}
      {editing && budget && <EditBudget current={budget.weeklyBudgetBhd} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); toast('Weekly budget updated.'); request.reload(); }} />}
    </>
  );
}
