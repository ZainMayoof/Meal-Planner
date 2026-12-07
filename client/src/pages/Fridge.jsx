import {useState} from 'react';
import {api} from '../api.js';
import {Badge, Callout, Empty, FormError, Loaded, Metric, Modal, PageHead, useAction, useToast} from '../components/ui.jsx';
import {CATEGORIES, expiryText, shortDate, todayDate, UNITS} from '../format.js';
import {useApi} from '../hooks.js';

const Select = ({label, options, ...props}) => (
  <label className="label">{label}<select className="input" {...props}>{options.map(option => <option key={option}>{option}</option>)}</select></label>
);

function AddItem({ingredients, onClose, onSaved}) {
  const {run, busy, error} = useAction();
  const [form, setForm] = useState({name: '', quantity: '', unit: 'g', expiryDate: '', category: 'Produce'});
  const update = key => event => setForm(current => ({...current, [key]: event.target.value}));
  const known = ingredients.find(item => item.name.toLowerCase() === form.name.trim().toLowerCase());
  const units = known?.acceptedUnits ?? UNITS;
  const unit = units.includes(form.unit) ? form.unit : units[0];

  const save = async event => {
    event.preventDefault();
    const body = {...form, name: form.name.trim(), unit, quantity: Number(form.quantity), ...(known && {ingredientId: known.id})};
    let merged = false;
    if (await run(async () => { ({merged} = await api('/inventory', {method: 'POST', body})); })) {
      onSaved(merged ? 'Added to the item you already had.' : 'Item added to your fridge.');
    }
  };

  return (
    <Modal title="Add to your fridge" onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={save}>
        <label className="label sm:col-span-2">
          Ingredient
          <input className="input" list="ingredients" required minLength={2} maxLength={60} placeholder="e.g. Spinach" value={form.name} onChange={update('name')} />
          <datalist id="ingredients">{ingredients.map(item => <option key={item.id} value={item.name} />)}</datalist>
          <span className="font-normal">{known ? 'Counts towards recipes and shopping lists.' : 'Pick from the list to use it in recipes.'}</span>
        </label>
        <label className="label">Quantity<input className="input" type="number" required min="0.001" step="any" value={form.quantity} onChange={update('quantity')} /></label>
        <Select label="Unit" options={units} value={unit} onChange={update('unit')} />
        <label className="label">Expiry date<input className="input" type="date" required min={todayDate()} value={form.expiryDate} onChange={update('expiryDate')} /></label>
        <Select label="Category" options={CATEGORIES} value={form.category} onChange={update('category')} />
        <div className="sm:col-span-2"><FormError error={error} /></div>
        <button type="submit" className="btn btn-primary sm:col-span-2" disabled={busy}>Save ingredient</button>
      </form>
    </Modal>
  );
}

function EditItem({item, ingredients, onClose, onSaved}) {
  const {run, busy, error} = useAction();
  const units = ingredients.find(entry => entry.id === item.ingredientId)?.acceptedUnits ?? UNITS;
  const [form, setForm] = useState({quantity: item.quantity, unit: item.unit, expiryDate: item.expiryDate, category: item.category ?? 'Produce'});
  const [used, setUsed] = useState({quantity: '', unit: item.unit});
  const [confirming, setConfirming] = useState(false);
  const update = (setter, key) => event => setter(current => ({...current, [key]: event.target.value}));

  const submit = (work, message) => async event => {
    event.preventDefault();
    if (await run(work)) onSaved(message);
  };
  const save = submit(() => {
    // Send only what changed, so an old expiry date is not rejected when editing the amount.
    const body = {};
    if (Number(form.quantity) !== item.quantity || form.unit !== item.unit) Object.assign(body, {quantity: Number(form.quantity), unit: form.unit});
    if (form.expiryDate !== item.expiryDate) body.expiryDate = form.expiryDate;
    if (form.category !== item.category) body.category = form.category;
    return Object.keys(body).length ? api(`/inventory/${item.id}`, {method: 'PATCH', body}) : null;
  }, 'Item saved.');
  const use = submit(() => api(`/inventory/${item.id}/use`, {method: 'POST', body: {quantity: Number(used.quantity), unit: used.unit}}), 'Stock updated.');
  const remove = submit(() => api(`/inventory/${item.id}`, {method: 'DELETE'}), 'Item removed.');

  return (
    <Modal title={item.name} onClose={onClose}>
      <div className="grid gap-5">
        <FormError error={error} />
        <form className="grid grid-cols-[1fr_1fr_auto] items-end gap-2" onSubmit={use}>
          <label className="label">Used<input className="input" type="number" required min="0.001" step="any" value={used.quantity} onChange={update(setUsed, 'quantity')} /></label>
          <Select label="Unit" options={units} value={used.unit} onChange={update(setUsed, 'unit')} />
          <button type="submit" className="btn h-11" disabled={busy}>Use</button>
        </form>
        <form className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2" onSubmit={save}>
          <label className="label">Quantity<input className="input" type="number" required min="0.001" step="any" value={form.quantity} onChange={update(setForm, 'quantity')} /></label>
          <Select label="Unit" options={units.includes(item.unit) ? units : [item.unit, ...units]} value={form.unit} onChange={update(setForm, 'unit')} />
          <label className="label">Expiry date<input className="input" type="date" required value={form.expiryDate} onChange={update(setForm, 'expiryDate')} /></label>
          <Select label="Category" options={CATEGORIES} value={form.category} onChange={update(setForm, 'category')} />
          <button type="submit" className="btn btn-primary sm:col-span-2" disabled={busy}>Save changes</button>
        </form>
        <button type="button" className={`btn ${confirming ? 'btn-danger' : ''}`} disabled={busy} onClick={confirming ? remove : () => setConfirming(true)}>
          {confirming ? 'Confirm remove' : 'Remove item'}
        </button>
      </div>
    </Modal>
  );
}

