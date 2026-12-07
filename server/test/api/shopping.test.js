import request from 'supertest';
import {Product} from '../../../catalogue/src/models.mjs';
import {createApp} from '../../src/app.js';
import {readConfig} from '../../src/config.js';
import {InventoryItem} from '../../src/models/InventoryItem.js';
import {MealPlan} from '../../src/models/MealPlan.js';
import {ShoppingList} from '../../src/models/ShoppingList.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(readConfig({}), {clock: () => new Date('2026-12-06T09:00:00Z')});
const as = user => ({
  get: url => request(app).get(url).set('X-User-Id', user.id),
  post: (url, body = {}) => request(app).post(url).set('X-User-Id', user.id).send(body),
  patch: (url, body) => request(app).patch(url).set('X-User-Id', user.id).send(body)
});
const buy = {purchased: true, addToInventory: true, expiryDate: '2026-12-30'};

async function planned(preferences) {
  const user = await User.create({name: 'Shopper', preferences});
  await as(user).post('/api/meal-plans/generate').expect(201);
  return user;
}

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
  await Promise.all([MealPlan.init(), ShoppingList.init()]);
});
afterAll(stopDb);

test('buying with addToInventory covers the need and keeps the row checked', async () => {
  const user = await planned();
  const before = (await as(user).get('/api/shopping-list').expect(200)).body;
  const item = before.items[0];
  await as(user).patch(`/api/shopping-list/items/${item.ingredientId}`, buy).expect(200);

  const after = (await as(user).get('/api/shopping-list').expect(200)).body;
  const row = after.items.find(entry => entry.ingredientId === item.ingredientId);
  expect(row).toMatchObject({purchased: true, neededGrams: 0, packs: item.packs, estCostBhd: item.estCostBhd});
  expect(after.totals).toMatchObject({toBuyCount: before.totals.toBuyCount - 1, purchasedCostBhd: item.estCostBhd});
  const budget = (await as(user).get('/api/budget').expect(200)).body;
  expect(budget.spentBhd).toBe(item.estCostBhd);
  expect(budget.providers).toEqual([{name: 'Talabat Mart', itemsPriced: after.items.length, itemsMissingPrice: 0}]);
  expect(budget.note).toBe('Talabat Mart listing prices observed 2026-12-05; not live checkout prices.');
});

test('stock is added once, and unchecking keeps it', async () => {
  const user = await planned();
  const item = (await as(user).get('/api/shopping-list').expect(200)).body.items[0];
  const url = `/api/shopping-list/items/${item.ingredientId}`;
  const product = (await as(user).get(`/api/ingredients?limit=100`).expect(200)).body
    .find(entry => entry.id === item.ingredientId).product;
  const results = await Promise.all([as(user).patch(url, buy), as(user).patch(url, buy)]);
  expect(results.every(result => [200, 409].includes(result.status))).toBe(true);
  await as(user).patch(url, buy).expect(200);
  expect(await InventoryItem.countDocuments({userId: user._id})).toBe(1);
  const [lot] = await InventoryItem.find({userId: user._id}).lean();
  // One purchase only: merged duplicates would still be a single lot, so check the grams.
  const {usableGrams} = await Product.findOne({name: product.name}).lean();
  expect(lot.grams).toBe(item.packs * usableGrams);
  await as(user).patch(url, {purchased: false}).expect(200);
  expect((await InventoryItem.findById(lot._id).lean()).grams).toBe(lot.grams);
});

test('invalid requests change nothing', async () => {
  const user = await planned();
  const {ingredientId} = (await as(user).get('/api/shopping-list').expect(200)).body.items[0];
  const url = `/api/shopping-list/items/${ingredientId}`;
  await as(user).patch(url, {purchased: true, addToInventory: true}).expect(400);
  await as(user).patch(url, {...buy, expiryDate: '2026-12-01'}).expect(400);
  await as(user).patch('/api/shopping-list/items/water', {purchased: true}).expect(404);
  expect(await ShoppingList.countDocuments({userId: user._id})).toBe(0);
});

test('a covered plan says everything is in stock', async () => {
  const user = await planned();
  const {items} = (await as(user).get('/api/shopping-list').expect(200)).body;
  await InventoryItem.insertMany(items.map(item => ({
    userId: user._id, ingredientId: item.ingredientId, name: item.name, quantity: item.neededGrams,
    unit: 'g', grams: item.neededGrams, expiryDate: '2026-12-31'
  })));
  const {body} = await as(user).get('/api/shopping-list').expect(200);
  expect(body.items).toEqual([]);
  expect(body.message).toBe('Everything is in stock.');
});

test('weeks without a plan and bad dates', async () => {
  const user = await User.create({name: 'Empty'});
  await as(user).get('/api/shopping-list').expect(404);
  await as(user).get('/api/budget?weekStart=2026-12-07').expect(400);
});

test('a checked item can be added to the fridge later, once', async () => {
  const user = await planned();
  const item = (await as(user).get('/api/shopping-list').expect(200)).body.items[0];
  const url = `/api/shopping-list/items/${item.ingredientId}`;
  const grams = async () => (await InventoryItem.find({userId: user._id}).lean()).map(lot => lot.grams);

  await as(user).patch(url).send({purchased: true}).expect(200);
  expect(await grams()).toEqual([]);
  const add = {purchased: true, addToInventory: true, expiryDate: '2027-01-01'};
  await as(user).patch(url).send(add).expect(200);
  const added = await grams();
  expect(added).toHaveLength(1);
  await as(user).patch(url).send(add).expect(200);
  expect(await grams()).toEqual(added);
});
