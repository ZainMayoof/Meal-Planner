import {useState} from 'react';
import {api} from '../api.js';
import {useAuth} from '../auth.jsx';
import {Badge, Callout, Empty, FormError, Loaded, Metric, Modal, PageHead, useAction, useToast} from '../components/ui.jsx';
import {useApi} from '../hooks.js';

const when = value => (value ? new Date(value).toLocaleString() : 'Never');

function Stats() {
  const request = useApi('/admin/stats');
  return (
    <Loaded request={request}>
      {stats => (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Accounts', stats.users.total, `${stats.users.admins} admin, ${stats.users.disabled} disabled`],
            ['New today', stats.users.newLast24h, 'accounts in the last 24 hours'],
            ['Failed logins', stats.last24h.failedLogins, 'in the last 24 hours'],
            ['Server errors', stats.last24h.serverErrors, 'in the last 24 hours']
          ].map(([label, value, note]) => (
            <section key={label} className="panel">
              <h2 className="text-sm font-bold text-muted">{label}</h2>
              <Metric value={value} />
              <p className="text-xs text-muted">{note}</p>
            </section>
          ))}
        </div>
      )}
    </Loaded>
  );
}

function SupportView({user, onClose}) {
  const request = useApi(`/admin/users/${user.id}/support`);
  return (
    <Modal title={`Support view: ${user.name}`} onClose={onClose} wide>
      <Loaded request={request}>
        {data => (
          <div className="grid gap-3 text-sm">
            <Callout tone="warn">The user allowed this until {when(data.supportAccessUntil)}. This view is logged.</Callout>
            <p>Diet: {data.preferences.diet}. Allergies: {data.preferences.allergies.join(', ') || 'none'}.</p>
            <h3 className="font-bold">Fridge ({data.inventory.length})</h3>
            <ul className="list-disc pl-5">{data.inventory.map((item, index) => <li key={index}>{item.name}: {item.quantity} {item.unit}, use by {item.expiryDate}</li>)}</ul>
            <h3 className="font-bold">This week</h3>
            {data.mealPlan ? <p>{data.mealPlan.meals.length} meals planned.</p> : <p>No plan this week.</p>}
          </div>
        )}
      </Loaded>
    </Modal>
  );
}

