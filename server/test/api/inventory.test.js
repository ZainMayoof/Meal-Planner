import {bearer, testConfig} from '../helpers/auth.js';
import request from 'supertest';
import {seedDemo} from '../../scripts/seed-demo.js';
import {createApp} from '../../src/app.js';
import {InventoryItem} from '../../src/models/InventoryItem.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const clock = () => new Date('2026-12-07T09:00:00Z');
const app = createApp(testConfig(), {clock});
let alice;
let bob;

const as = user => ({
  get: url => request(app).get(url).set(bearer(user.id)),
  post: (url, body) => request(app).post(url).set(bearer(user.id)).send(body),
  patch: (url, body) => request(app).patch(url).set(bearer(user.id)).send(body),
  delete: url => request(app).delete(url).set(bearer(user.id))
});
const milk = {ingredientId: 'milk', name: 'Milk', quantity: 1, unit: 'L', expiryDate: '2026-12-10', category: 'Dairy'};

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
});
beforeEach(async () => {
  await Promise.all([User.deleteMany({}), InventoryItem.deleteMany({})]);
  [alice, bob] = await User.create([{name: 'Alice'}, {name: 'Bob'}]);
});
afterAll(stopDb);

test('preferences update partially and reject invalid values with details', async () => {
  const {body} = await as(alice).patch('/api/me/preferences', {weeklyBudgetBhd: 25}).expect(200);
  expect(body.preferences).toMatchObject({weeklyBudgetBhd: 25, diet: 'balanced', dailyCalorieTarget: 2000});
  const invalid = await as(alice).patch('/api/me/preferences', {weeklyBudgetBhd: '40 BD', dailyCalorieTarget: 100}).expect(400);
  expect(invalid.body.error.details.map(detail => detail.field).sort()).toEqual(['dailyCalorieTarget', 'weeklyBudgetBhd']);
  expect((await as(alice).get('/api/me').expect(200)).body.preferences.weeklyBudgetBhd).toBe(25);
});

test('same expiry merges, different expiry makes a new lot', async () => {
  await as(alice).post('/api/inventory', milk).expect(201);
  const merged = await as(alice).post('/api/inventory', {...milk, quantity: 500, unit: 'ml'}).expect(200);
  expect(merged.body).toMatchObject({merged: true, item: {grams: 1545, quantity: 1545, unit: 'g'}});
  await as(alice).post('/api/inventory', {...milk, expiryDate: '2026-12-20'}).expect(201);
  const {body} = await as(alice).get('/api/inventory').expect(200);
  expect(body.items.map(item => [item.expiryDate, item.daysToExpiry, item.expiryState]))
    .toEqual([['2026-12-10', 3, 'soon'], ['2026-12-20', 13, 'ok']]);
  expect((await as(alice).get('/api/inventory?expiringWithinDays=3').expect(200)).body.items).toHaveLength(1);
});

test('past expiry and unknown ingredient are rejected', async () => {
  await as(alice).post('/api/inventory', {...milk, expiryDate: '2026-12-06'}).expect(400);
  await as(alice).post('/api/inventory', {...milk, ingredientId: 'nope'}).expect(400);
});

test('using stock to zero keeps an empty lot', async () => {
  const {body} = await as(alice).post('/api/inventory', milk).expect(201);
  const url = `/api/inventory/${body.item.id}/use`;
  const half = await as(alice).post(url, {quantity: 500, unit: 'ml'}).expect(200);
  expect(half.body).toMatchObject({usedGrams: 515, item: {grams: 515, quantity: 0.5, status: 'active'}});
  const rest = await as(alice).post(url, {quantity: 5, unit: 'L'}).expect(200);
  expect(rest.body).toMatchObject({usedGrams: 515, item: {grams: 0, quantity: 0, status: 'empty'}});
  expect((await as(alice).get('/api/inventory').expect(200)).body.items).toHaveLength(0);
  expect((await as(alice).get('/api/inventory?status=empty').expect(200)).body.items).toHaveLength(1);
});

