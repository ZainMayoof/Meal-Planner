import {jest} from '@jest/globals';
import request from 'supertest';
import {load} from '../../../catalogue/src/io.mjs';
import {Recipe} from '../../../catalogue/src/models.mjs';
import {createApp} from '../../src/app.js';
import {refreshCatalogue} from '../../src/catalogue/cache.js';
import {readConfig} from '../../src/config.js';
import {InventoryItem} from '../../src/models/InventoryItem.js';
import {MealPlan} from '../../src/models/MealPlan.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(readConfig({}), {clock: () => new Date('2026-12-06T09:00:00Z')});
const recipe = load().recipes.find(item => item.id === 'cooked-34');
const lentilSoup = recipe.ingredients.filter(line => line.ingredientId !== 'water');

const as = user => ({
  post: (url, body = {}) => request(app).post(url).set('X-User-Id', user.id).send(body),
  patch: (url, body) => request(app).patch(url).set('X-User-Id', user.id).send(body)
});
const stored = id => MealPlan.findById(id).lean();
const lotsOf = user => InventoryItem.find({userId: user._id}).lean();
const gramsById = lots => Object.fromEntries(lots.map(lot => [lot.ingredientId, lot.grams]));

// A plan whose first lunch is the lentil soup, for a household of `servings`.
async function setup({stock = 0, servings = 2} = {}) {
  const user = await User.create({name: 'Cook', preferences: {householdServings: servings}});
  const plan = (await as(user).post('/api/meal-plans/generate').expect(201)).body;
  const lunch = plan.meals.find(meal => meal.slot === 'lunch');
  const base = `/api/meal-plans/${plan.id}/meals/${lunch.id}`;
  await as(user).patch(base, {recipeId: 'cooked-34', revision: 0}).expect(200);
  if (stock) {
    await InventoryItem.insertMany(lentilSoup.map(line => ({
      userId: user._id, ingredientId: line.ingredientId, name: line.ingredientId.padEnd(2, '_'),
      quantity: stock, unit: 'g', grams: stock, expiryDate: '2026-12-20'
    })));
  }
  return {user, plan, base, mealId: lunch.id, planUrl: `/api/meal-plans/${plan.id}`};
}
const mealOf = (body, id) => body.plan.meals.find(meal => meal.id === id);

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
  await MealPlan.init();
});
afterAll(stopDb);

test('cooking deducts the scaled grams', async () => {
  const {user, base, mealId} = await setup({stock: 1000, servings: 4});
  const {body} = await as(user).post(`${base}/cook`).expect(200);
  expect(body.alreadyCooked).toBe(false);
  expect(mealOf(body, mealId)).toMatchObject({status: 'cooked', shortfall: []});
  const left = gramsById(await lotsOf(user));
  for (const line of lentilSoup) expect(left[line.ingredientId]).toBe(1000 - line.grams * 2);
  expect(left.lentil).toBe(700);
});

test('cooking twice at once deducts once', async () => {
  const {user, base} = await setup({stock: 1000});
  const results = await Promise.all([as(user).post(`${base}/cook`), as(user).post(`${base}/cook`)]);
  expect(results.map(result => result.status)).toEqual([200, 200]);
  expect(results.map(result => result.body.alreadyCooked).sort()).toEqual([false, true]);
  expect(gramsById(await lotsOf(user)).lentil).toBe(850);
});

test('an empty fridge records a shortfall', async () => {
  const {user, base, mealId} = await setup();
  const {body} = await as(user).post(`${base}/cook`).expect(200);
  const meal = mealOf(body, mealId);
  expect(meal.deductions).toEqual([]);
  expect(meal.shortfall).toHaveLength(lentilSoup.length);
  expect(await InventoryItem.countDocuments({userId: user._id, grams: {$lt: 0}})).toBe(0);
});

