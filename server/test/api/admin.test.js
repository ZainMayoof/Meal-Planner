import request from 'supertest';
import {createApp} from '../../src/app.js';
import {AuditLog} from '../../src/models/AuditLog.js';
import {InventoryItem} from '../../src/models/InventoryItem.js';
import {Substitution} from '../../src/models/Substitution.js';
import {User} from '../../src/models/User.js';
import {bearer, testConfig} from '../helpers/auth.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(testConfig());
let admin;
let cook;

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
});
beforeEach(async () => {
  await User.deleteMany({});
  [admin, cook] = await User.create([
    {name: 'Admin', email: 'admin@example.com', role: 'admin'},
    {name: 'Cook', email: 'cook@example.com', preferences: {diet: 'vegan', allergies: ['milk']}}
  ]);
});
afterAll(stopDb);

const as = user => ({
  get: url => request(app).get(url).set(bearer(user)),
  post: (url, body = {}) => request(app).post(url).set(bearer(user)).send(body),
  patch: (url, body) => request(app).patch(url).set(bearer(user)).send(body),
  delete: url => request(app).delete(url).set(bearer(user))
});

test('a normal user is denied every admin route, and the attempt is logged (UC11)', async () => {
  for (const [method, url] of [['get', '/api/admin/stats'], ['get', '/api/admin/users'], ['get', '/api/admin/logs'],
    ['patch', `/api/admin/users/${admin.id}`], ['delete', `/api/admin/users/${admin.id}`], ['get', '/api/admin/substitutions']]) {
    const {body} = await as(cook)[method](url, {disabled: true}).expect(403);
    expect(body.error.code).toBe('FORBIDDEN');
  }
  expect((await User.findById(admin.id).lean()).disabled).toBe(false);
  expect(await AuditLog.countDocuments({type: 'forbidden', userId: cook._id})).toBeGreaterThan(0);
});

test('the role is read from the database, so a demotion applies at once', async () => {
  const headers = bearer(admin);
  await User.create({name: 'Second', email: 'second@example.com', role: 'admin'});
  await User.updateOne({_id: admin._id}, {role: 'user'});
  await request(app).get('/api/admin/users').set(headers).expect(403);
});

test('lists accounts without private data, with literal search', async () => {
  const {body} = await as(admin).get('/api/admin/users').expect(200);
  expect(body.total).toBe(2);
  const listed = body.items.find(item => item.email === 'cook@example.com');
  expect(listed).toMatchObject({name: 'Cook', role: 'user', disabled: false, supportAccess: false});
  expect(listed.preferences).toBeUndefined();
  expect(listed.passwordHash).toBeUndefined();

  expect((await as(admin).get('/api/admin/users?q=COOK').expect(200)).body.total).toBe(1);
  expect((await as(admin).get('/api/admin/users?q=.*').expect(200)).body.total).toBe(0);
});

test('disables an account and ends its sessions', async () => {
  const cookHeaders = bearer(cook);
  const {body} = await as(admin).patch(`/api/admin/users/${cook.id}`, {disabled: true}).expect(200);
  expect(body.disabled).toBe(true);
  await request(app).get('/api/me').set(cookHeaders).expect(401);
  await as(admin).patch(`/api/admin/users/${cook.id}`, {disabled: false}).expect(200);
  expect(await AuditLog.countDocuments({type: 'admin_user_updated'})).toBe(2);
});

test('promotes a user, and validates changes', async () => {
  await as(admin).patch(`/api/admin/users/${cook.id}`, {role: 'admin'}).expect(200);
  await as(cook).get('/api/admin/stats').expect(200);
  await as(admin).patch(`/api/admin/users/${cook.id}`, {role: 'owner'}).expect(400);
  await as(admin).patch(`/api/admin/users/${cook.id}`, {email: 'x@y.co'}).expect(400);
  await as(admin).patch('/api/admin/users/not-an-id', {disabled: true}).expect(400);
  await as(admin).patch('/api/admin/users/0123456789abcdef01234567', {disabled: true}).expect(404);
});