test('free-text items are only used in their own unit', async () => {
  const {body} = await as(alice).post('/api/inventory', {name: 'Tofu', quantity: 2, unit: 'boxes', expiryDate: '2026-12-10'}).expect(201);
  expect(body.item.grams).toBeNull();
  await as(alice).post(`/api/inventory/${body.item.id}/use`, {quantity: 100, unit: 'g'}).expect(422);
  const used = await as(alice).post(`/api/inventory/${body.item.id}/use`, {quantity: 1, unit: 'boxes'}).expect(200);
  expect(used.body.item.quantity).toBe(1);
});

test('editing recomputes grams and delete removes the lot', async () => {
  const {body} = await as(alice).post('/api/inventory', milk).expect(201);
  const url = `/api/inventory/${body.item.id}`;
  expect((await as(alice).patch(url, {quantity: 2}).expect(200)).body.grams).toBe(2060);
  await as(alice).delete(url).expect(204);
  await as(alice).delete(url).expect(404);
});

test('another user gets 404 for the item', async () => {
  const {body} = await as(alice).post('/api/inventory', milk).expect(201);
  const url = `/api/inventory/${body.item.id}`;
  expect((await as(bob).get('/api/inventory?status=all').expect(200)).body.items).toEqual([]);
  await as(bob).patch(url, {quantity: 9}).expect(404);
  await as(bob).post(`${url}/use`, {quantity: 1, unit: 'L'}).expect(404);
  await as(bob).delete(url).expect(404);
  expect((await InventoryItem.findById(body.item.id).lean()).grams).toBe(1030);
});

test('demo seed can be run twice', async () => {
  await seedDemo({clock});
  const {userId, lots} = await seedDemo({clock});
  expect(await InventoryItem.countDocuments({userId})).toBe(lots);
  expect(await InventoryItem.countDocuments({userId, expiryDate: {$in: ['2026-12-08', '2026-12-09']}})).toBe(3);
});

test('changing the unit needs a quantity in that unit', async () => {
  const {body} = await as(alice).post('/api/inventory', milk).expect(201);
  const url = `/api/inventory/${body.item.id}`;
  await as(alice).patch(url, {unit: 'ml'}).expect(400);
  expect((await InventoryItem.findById(body.item.id).lean()).grams).toBe(1030);
  expect((await as(alice).patch(url, {unit: 'ml', quantity: 1000}).expect(200)).body.grams).toBe(1030);
});

test('refuses absurd amounts and far-off expiry dates, so stock maths stays finite', async () => {
  const huge = await as(alice).post('/api/inventory', {...milk, quantity: 1e308}).expect(400);
  expect(huge.body.error.details[0].field).toBe('quantity');
  const far = await as(alice).post('/api/inventory', {...milk, expiryDate: '9999-12-31'}).expect(400);
  expect(far.body.error.details).toEqual([{field: 'expiryDate', message: 'Expiry date must be within 10 years.'}]);
  await as(alice).post('/api/inventory', {...milk, expiryDate: '2036-12-01'}).expect(201);
  expect(await InventoryItem.countDocuments({userId: alice._id})).toBe(1);
});

test('free-text items merge when the name, unit and expiry match', async () => {
  const tofu = {name: 'Tofu', quantity: 1, unit: 'boxes', expiryDate: '2026-12-12', category: 'Dairy'};
  await as(alice).post('/api/inventory', tofu).expect(201);
  const merged = await as(alice).post('/api/inventory', {...tofu, name: ' tofu '}).expect(200);
  expect(merged.body).toMatchObject({merged: true, item: {name: 'Tofu', quantity: 2, unit: 'boxes', grams: null}});
  await as(alice).post('/api/inventory', {...tofu, name: 'Tofu (silken)'}).expect(201);
  await as(alice).post('/api/inventory', {...tofu, unit: 'g', quantity: 400}).expect(201);
  expect(await InventoryItem.countDocuments({userId: alice._id})).toBe(3);
});

test('ingredient search suggests the fridge category', async () => {
  const {body} = await request(app).get('/api/ingredients?q=chicken').expect(200);
  expect(body[0]).toMatchObject({id: 'chicken', category: 'Meat & Fish'});
});