function Users() {
  const {user: me} = useAuth();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [support, setSupport] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const request = useApi(`/admin/users?q=${encodeURIComponent(search)}`, {keep: true});
  const {run, busy, error} = useAction();

  const change = (user, body, message) => run(async () => {
    await api(`/admin/users/${user.id}`, {method: 'PATCH', body});
    toast(message);
    request.reload();
  });
  const remove = user => run(async () => {
    await api(`/admin/users/${user.id}`, {method: 'DELETE'});
    setConfirm(null);
    toast(`${user.name} was deleted.`);
    request.reload();
  });

  return (
    <section className="panel grid gap-4">
      <h2 className="font-display text-xl font-semibold">Accounts</h2>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setSearch(query.trim()); }}>
        <label className="sr-only" htmlFor="user-search">Search by name or email</label>
        <input id="user-search" className="input" placeholder="Search by name or email" maxLength={60} value={query} onChange={event => setQuery(event.target.value)} />
        <button type="submit" className="btn">Search</button>
      </form>
      <FormError error={error} />
      <Loaded request={request}>
        {({items, total}) => items.length === 0 ? <Empty>No accounts match.</Empty> : (
          <div className="overflow-x-auto">
            <p className="mb-2 text-sm text-muted">{total === 1 ? "1 account" : `${total} accounts`}</p>
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Status</th><th className="p-2">Last sign in</th><th className="p-2">Actions</th></tr></thead>
              <tbody>
                {items.map(user => {
                  const self = user.id === me?.id;
                  return (
                    <tr key={user.id} className="border-t border-line align-top">
                      <td className="p-2 font-bold">{user.name}</td>
                      <td className="p-2">{user.email ?? '—'}</td>
                      <td className="p-2">
                        <div className="flex flex-wrap gap-1">
                          {user.role === 'admin' && <Badge>Admin</Badge>}
                          {user.disabled ? <Badge tone="danger">Disabled</Badge> : <Badge>Active</Badge>}
                          {user.supportAccess && <Badge tone="warn">Support access</Badge>}
                        </div>
                      </td>
                      <td className="p-2">{when(user.lastLoginAt)}</td>
                      <td className="p-2">
                        {self ? <span className="text-muted">You</span> : (
                          <div className="flex flex-wrap gap-1">
                            <button type="button" className="btn btn-small" disabled={busy}
                              onClick={() => change(user, {disabled: !user.disabled}, user.disabled ? `${user.name} was enabled.` : `${user.name} was disabled and signed out.`)}>
                              {user.disabled ? 'Enable' : 'Disable'}
                            </button>
                            <button type="button" className="btn btn-small" disabled={busy}
                              onClick={() => change(user, {role: user.role === 'admin' ? 'user' : 'admin'}, `${user.name} role changed.`)}>
                              {user.role === 'admin' ? 'Remove admin' : 'Make admin'}
                            </button>
                            {user.supportAccess && <button type="button" className="btn btn-small" onClick={() => setSupport(user)}>View data</button>}
                            <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => setConfirm(user)}>Delete</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Loaded>
      {support && <SupportView user={support} onClose={() => setSupport(null)} />}
      {confirm && (
        <Modal title={`Delete ${confirm.name}?`} onClose={() => setConfirm(null)}>
          <p>This removes the account and all of its data. It cannot be undone.</p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => remove(confirm)}>Delete account</button>
            <button type="button" className="btn" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Substitutions() {
  const toast = useToast();
  const request = useApi('/admin/substitutions');
  const ingredients = useApi('/ingredients?limit=100');
  const {run, busy, error} = useAction();
  const [form, setForm] = useState({ingredientId: '', substituteId: '', ratio: '1', note: ''});
  const update = key => event => setForm(current => ({...current, [key]: event.target.value}));

  const add = async event => {
    event.preventDefault();
    const body = {ingredientId: form.ingredientId.trim(), substituteId: form.substituteId.trim(), ratio: Number(form.ratio), note: form.note.trim()};
    if (await run(() => api('/admin/substitutions', {method: 'POST', body}))) {
      setForm({ingredientId: '', substituteId: '', ratio: '1', note: ''});
      toast('Substitution added.');
      request.reload();
    }
  };
  const remove = id => run(async () => {
    await api(`/admin/substitutions/${id}`, {method: 'DELETE'});
    request.reload();
  });

  return (
    <section className="panel grid gap-4">
      <h2 className="font-display text-xl font-semibold">Substitutions</h2>
      <datalist id="ingredient-ids">{ingredients.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</datalist>
      <form className="grid gap-3 sm:grid-cols-5" onSubmit={add}>
        <label className="label">Ingredient<input className="input" list="ingredient-ids" required maxLength={60} value={form.ingredientId} onChange={update('ingredientId')} /></label>
        <label className="label">Substitute<input className="input" list="ingredient-ids" required maxLength={60} value={form.substituteId} onChange={update('substituteId')} /></label>
        <label className="label">Ratio<input className="input" type="number" required min="0.01" max="100" step="0.01" value={form.ratio} onChange={update('ratio')} /></label>
        <label className="label">Note<input className="input" maxLength={200} value={form.note} onChange={update('note')} /></label>
        <button type="submit" className="btn btn-primary self-end" disabled={busy}>Add</button>
      </form>
      <FormError error={error} />
      <Loaded request={request}>
        {({items}) => items.length === 0 ? <Empty>No substitutions yet.</Empty> : (
          <ul className="grid gap-2 text-sm">
            {items.map(item => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                <span><b>{item.ingredientId}</b> can be replaced by <b>{item.substituteId}</b> (×{item.ratio}){item.note && `: ${item.note}`}</span>
                <button type="button" className="btn btn-small" disabled={busy} onClick={() => remove(item.id)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </section>
  );
}

const LOG_TYPES = ['', 'server_error', 'login_failed', 'login_rate_limited', 'forbidden', 'register', 'login_success', 'admin_user_updated', 'admin_user_deleted', 'admin_support_view'];

function Logs() {
  const [type, setType] = useState('');
  const request = useApi(`/admin/logs?limit=100${type ? `&type=${type}` : ''}`, {keep: true});
  return (
    <section className="panel grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Security and error log</h2>
        <label className="label">Show
          <select className="input" value={type} onChange={event => setType(event.target.value)}>
            {LOG_TYPES.map(value => <option key={value} value={value}>{value ? value.replaceAll('_', ' ') : 'Everything'}</option>)}
          </select>
        </label>
      </div>
      <Loaded request={request}>
        {({items}) => items.length === 0 ? <Empty>Nothing logged.</Empty> : (
          <ul className="grid gap-1 text-sm">
            {items.map(entry => (
              <li key={entry.id} className="grid gap-1 border-t border-line py-2 sm:grid-cols-[170px_160px_1fr]">
                <span className="text-muted">{when(entry.createdAt)}</span>
                <span className="font-bold">{entry.type.replaceAll('_', ' ')}</span>
                <span className="break-words">{[entry.email, entry.ip, entry.message].filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </section>
  );
}

// UC11. The API checks the admin role on every request; this page only arranges the tools.
export function Admin() {
  return (
    <>
      <PageHead title="Admin">Manage accounts and recipe data, and review security events. Users' kitchens stay private unless they allow support access.</PageHead>
      <div className="grid gap-5">
        <Stats />
        <Users />
        <Substitutions />
        <Logs />
      </div>
    </>
  );
}
