import request from 'supertest';
import {createApp} from '../../src/app.js';
import {readConfig} from '../../src/config.js';
import {MealPlan} from '../../src/models/MealPlan.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(readConfig({}), {clock: () => new Date('2026-12-06T09:00:00Z')});
const as = user => ({
  get: url => request(app).get(url).set('X-User-Id', user.id),
  post: (url, body = {}) => request(app).post(url).set('X-User-Id', user.id).send(body),
  patch: (url, body) => request(app).patch(url).set('X-User-Id', user.id).send(body)
});
const mealUrl = (plan, meal) => `/api/meal-plans/${plan.id}/meals/${meal.id}`;

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
  await MealPlan.init();
});
afterAll(stopDb);

test('generate, then conflict without overwrite', async () => {
  const user = await User.create({name: 'Planner'});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(201);
  expect(body).toMatchObject({weekStart: '2026-12-06', revision: 0, budget: {priceIsEstimate: true}});
  expect(body.meals).toHaveLength(21);
  expect(body.days.map(day => day.weekday)).toEqual(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']);
  await as(user).post('/api/meal-plans/generate').expect(409);
  expect((await as(user).get('/api/meal-plans/current').expect(200)).body.id).toBe(body.id);
  expect((await as(user).get('/api/meal-plans/week/2026-12-06').expect(200)).body.id).toBe(body.id);
  await as(user).get('/api/meal-plans/week/2026-12-13').expect(404);
  await as(user).post('/api/meal-plans/generate', {weekStart: '2026-12-07'}).expect(400);
});

test('overwrite keeps locked meals', async () => {
  const user = await User.create({name: 'Locker'});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(201);
  const meal = body.meals[4];
  await as(user).patch(mealUrl(body, meal), {locked: true, revision: 0}).expect(200);
  const next = (await as(user).post('/api/meal-plans/generate', {overwrite: true, seed: 3}).expect(201)).body;
  expect(next.revision).toBe(2);
  expect(next.meals.find(item => item.id === meal.id)).toMatchObject({recipeId: meal.recipeId, locked: true});
});

test('infeasible preferences give 422 with the failed constraints', async () => {
  const user = await User.create({name: 'Vegan', preferences: {diet: 'vegan'}});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(422);
  expect(body.error.code).toBe('PLAN_INFEASIBLE');
  expect(body.error.details[0].slot).toBe('breakfast');
});

test('an allergen needs acknowledgement', async () => {
  const user = await User.create({name: 'Allergic', preferences: {allergies: ['milk']}});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(201);
  const url = mealUrl(body, body.meals[0]);
  const blocked = await as(user).patch(url, {recipeId: 'cooked-01', revision: 0}).expect(422);
  expect(blocked.body.error.code).toBe('ALLERGEN_CONFLICT');
  const allowed = await as(user).patch(url, {recipeId: 'cooked-01', acknowledgeAllergen: true, revision: 0}).expect(200);
  expect(allowed.body.meals[0]).toMatchObject({recipeId: 'cooked-01', source: 'manual'});
  expect(allowed.body.warnings.map(warning => warning.code)).toContain('ALLERGEN_CONFLICT');
});

test('a diet mismatch is saved with a warning', async () => {
  const user = await User.create({name: 'Veggie', preferences: {diet: 'vegetarian'}});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(201);
  const dinner = body.meals.find(meal => meal.slot === 'dinner');
  const chicken = (await as(user).get('/api/recipes?q=chicken&meal=dinner').expect(200)).body.items[0];
  const updated = await as(user).patch(mealUrl(body, dinner), {recipeId: chicken.id, revision: 0}).expect(200);
  expect(updated.body.warnings.map(warning => warning.code)).toContain('DIET_MISMATCH');
  await as(user).patch(mealUrl(body, dinner), {recipeId: 'cooked-01', revision: 1}).expect(400);
});

test('stale revision and other users are refused', async () => {
  const [owner, other] = await User.create([{name: 'Owner'}, {name: 'Other'}]);
  const {body} = await as(owner).post('/api/meal-plans/generate').expect(201);
  const url = mealUrl(body, body.meals[0]);
  await as(owner).patch(url, {servings: 4, revision: 0}).expect(200);
  const stale = await as(owner).patch(url, {servings: 3, revision: 0}).expect(409);
  expect(stale.body.error.message).toMatch(/reload/);
  expect((await as(owner).get(`${url}/suggestions?limit=3`).expect(200)).body.items).toHaveLength(3);
  await as(other).patch(url, {locked: true, revision: 1}).expect(404);
  await as(owner).patch(url, {locked: true}).expect(400);
  await as(other).get(`${url}/suggestions`).expect(404);
});

test('a new allergy is flagged on an existing plan', async () => {
  const user = await User.create({name: 'Later'});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(201);
  expect(body.warnings.map(warning => warning.code)).not.toContain('ALLERGEN_CONFLICT');
  await as(user).patch('/api/me/preferences', {allergies: ['egg', 'milk', 'wheat']}).expect(200);
  const current = (await as(user).get('/api/meal-plans/current').expect(200)).body;
  expect(current.warnings.map(warning => warning.code)).toContain('ALLERGEN_CONFLICT');
});

test('past meals cannot be edited', async () => {
  const user = await User.create({name: 'History'});
  const {body} = await as(user).post('/api/meal-plans/generate').expect(201);
  const later = createApp(readConfig({}), {clock: () => new Date('2026-12-08T09:00:00Z')});
  await request(later).patch(mealUrl(body, body.meals[0])).set('X-User-Id', user.id)
    .send({servings: 3, revision: 0}).expect(409);
});