test('an admin cannot lock themself out, and one admin always remains', async () => {
  await as(admin).patch(`/api/admin/users/${admin.id}`, {disabled: true}).expect(409);
  await as(admin).patch(`/api/admin/users/${admin.id}`, {role: 'user'}).expect(409);
  await as(admin).delete(`/api/admin/users/${admin.id}`).expect(409);

  const other = await User.create({name: 'Other Admin', email: 'other@example.com', role: 'admin'});
  await as(other).patch(`/api/admin/users/${admin.id}`, {role: 'user'}).expect(200);
  // "other" is now the only admin; nobody else can remove them.
  const {body} = await as(other).delete(`/api/admin/users/${admin.id}`).expect(204);
  expect(body).toEqual({});
});

test('the last admin cannot delete their own account', async () => {
  const self = await User.findById(admin.id);
  self.passwordHash = await (await import('../../src/security/passwords.js')).hashPassword('admin-pass-1', 4);
  await self.save();
  await request(app).delete('/api/me').set(bearer(admin)).send({password: 'admin-pass-1'}).expect(409);
});

test('deletes an account with its data', async () => {
  await InventoryItem.create({userId: cook._id, name: 'Rice', quantity: 1, unit: 'kg', expiryDate: '2030-01-01', category: 'Pantry'});
  await as(admin).delete(`/api/admin/users/${cook.id}`).expect(204);
  expect(await User.exists({_id: cook._id})).toBeNull();
  expect(await InventoryItem.countDocuments({userId: cook._id})).toBe(0);
});

test('private data needs the user to grant support access, and each view is logged', async () => {
  await InventoryItem.create({userId: cook._id, name: 'Rice', quantity: 1, unit: 'kg', expiryDate: '2030-01-01', category: 'Pantry'});
  expect((await as(admin).get(`/api/admin/users/${cook.id}/support`).expect(403)).body.error.code).toBe('SUPPORT_ACCESS_REQUIRED');

  await request(app).put('/api/me/support-access').set(bearer(cook)).send({days: 1}).expect(200);
  const {body} = await as(admin).get(`/api/admin/users/${cook.id}/support`).expect(200);
  expect(body.preferences.diet).toBe('vegan');
  expect(body.inventory).toEqual([{name: 'Rice', quantity: 1, unit: 'kg', expiryDate: '2030-01-01', category: 'Pantry'}]);
  expect(await AuditLog.countDocuments({type: 'admin_support_view', userId: admin._id})).toBe(1);

  await request(app).put('/api/me/support-access').set(bearer(cook)).send({days: 0}).expect(200);
  await as(admin).get(`/api/admin/users/${cook.id}/support`).expect(403);
});

test('stats and logs', async () => {
  const stats = (await as(admin).get('/api/admin/stats').expect(200)).body;
  expect(stats.users).toMatchObject({total: 2, admins: 1, disabled: 0});
  expect(stats.catalogue.recipes).toBe(40);

  await AuditLog.create({type: 'login_failed', email: 'x@example.com'});
  const {body} = await as(admin).get('/api/admin/logs?type=login_failed').expect(200);
  expect(body.items[0]).toMatchObject({type: 'login_failed', email: 'x@example.com'});
  await as(admin).get('/api/admin/logs?type=nonsense').expect(400);
});

test('maintains substitution data with validation', async () => {
  await Substitution.deleteMany({});
  const {body: created} = await as(admin).post('/api/admin/substitutions', {ingredientId: 'milk', substituteId: 'yogurt', ratio: 1.2, note: 'In baking'}).expect(201);
  expect(created).toMatchObject({ingredientId: 'milk', substituteId: 'yogurt', ratio: 1.2});
  await as(admin).post('/api/admin/substitutions', {ingredientId: 'milk', substituteId: 'yogurt'}).expect(409);
  await as(admin).post('/api/admin/substitutions', {ingredientId: 'milk', substituteId: 'milk'}).expect(400);
  const unknown = (await as(admin).post('/api/admin/substitutions', {ingredientId: 'milk', substituteId: 'unicorn'}).expect(400)).body;
  expect(unknown.error.details).toEqual([{field: 'substituteId', message: 'Not in the catalogue.'}]);

  expect((await as(admin).get('/api/admin/substitutions').expect(200)).body.items).toHaveLength(1);
  await as(admin).delete(`/api/admin/substitutions/${created.id}`).expect(204);
  await as(admin).delete(`/api/admin/substitutions/${created.id}`).expect(404);
});