test('earliest and expired lots are used first, then reset restores them', async () => {
  const {user, base, mealId} = await setup();
  const lot = (grams, quantity, unit, expiryDate) =>
    ({userId: user._id, ingredientId: 'lentil', name: 'Lentils', grams, quantity, unit, expiryDate});
  await InventoryItem.create([lot(100, 0.1, 'kg', '2026-12-01'), lot(400, 400, 'g', '2026-12-20')]);

  await as(user).post(`${base}/cook`).expect(200);
  let lots = await InventoryItem.find({userId: user._id}).sort({expiryDate: 1}).lean();
  expect(lots.map(item => [item.grams, item.status])).toEqual([[0, 'empty'], [350, 'active']]);

  const {body} = await as(user).post(`${base}/reset`).expect(200);
  expect(mealOf(body, mealId)).toMatchObject({status: 'planned', deductions: [], shortfall: []});
  lots = await InventoryItem.find({userId: user._id}).sort({expiryDate: 1}).lean();
  expect(lots.map(item => [item.grams, item.quantity, item.status])).toEqual([[100, 0.1, 'active'], [400, 400, 'active']]);
  await as(user).post(`${base}/reset`).expect(200);
  expect(gramsById(await lotsOf(user)).lentil).toBeLessThanOrEqual(400);
});

test('reset reports stock from a deleted lot', async () => {
  const {user, base} = await setup({stock: 1000});
  await as(user).post(`${base}/cook`).expect(200);
  await InventoryItem.deleteOne({userId: user._id, ingredientId: 'lentil'});
  const {body} = await as(user).post(`${base}/reset`).expect(200);
  expect(body.unrestored).toEqual([{ingredientId: 'lentil', grams: 150}]);
});

test('skip changes no stock, and a cooked meal cannot be skipped', async () => {
  const {user, base, mealId} = await setup({stock: 1000});
  const {body} = await as(user).post(`${base}/skip`).expect(200);
  expect(mealOf(body, mealId).status).toBe('skipped');
  expect(gramsById(await lotsOf(user)).lentil).toBe(1000);
  await as(user).post(`${base}/cook`).expect(200);
  await as(user).post(`${base}/skip`).expect(409);
});

test('another user cannot cook, reset or replan, and nothing changes', async () => {
  const {user, plan, base, planUrl} = await setup({stock: 1000});
  const other = await User.create({name: 'Other'});
  const state = async () => ({plan: await stored(plan.id), lots: await lotsOf(user)});
  const refused = async () => {
    const before = await state();
    for (const url of [`${base}/cook`, `${base}/skip`, `${base}/reset`, `${planUrl}/replan`]) {
      await as(other).post(url).expect(404);
    }
    expect(await state()).toEqual(before);
  };
  await refused();
  // Again with a cooked meal, where reset has stock to give back.
  await as(user).post(`${base}/cook`).expect(200);
  await refused();
});

test('replan keeps locked and cooked meals identical', async () => {
  const {user, plan, base, planUrl} = await setup({stock: 1000});
  await as(user).post(`${base}/cook`).expect(200);
  const locked = plan.meals[5];
  await as(user).patch(`${planUrl}/meals/${locked.id}`, {locked: true, revision: 2}).expect(200);
  const before = await stored(plan.id);
  const keptBefore = before.meals.filter(meal => meal.locked || meal.status === 'cooked');

  const {body} = await as(user).post(`${planUrl}/replan`, {seed: 5}).expect(200);
  expect(body).toMatchObject({keptCount: 2, replacedCount: 19});
  const after = await stored(plan.id);
  expect(after.meals).toHaveLength(21);
  for (const meal of keptBefore) {
    expect(after.meals.find(item => String(item._id) === String(meal._id))).toEqual(meal);
  }
});

test('fromDate keeps earlier meals', async () => {
  const {user, planUrl} = await setup();
  const {body} = await as(user).post(`${planUrl}/replan`, {fromDate: '2026-12-09'}).expect(200);
  expect(body).toMatchObject({keptCount: 9, replacedCount: 12});
  await as(user).post(`${planUrl}/replan`, {fromDate: '2026-12-05'}).expect(400);
});

test('an infeasible replan leaves the plan unchanged', async () => {
  const {user, plan, planUrl} = await setup();
  const before = await stored(plan.id);
  await as(user).patch('/api/me/preferences', {diet: 'vegan'}).expect(200);
  const {body} = await as(user).post(`${planUrl}/replan`).expect(422);
  expect(body.error.code).toBe('PLAN_INFEASIBLE');
  expect(await stored(plan.id)).toEqual(before);
});

