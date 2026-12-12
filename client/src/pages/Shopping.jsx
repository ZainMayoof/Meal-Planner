import {useState} from 'react';
import {Link} from 'react-router';
import {api} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Callout, Empty, FormError, Loaded, Metric, Modal, NoPlan, PageHead, Progress, useAction, useToast} from '../components/ui.jsx';
import {WeekPicker} from '../components/WeekPicker.jsx';
import {addDays, bhd, grams, todayDate, weekStartOf} from '../format.js';
import {useApi} from '../hooks.js';

// An id may not contain spaces, so "Meat & Fish" becomes "aisle-meat-fish".
const aisleId = category => `aisle-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

function CheckOff({item, onClose, onConfirm, busy, error}) {
  const [addToInventory, setAdd] = useState(true);
  const [expiryDate, setExpiry] = useState(() => addDays(todayDate(), 7));
  return (
    <Modal title={`Bought ${item.name}`} onClose={onClose}>
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); onConfirm(addToInventory ? {addToInventory, expiryDate} : {}); }}>
        <label className="flex items-start gap-3 rounded-xl bg-mint p-4 text-[15px]">
          <input type="checkbox" className="mt-1 size-4" checked={addToInventory} onChange={event => setAdd(event.target.checked)} />
          <span>Add {item.packs} {item.packs === 1 ? 'pack' : 'packs'} to my fridge<span className="hint block">So the planner knows you have it.</span></span>
        </label>
        {addToInventory && <label className="label">Expiry date<input className="input" type="date" required min={todayDate()} value={expiryDate} onChange={event => setExpiry(event.target.value)} /></label>}
        <FormError error={error} />
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1" disabled={busy}><Icon name="check" className="size-4" strokeWidth={2.2} />Check off</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function Row({item, busy, onToggle}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <input id={`buy-${item.ingredientId}`} type="checkbox" className="size-5 shrink-0" checked={item.purchased} disabled={busy} onChange={() => onToggle(item)} />
      <label htmlFor={`buy-${item.ingredientId}`} className="min-w-0 flex-1">
        <span className={`block font-medium ${item.purchased ? 'text-muted line-through' : ''}`}>{item.name}</span>
        <span className="num block text-[13px] text-muted">
          {item.neededGrams > 0 && `${grams(item.neededGrams)} needed, `}{item.packs} × {item.packLabel ?? 'pack'}
        </span>
        {item.purchased && item.extraPacks > 0 && <span className="block text-[13px] font-semibold text-coral-deep">Needs {item.extraPacks} more</span>}
      </label>
      <span className="num shrink-0 text-[14px] font-semibold">{bhd(item.estCostBhd)}</span>
      {item.talabatUrl && (
        <a href={item.talabatUrl} target="_blank" rel="noopener noreferrer" className="btn-talabat shrink-0">
          <span className="hidden sm:inline">Talabat</span><Icon name="external" className="size-3.5" /><span className="sr-only"> (buy {item.name}, opens in a new tab)</span>
        </a>
      )}
    </li>
  );
}

export function Shopping() {
  const [weekStart, setWeekStart] = useState(() => weekStartOf(todayDate()));
  const request = useApi(`/shopping-list?weekStart=${weekStart}`, {keep: true});
  const list = request.data?.weekStart === weekStart ? request.data : null;
  const toast = useToast();
  const {run, busy, error, setError} = useAction();
  const [checking, setChecking] = useState(null);
  const [hideBought, setHideBought] = useState(false);

  const update = async (item, body) => {
    const done = await run(() => api(`/shopping-list/items/${item.ingredientId}?weekStart=${weekStart}`, {method: 'PATCH', body}));
    if (done) {
      toast(body.purchased ? `${item.name} checked off.` : `${item.name} unchecked. Fridge stock is unchanged.`);
      setChecking(null);
    }
    request.reload();
  };
  const toggle = item => (item.purchased ? update(item, {purchased: false}) : (setError(null), setChecking(item)));

  return (
    <>
      <PageHead title="Shopping list" actions={<WeekPicker weekStart={weekStart} onChange={value => { setError(null); setWeekStart(value); }} />}>
        What this week’s remaining meals need beyond your fridge, grouped by aisle.
      </PageHead>
      {request.error?.code === 'NOT_FOUND' ? <NoPlan>Plan the week first. The list fills itself from the meals.</NoPlan> : (
        <Loaded request={{...request, data: list}} fallback={<div role="status" aria-label="Loading" className="grid gap-3 lg:grid-cols-[1.6fr_1fr]"><div className="skeleton h-96" /><div className="skeleton h-56" /></div>}>
          {data => {
            const bought = data.items.filter(item => item.purchased).length;
            const shown = hideBought ? data.items.filter(item => !item.purchased) : data.items;
            const categories = [...new Set(shown.map(item => item.category))];
            return (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
                <div className="grid content-start gap-5">
                  {!checking && <FormError error={error} />}
                  {data.message && <Callout>{data.message}</Callout>}
                  {data.items.length === 0 && !data.message && <Empty icon="check" title="Nothing to buy">Your fridge covers every planned meal.</Empty>}
                  {data.items.length > 0 && (
                    <label className="flex items-center gap-2 justify-self-start text-[14px] font-medium">
                      <input type="checkbox" className="size-4" checked={hideBought} onChange={event => setHideBought(event.target.checked)} />Hide what I have bought
                    </label>
                  )}
                  {categories.map(category => (
                    <section key={category} aria-labelledby={aisleId(category)}>
                      <h2 id={aisleId(category)} className="mb-2 flex items-baseline gap-2 font-display text-lg font-semibold">
                        {category}<span className="num font-sans text-[13px] font-medium text-muted">{shown.filter(item => item.category === category).length}</span>
                      </h2>
                      <ul className="surface divide-y divide-line">
                        {shown.filter(item => item.category === category).map(item => <Row key={item.ingredientId} item={item} busy={busy} onToggle={toggle} />)}
                      </ul>
                    </section>
                  ))}
                  {hideBought && shown.length === 0 && data.items.length > 0 && <Empty icon="check" title="All bought">Everything on this list is checked off.</Empty>}
                </div>
                <aside className="grid content-start gap-4 lg:sticky lg:top-10">
                  <section className="panel">
                    <h2 className="font-semibold">Progress</h2>
                    <Metric value={`${bought} of ${data.items.length}`} unit="bought" />
                    <div className="mt-3"><Progress label="Items bought" value={data.items.length ? bought / data.items.length * 100 : 100} /></div>
                    <p className="mt-3 text-[14px] text-muted">{data.mealsUsingFridgeItems} meals use something already in your fridge.</p>
                  </section>
                  <section className="panel">
                    <h2 className="font-semibold">Estimated cost</h2>
                    <Metric value={bhd(data.totals.estimatedCostBhd)} />
                    <p className="num mt-2 text-[14px] text-muted">{bhd(data.totals.purchasedCostBhd)} bought so far. Prices are Talabat Mart estimates.</p>
                  </section>
                  <Callout>This list follows your <Link to="/planner" className="font-semibold underline">meal plan</Link>. Change a meal and it updates.</Callout>
                </aside>
              </div>
            );
          }}
        </Loaded>
      )}
      {checking && <CheckOff item={checking} busy={busy} error={error} onClose={() => setChecking(null)} onConfirm={extra => update(checking, {purchased: true, ...extra})} />}
    </>
  );
}
