import {useState} from 'react';
import {api} from '../api.js';
import {Icon} from '../components/Icons.jsx';
import {Badge, Callout, Empty, FormError, Loaded, Modal, PageHead, Segmented, useAction, useToast} from '../components/ui.jsx';
import {addDays, CATEGORIES, expiryText, shortDate, todayDate, UNITS} from '../format.js';
import {useApi} from '../hooks.js';

const Select = ({label, options, ...props}) => (
  <label className="label">{label}<select className="input" {...props}>{options.map(option => <option key={option}>{option}</option>)}</select></label>
);

// Quick picks for the expiry date, since most food lasts a few days to a few weeks.
function ExpiryField({value, onChange, min}) {
  const today = todayDate();
  const picks = [['Tomorrow', 1], ['3 days', 3], ['1 week', 7], ['2 weeks', 14], ['1 month', 30]];
  return (
    <div className="grid gap-2 sm:col-span-2">
      <label className="label">Expiry date<input className="input" type="date" required min={min} value={value} onChange={event => onChange(event.target.value)} /></label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick expiry dates">
        {picks.map(([text, days]) => {
          const date = addDays(today, days);
          return <button key={days} type="button" className="chip h-8 px-3 text-[12px]" aria-pressed={value === date} onClick={() => onChange(date)}>{text}</button>;
        })}
      </div>
    </div>
  );
}