const STATE = {expired: 'danger', soon: 'warn', ok: 'ok'};

export function Fridge() {
  const request = useApi('/inventory', {keep: true});
  const catalogue = useApi('/ingredients?limit=100');
  const ingredients = catalogue.data ?? [];
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  const saved = message => {
    toast(message);
    setAdding(false);
    setEditing(null);
    request.reload();
  };

  return (
    <>
      <PageHead title="Your fridge" actions={<button type="button" className="btn btn-primary" disabled={!catalogue.data} onClick={() => setAdding(true)}>Add item</button>} />
      {catalogue.error && (
        <div className="mb-4">
          <Callout tone="error">
            The ingredient list did not load, so items cannot be added. <button type="button" className="underline" onClick={catalogue.reload}>Try again</button>
          </Callout>
        </div>
      )}
      <Loaded request={request}>
        {({items}) => {
          const shown = items.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()));
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <section className="panel"><h2 className="mb-2 font-bold">Items tracked</h2><Metric value={items.length} unit="items" /></section>
                <section className="panel"><h2 className="mb-2 font-bold">Use soon</h2><Metric value={items.filter(item => item.expiryState === 'soon').length} unit="within 3 days" /></section>
                <section className="panel"><h2 className="mb-2 font-bold">Expired</h2><Metric value={items.filter(item => item.expiryState === 'expired').length} unit="items" /></section>
              </div>
              <section className="panel mt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-bold">All ingredients</h2>
                  <input className="input max-w-sm" type="search" aria-label="Search your fridge" placeholder="Search your fridge" value={search} onChange={event => setSearch(event.target.value)} />
                </div>
                {shown.length === 0 ? <Empty>{items.length === 0 ? 'Your fridge is empty. Add what you have.' : 'No items match that search.'}</Empty> : (
                  <div className="relative overflow-x-auto rounded-2xl border border-line bg-white">
                    <table className="w-full min-w-[560px] text-left">
                      <thead className="bg-panel text-xs text-muted">
                        <tr>{['Ingredient', 'Quantity', 'Expiry', 'Status', ''].map(head => <th key={head} className="px-4 py-3">{head}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {shown.map(item => (
                          <tr key={item.id}>
                            <td className="px-4 py-3"><strong>{item.name}</strong><br /><small className="text-muted">{item.category}</small></td>
                            <td className="px-4 py-3">{item.quantity} {item.unit}</td>
                            <td className="px-4 py-3">{shortDate(item.expiryDate)}</td>
                            <td className="px-4 py-3"><Badge tone={STATE[item.expiryState]}>{item.expiryState === 'ok' ? 'Fresh' : expiryText(item.daysToExpiry)}</Badge></td>
                            <td className="px-4 py-3 text-right"><button type="button" className="btn btn-small" onClick={() => setEditing(item)}>Edit<span className="sr-only"> {item.name}</span></button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          );
        }}
      </Loaded>
      {adding && <AddItem ingredients={ingredients} onClose={() => setAdding(false)} onSaved={saved} />}
      {editing && <EditItem item={editing} ingredients={ingredients} onClose={() => setEditing(null)} onSaved={saved} />}
    </>
  );
}
