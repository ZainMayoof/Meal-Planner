import {jest} from '@jest/globals';
import request from 'supertest';
import {Recipe} from '../../../catalogue/src/models.mjs';
import {createApp} from '../../src/app.js';
import {readConfig} from '../../src/config.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(readConfig({}));
const get = (url, status = 200) => request(app).get(url).expect(status).then(response => response.body);

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
});
afterAll(stopDb);

test('meal=breakfast returns 10', async () => {
  expect((await get('/api/recipes?meal=breakfast')).total).toBe(10);
});

test('vegetarian dinners return 7', async () => {
  expect((await get('/api/recipes?meal=dinner&diet=vegetarian')).total).toBe(7);
});

test('vegan breakfast suggests removing the diet filter first', async () => {
  const body = await get('/api/recipes?diet=vegan&meal=breakfast');
  expect(body.total).toBe(0);
  expect(body.suggestion.relaxations[0]).toEqual({removeFilter: 'diet', resultCount: 10});
});

test('excluded allergens never appear', async () => {
  const body = await get('/api/recipes?excludeAllergens=wheat&limit=40');
  expect(body.items.length).toBeGreaterThan(0);
  expect(body.items.filter(item => item.allergens.includes('wheat'))).toEqual([]);
});

test('pagination', async () => {
  const first = await get('/api/recipes');
  expect(first).toMatchObject({total: 40, page: 1, limit: 12});
  expect(first.items).toHaveLength(12);
  expect((await get('/api/recipes?page=4')).items).toHaveLength(4);
  await get('/api/recipes?limit=41', 400);
});

test('saved preferences filter results only when asked', async () => {
  const user = await User.create({name: 'Demo', preferences: {diet: 'vegan', allergies: ['milk']}});
  const asUser = url => request(app).get(url).set('X-User-Id', user.id).expect(200).then(response => response.body);
  expect((await asUser('/api/recipes')).total).toBe(40);
  const body = await asUser('/api/recipes?usePreferences=true');
  expect(body.total).toBe(3);
  expect(body.appliedFilters).toEqual({diet: 'vegan', excludeAllergens: ['milk']});
});

test('servings scale grams and total cost only', async () => {
  const base = await get('/api/recipes/cooked-01');
  const doubled = await get('/api/recipes/cooked-01?servings=4');
  expect(doubled.ingredients.find(line => line.ingredientId === 'flour').grams).toBe(200);
  expect(doubled.cost.totalBhd).toBeCloseTo(base.cost.totalBhd * 2, 2);
  expect(doubled.cost.perServingBhd).toBe(base.cost.perServingBhd);
  expect(Object.keys(doubled.source)).toEqual(['title', 'url']);
  await get('/api/recipes/cooked-01?servings=13', 400);
});

test('unknown recipe uses the error shape', async () => {
  expect(await get('/api/recipes/nope', 404)).toEqual({error: {code: 'NOT_FOUND', message: 'Recipe not found.'}});
});

test('ingredient autocomplete', async () => {
  const [egg] = await get('/api/ingredients?q=egg&limit=1');
  expect(egg.acceptedUnits).toEqual(['pcs', 'g', 'kg', 'ml', 'L', 'bags', 'cans', 'boxes']);
  expect(egg.product.priceIsEstimate).toBe(true);
});

test('recipe photo is a JPEG', async () => {
  const response = await request(app).get('/images/cooked-01.jpg').expect(200);
  expect(response.headers['content-type']).toBe('image/jpeg');
});

test('removing the allergen filter is never suggested', async () => {
  const body = await get('/api/recipes?diet=vegan&meal=breakfast&excludeAllergens=milk');
  expect(body.total).toBe(0);
  expect(body.suggestion.relaxations.map(item => item.removeFilter).sort()).toEqual(['diet', 'meal']);
});

test('a stale catalogue is still served when the reload fails', async () => {
  const find = jest.spyOn(Recipe, 'find').mockImplementation(() => { throw new Error('database down'); });
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect((await get('/api/recipes')).total).toBe(40);
    await new Promise(resolve => setImmediate(resolve));
    expect(log).toHaveBeenCalled();
  } finally {
    find.mockRestore();
    now.mockRestore();
    log.mockRestore();
  }
});

test('a catalogue older than an hour is not served when the reload fails', async () => {
  const find = jest.spyOn(Recipe, 'find').mockImplementation(() => { throw new Error('database down'); });
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 60 * 60 * 1000);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await get('/api/recipes', 500);
    await get('/api/recipes', 500);
    expect(find).toHaveBeenCalledTimes(1);
  } finally {
    find.mockRestore();
    now.mockRestore();
    log.mockRestore();
  }
});