function AddItem({ingredients, onClose, onSaved}) {
  const {run, busy, error} = useAction();
  const [form, setForm] = useState({name: '', quantity: '', unit: 'g', expiryDate: '', category: ''});
  const update = key => event => setForm(current => ({...current, [key]: event.target.value}));
  const known = ingredients.find(item => item.name.toLowerCase() === form.name.trim().toLowerCase());
  const units = known?.acceptedUnits ?? UNITS;
  const unit = units.includes(form.unit) ? form.unit : units[0];
  // A catalogue ingredient brings its own category, unless the person picked one.
  const category = form.category || known?.category || 'Produce';

  const save = async event => {
    event.preventDefault();
    const body = {...form, category, name: form.name.trim(), unit, quantity: Number(form.quantity), ...(known && {ingredientId: known.id})};
    let merged = false;
    if (await run(async () => { ({merged} = await api('/inventory', {method: 'POST', body})); })) {
      onSaved(merged ? 'Added to the item you already had.' : `${body.name} added to your fridge.`);
    }
  };

  return (
    <Modal title="Add to your fridge" onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
        <label className="label sm:col-span-2">
          Ingredient
          <input className="input" list="ingredients" required minLength={2} maxLength={60} placeholder="Start typing, for example Spinach" autoComplete="off" value={form.name} onChange={update('name')} />
          <datalist id="ingredients">{ingredients.map(item => <option key={item.id} value={item.name} />)}</datalist>
          <span className={`hint flex items-center gap-1.5 ${known ? 'text-forest' : ''}`}>
            {known ? <><Icon name="check" className="size-4" strokeWidth={2.2} />Recognised. It counts towards recipes and shopping lists.</> : 'Pick a suggestion so recipes can use it. Anything else is kept as a note.'}
          </span>
        </label>
        <label className="label">Quantity<input className="input num" type="number" inputMode="decimal" required min="0.001" max="100000" step="any" value={form.quantity} onChange={update('quantity')} /></label>
        <Select label="Unit" options={units} value={unit} onChange={update('unit')} />
        <ExpiryField value={form.expiryDate} min={todayDate()} onChange={value => setForm(current => ({...current, expiryDate: value}))} />
        <div className="sm:col-span-2"><Select label="Category" options={CATEGORIES} value={category} onChange={update('category')} /></div>
        <div className="sm:col-span-2"><FormError error={error} /></div>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="btn btn-primary flex-1" disabled={busy}>{busy ? 'Saving…' : 'Add to fridge'}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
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
  const remove = submit(() => api(`/inventory/${item.id}`, {method: 'DELETE'}), `${item.name} removed.`);

  return (
    <Modal title={item.name} onClose={onClose}>
      <div className="grid gap-5">
        <p className="num -mt-2 text-[14px] text-muted">{item.quantity} {item.unit} in the fridge, use by {shortDate(item.expiryDate)}.</p>
        <FormError error={error} />
        <form className="grid gap-3 rounded-2xl bg-mint p-4" onSubmit={use}>
          <h3 className="font-semibold">Used some?</h3>
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <label className="label">Amount used<input className="input num" type="number" inputMode="decimal" required min="0.001" max="100000" step="any" value={used.quantity} onChange={update(setUsed, 'quantity')} /></label>
            <Select label="Unit" options={units} value={used.unit} onChange={update(setUsed, 'unit')} />
            <button type="submit" className="btn btn-primary h-11" disabled={busy}>Use</button>
          </div>
        </form>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
          <h3 className="font-semibold sm:col-span-2">Edit details</h3>
          <label className="label">Quantity<input className="input num" type="number" inputMode="decimal" required min="0.001" max="100000" step="any" value={form.quantity} onChange={update(setForm, 'quantity')} /></label>
          <Select label="Unit" options={units.includes(item.unit) ? units : [item.unit, ...units]} value={form.unit} onChange={update(setForm, 'unit')} />
          <label className="label">Expiry date<input className="input" type="date" required value={form.expiryDate} onChange={update(setForm, 'expiryDate')} /></label>
          <Select label="Category" options={CATEGORIES.includes(form.category) ? CATEGORIES : [form.category, ...CATEGORIES]} value={form.category} onChange={update(setForm, 'category')} />
          <button type="submit" className="btn btn-primary sm:col-span-2" disabled={busy}>Save changes</button>
        </form>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {confirming ? (
            <>
              <span className="text-[14px]">Remove {item.name} from your fridge?</span>
              <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={remove}>Remove</button>
              <button type="button" className="btn btn-small" onClick={() => setConfirming(false)}>Keep it</button>
            </>
          ) : (
            <button type="button" className="btn btn-quiet btn-small text-coral-deep hover:bg-coral-soft" disabled={busy} onClick={() => setConfirming(true)}>
              <Icon name="trash" className="size-4" />Remove item
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

const STATE = {expired: 'danger', soon: 'warn', ok: 'ok'};
const Status = ({item}) => <Badge tone={STATE[item.expiryState]}>{item.expiryState === 'ok' ? 'Fresh' : expiryText(item.daysToExpiry)}</Badge>;

function Items({items, onEdit}) {
  return (
    <>
      {/* Phones: one card per item */}
      <ul className="surface divide-y divide-line sm:hidden">
        {items.map(item => (
          <li key={item.id}>
            <button type="button" onClick={() => onEdit(item)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{item.name}</span>
                <span className="num block text-[13px] text-muted">{item.quantity} {item.unit}, use by {shortDate(item.expiryDate)}</span>
              </span>
              <Status item={item} />
              <Icon name="right" className="size-4 shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
      {/* Larger screens: a table */}
      <div className="surface hidden overflow-hidden sm:block">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-line bg-panel text-[12px] font-semibold text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">Ingredient</th>
              <th scope="col" className="px-4 py-3">Quantity</th>
              <th scope="col" className="px-4 py-3">Use by</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map(item => (
              <tr key={item.id} className="transition-colors hover:bg-panel/70">
                <td className="px-4 py-3"><span className="font-semibold">{item.name}</span><span className="block text-[12px] text-muted">{item.category}{item.ingredientId ? '' : ', note only'}</span></td>
                <td className="num px-4 py-3">{item.quantity} {item.unit}</td>
                <td className="num px-4 py-3">{shortDate(item.expiryDate)}</td>
                <td className="px-4 py-3"><Status item={item} /></td>
                <td className="px-4 py-3 text-right">
                  <button type="button" className="btn btn-small" onClick={() => onEdit(item)}><Icon name="edit" className="size-3.5" />Edit<span className="sr-only"> {item.name}</span></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Fridge() {
  const request = useApi('/inventory', {keep: true});
  const catalogue = useApi('/ingredients?limit=100');
  const ingredients = catalogue.data ?? [];
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const [category, setCategory] = useState('');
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
      <PageHead title="Your fridge" documentTitle="Fridge" actions={
        <button type="button" className="btn btn-primary h-11 px-5" disabled={!catalogue.data} onClick={() => setAdding(true)}>
          <Icon name="plus" className="size-4" strokeWidth={2.4} />Add item
        </button>
      }>
        Keep this up to date and the planner will use what expires first.
      </PageHead>
      {catalogue.error && (
        <div className="mb-4">
          <Callout tone="error">
            The ingredient list did not load, so items cannot be added. <button type="button" className="font-semibold underline" onClick={catalogue.reload}>Try again</button>
          </Callout>
        </div>
      )}
      <Loaded request={request} fallback={<div role="status" aria-label="Loading" className="grid gap-3"><div className="skeleton h-11 max-w-md" />{[0, 1, 2, 3, 4].map(index => <div key={index} className="skeleton h-14" />)}</div>}>
        {({items}) => {
          const counts = {all: items.length, soon: items.filter(item => item.expiryState === 'soon').length, expired: items.filter(item => item.expiryState === 'expired').length};
          const needle = search.trim().toLowerCase();
          const shown = items.filter(item => (show === 'all' || item.expiryState === show)
            && (!category || item.category === category)
            && item.name.toLowerCase().includes(needle));
          const categories = CATEGORIES.filter(name => items.some(item => item.category === name));
          if (items.length === 0) {
            return (
              <Empty icon="fridge" title="Your fridge is empty"
                action={<button type="button" className="btn btn-primary" disabled={!catalogue.data} onClick={() => setAdding(true)}><Icon name="plus" className="size-4" strokeWidth={2.4} />Add your first item</button>}>
                Add what you have with its expiry date. The planner then builds meals around it.
              </Empty>
            );
          }
          return (
            <div className="grid gap-4">
              {counts.expired > 0 && <Callout tone="warn">{counts.expired === 1 ? 'One item has' : `${counts.expired} items have`} expired. Check them and remove what you threw away.</Callout>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Segmented label="Show" value={show} onChange={setShow}
                  options={[['all', 'All items', counts.all], ['soon', 'Use soon', counts.soon], ['expired', 'Expired', counts.expired]]} />
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                    <span className="sr-only">Search your fridge</span>
                    <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                    <input className="input pl-9" type="search" placeholder="Search your fridge" value={search} onChange={event => setSearch(event.target.value)} />
                  </label>
                  {categories.length > 1 && (
                    <label className="w-40">
                      <span className="sr-only">Category</span>
                      <select className="input" value={category} onChange={event => setCategory(event.target.value)}>
                        <option value="">All categories</option>
                        {categories.map(name => <option key={name}>{name}</option>)}
                      </select>
                    </label>
                  )}
                </div>
              </div>
              {shown.length === 0
                ? <Empty icon="search" title="No items match" action={<button type="button" className="btn" onClick={() => { setSearch(''); setShow('all'); setCategory(''); }}>Clear filters</button>}>Try another search or filter.</Empty>
                : <Items items={shown} onEdit={setEditing} />}
            </div>
          );
        }}
      </Loaded>
      {adding && <AddItem ingredients={ingredients} onClose={() => setAdding(false)} onSaved={saved} />}
      {editing && <EditItem item={editing} ingredients={ingredients} onClose={() => setEditing(null)} onSaved={saved} />}
    </>
  );
}
