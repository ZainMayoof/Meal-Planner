import {useState} from 'react';
import {Link} from 'react-router';
import {api} from '../api.js';
import {Callout, Empty, FormError, Loaded, Metric, Modal, NoPlan, PageHead, useAction, useToast} from '../components/ui.jsx';
import {WeekPicker} from '../components/WeekPicker.jsx';
import {addDays, bhd, grams, todayDate, weekStartOf} from '../format.js';
import {useApi} from '../hooks.js';

function CheckOff({item, onClose, onConfirm, busy, error}) {
  const [addToInventory, setAdd] = useState(true);
  const [expiryDate, setExpiry] = useState(() => addDays(todayDate(), 7));
  return (
    <Modal title={`Bought ${item.name}`} onClose={onClose}>
      <form className="grid gap-3" onSubmit={event => { event.preventDefault(); onConfirm(addToInventory ? {addToInventory, expiryDate} : {}); }}>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="accent-forest" checked={addToInventory} onChange={event => setAdd(event.target.checked)} />
          Also add {item.packs} {item.packs === 1 ? 'pack' : 'packs'} to my fridge
        </label>
        {addToInventory && <label className="label">Expiry date<input className="input" type="date" required min={todayDate()} value={expiryDate} onChange={event => setExpiry(event.target.value)} /></label>}
        <FormError error={error} />
        <button type="submit" className="btn btn-primary" disabled={busy}>Check off</button>
      </form>
    </Modal>
  );
}

export function Shopping() {
  const [weekStart, setWeekStart] = useState(() => weekStartOf(todayDate()));
  const request = useApi(`/shopping-list?weekStart=${weekStart}`, {keep: true});
  const list = request.data?.weekStart === weekStart ? request.data : null;
  const toast = useToast();
  const {run, busy, error, setError} = useAction();
  const [checking, setChecking] = useState(null);

  const update = async (item, body) => {
    const done = await run(() => api(`/shopping-list/items/${item.ingredientId}?weekStart=${weekStart}`, {method: 'PATCH', body}));
    if (done) {
      toast(body.purchased ? `${item.name} checked off.` : `${item.name} unchecked. Fridge stock is unchanged.`);
      setChecking(null);
    }
    request.reload();
  };

  const categories = [...new Set(list?.items.map(item => item.category))];

  return (
    <>
      <PageHead title="Shopping list" actions={<WeekPicker weekStart={weekStart} onChange={value => { setError(null); setWeekStart(value); }} />}>
        What this week’s remaining meals need beyond your fridge.
      </PageHead>
      {request.error?.code === 'NOT_FOUND' ? <NoPlan /> : (
        <Loaded request={{...request, data: list}}>
          {data => (
            <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
              <div className="grid content-start gap-4">
                {!checking && <FormError error={error} />}
                {data.message && <Callout>{data.message}</Callout>}
                {data.items.length === 0 && !data.message && <Empty>Nothing to buy.</Empty>}
                {categories.map(category => (
                  <section key={category}>
                    <h2 className="mb-2 font-bold">{category}</h2>
                    <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
                      {data.items.filter(item => item.category === category).map(item => (
                        <li key={item.ingredientId} className="flex items-center gap-3 px-4 py-3">
                          <input id={item.ingredientId} type="checkbox" className="size-4 accent-forest" checked={item.purchased} disabled={busy}
                            onChange={() => (item.purchased ? update(item, {purchased: false}) : (setError(null), setChecking(item)))} />
                          <label htmlFor={item.ingredientId} className="min-w-0 flex-1">
                            <strong className={item.purchased ? 'text-muted line-through' : ''}>{item.name}</strong>
                            <span className="block text-xs text-muted">
                              {item.neededGrams > 0 && `${grams(item.neededGrams)} needed. `}{item.packs} × {item.packLabel ?? 'pack'}. {bhd(item.estCostBhd)}
                            </span>
                            {item.purchased && item.extraPacks > 0 && <span className="block text-xs font-bold text-coral">Needs {item.extraPacks} more</span>}
                          </label>
                          {item.talabatUrl && <a href={item.talabatUrl} target="_blank" rel="noopener noreferrer" className="btn btn-danger btn-small">Talabat</a>}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              <aside className="grid content-start gap-4">
                <section className="panel">
                  <h2 className="mb-2 font-bold">Still to buy</h2>
                  <Metric value={data.totals.toBuyCount} unit="items" />
                  <p className="mt-2 text-sm text-muted">{data.mealsUsingFridgeItems} meals use something already in your fridge.</p>
                </section>
                <section className="panel">
                  <h2 className="mb-2 font-bold">Estimated cost</h2>
                  <Metric value={bhd(data.totals.estimatedCostBhd)} />
                  <p className="mt-2 text-sm text-muted">{bhd(data.totals.purchasedCostBhd)} bought so far. Prices are Talabat Mart estimates.</p>
                </section>
                <Callout>This list follows your <Link to="/planner" className="underline">meal plan</Link>. Change a meal to update it.</Callout>
              </aside>
            </div>
          )}
        </Loaded>
      )}
      {checking && <CheckOff item={checking} busy={busy} error={error} onClose={() => setChecking(null)} onConfirm={extra => update(checking, {purchased: true, ...extra})} />}
    </>
  );
}