test('a failing replan leaves the plan unchanged', async () => {
  const {user, plan, planUrl} = await setup();
  const before = await stored(plan.id);
  const find = jest.spyOn(InventoryItem, 'find').mockImplementation(() => { throw new Error('boom'); });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await as(user).post(`${planUrl}/replan`).expect(500);
  } finally {
    find.mockRestore();
    log.mockRestore();
  }
  expect(await stored(plan.id)).toEqual(before);
});

test('a stale revision cannot replan', async () => {
  const {user, planUrl} = await setup();
  await as(user).post(`${planUrl}/replan`, {revision: 0}).expect(409);
  await as(user).post(`${planUrl}/replan`, {revision: 1}).expect(200);
});

test('a late retry with an old revision does not act again', async () => {
  const {user, base} = await setup({stock: 1000});
  await as(user).post(`${base}/cook`, {revision: 1}).expect(200);
  expect((await as(user).post(`${base}/cook`, {revision: 1}).expect(200)).body.alreadyCooked).toBe(true);
  await as(user).post(`${base}/reset`, {revision: 2}).expect(200);
  await as(user).post(`${base}/cook`, {revision: 1}).expect(409);
  expect(gramsById(await lotsOf(user)).lentil).toBe(1000);
  await as(user).post(`${base}/cook`, {revision: 3}).expect(200);
  await as(user).post(`${base}/reset`, {revision: 2}).expect(409);
  expect(gramsById(await lotsOf(user)).lentil).toBe(850);
});

test('reset joins a replacement lot instead of duplicating it', async () => {
  const {user, base} = await setup();
  const lentils = {userId: user._id, ingredientId: 'lentil', name: 'Lentils', unit: 'g', expiryDate: '2026-12-20'};
  await InventoryItem.create({...lentils, quantity: 150, grams: 150});
  await as(user).post(`${base}/cook`).expect(200);
  await InventoryItem.create({...lentils, quantity: 200, grams: 200});
  await as(user).post(`${base}/reset`).expect(200);
  const active = await InventoryItem.find({userId: user._id, status: 'active'}).lean();
  expect(active.map(lot => [lot.grams, lot.quantity])).toEqual([[350, 350]]);
});

test('a fridge change during replanning is refused', async () => {
  const {user, plan, planUrl} = await setup({stock: 1000});
  const before = await stored(plan.id);
  const original = InventoryItem.find.bind(InventoryItem);
  let calls = 0;
  const find = jest.spyOn(InventoryItem, 'find').mockImplementation((...args) => {
    calls += 1;
    return calls === 1 ? original(...args) : {lean: () => Promise.resolve([])};
  });
  try {
    const {body} = await as(user).post(`${planUrl}/replan`).expect(409);
    expect(body.error.message).toMatch(/fridge changed/);
  } finally {
    find.mockRestore();
  }
  expect(await stored(plan.id)).toEqual(before);
});

test('a recipe removed from the catalogue does not break the plan', async () => {
  const {user, base, planUrl, mealId} = await setup({stock: 1000});
  const removed = await Recipe.findOneAndDelete({id: 'cooked-34'}).lean();
  await refreshCatalogue();
  try {
    const cook = await as(user).post(`${base}/cook`).expect(409);
    expect(cook.body.error.message).toMatch(/no longer available/);
    expect(gramsById(await lotsOf(user)).lentil).toBe(1000);
    const shown = await request(app).get('/api/meal-plans/current').set('X-User-Id', user.id).expect(200);
    expect(shown.body.warnings.map(warning => warning.code)).toContain('RECIPE_UNAVAILABLE');
    await as(user).patch(base, {locked: true, revision: 1}).expect(200);
    const {body} = await as(user).post(`${planUrl}/replan`).expect(200);
    expect(mealOf(body, mealId).recipeId).toBe('cooked-34');
  } finally {
    await Recipe.collection.insertOne(removed);
    await refreshCatalogue();
  }
});
