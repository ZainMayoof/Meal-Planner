import request from 'supertest';
import {seedDemo} from '../../scripts/seed-demo.js';
import {createApp} from '../../src/app.js';
import {readConfig} from '../../src/config.js';
import {MealPlan} from '../../src/models/MealPlan.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const clock = () => new Date('2026-12-07T09:00:00Z');
const app = createApp(readConfig({}), {clock});

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
  await MealPlan.init();
});
afterAll(stopDb);

test('dashboard before and after planning', async () => {
  const {userId} = await seedDemo({clock});
  const get = () => request(app).get('/api/dashboard').set('X-User-Id', userId).expect(200).then(response => response.body);

  const empty = await get();
  expect(empty).toMatchObject({
    today: '2026-12-07', user: {name: 'Demo user'}, planId: null, budget: null, todaysMeals: [],
    nutritionToday: {kcal: 0, proteinG: 0, targetKcal: 2000, pct: 0},
    shoppingPreview: {items: [], totalCount: 0, toBuyCount: 0}
  });
  expect(empty.expiringSoon.length).toBeGreaterThan(0);
  expect(empty.expiringSoon.length).toBeLessThanOrEqual(6);
  expect(empty.expiringSoon.every(lot => lot.daysToExpiry >= 0 && lot.daysToExpiry <= 3)).toBe(true);

  const plan = (await request(app).post('/api/meal-plans/generate').set('X-User-Id', userId).send({}).expect(201)).body;
  const body = await get();
  expect(body.planId).toBe(plan.id);
  expect(body.todaysMeals.map(meal => meal.slot)).toEqual(['breakfast', 'lunch', 'dinner']);
  expect(body.todaysMeals[0]).toMatchObject({status: 'planned', imageUrl: expect.stringMatching(/^\/images\//)});
  expect(body.nutritionToday.kcal).toBe(plan.days[1].totals.kcal);
  expect(body.nutritionToday.pct).toBe(Math.round(body.nutritionToday.kcal / 20));
  expect(body.shoppingPreview.items.length).toBeLessThanOrEqual(8);
  expect(body.shoppingPreview.totalCount).toBeGreaterThan(0);
  expect(body.budget).toMatchObject({weeklyBudgetBhd: 40, priceIsEstimate: true});
});

test('dashboard needs a user', async () => {
  await request(app).get('/api/dashboard').expect(400);
});
