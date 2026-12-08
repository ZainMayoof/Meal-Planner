import {bearer, testConfig} from '../helpers/auth.js';
import request from 'supertest';
import {load} from '../../../catalogue/src/io.mjs';
import {seedSubstitutions} from '../../scripts/seed-substitutions.js';
import {createApp} from '../../src/app.js';
import {InventoryItem} from '../../src/models/InventoryItem.js';
import {Substitution} from '../../src/models/Substitution.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(testConfig(), {clock: () => new Date('2026-12-07T09:00:00Z')});
const {recipes, ingredients} = load();
const linesOf = id => recipes.find(recipe => recipe.id === id).ingredients;

const makeUser = preferences => User.create({name: 'Cook', preferences});
const stock = (user, recipeId, expiryDate) => InventoryItem.insertMany(linesOf(recipeId).map(line => ({
  userId: user._id, ingredientId: line.ingredientId, name: line.ingredientId.padEnd(2, '_'),
  quantity: line.grams, unit: 'g', grams: line.grams, expiryDate
})));
const match = (user, recipeId, query = '') => request(app)
  .get(`/api/recipes/${recipeId}/match${query}`).set(bearer(user.id)).expect(200).then(response => response.body);
const suggested = body => body.ingredients.flatMap(line => line.substitutions.map(item => item.substituteId));
const recipeWith = id => recipes.find(recipe => recipe.ingredients.some(line => line.ingredientId === id)).id;

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
  await Substitution.init();
  await seedSubstitutions();
});
afterAll(stopDb);

test('a fully stocked fridge gives 100%', async () => {
  const user = await makeUser();
  await stock(user, 'cooked-34', '2026-12-09');
  const body = await match(user, 'cooked-34');
  expect(body.summary).toMatchObject({partial: 0, missing: 0, coveragePct: 100});
  expect(body.ingredients.find(line => line.ingredientId === 'lentil').expiringSoon).toBe(true);
  expect(suggested(body)).toEqual([]);
  expect((await match(user, 'cooked-34', '?servings=4')).summary.coveragePct).toBeLessThan(100);
});

test('an empty fridge misses everything except water', async () => {
  const body = await match(await makeUser(), 'cooked-34');
  expect(body.servings).toBe(2);
  expect(body.ingredients.filter(line => line.status !== 'missing').map(line => line.ingredientId)).toEqual(['water']);
});

test('lots that expired yesterday do not count', async () => {
  const user = await makeUser();
  await stock(user, 'cooked-34', '2026-12-06');
  expect((await match(user, 'cooked-34')).summary.available).toBe(1);
});

test('a milk allergy removes cheese substitutes', async () => {
  const recipeId = recipeWith('cheddar');
  expect(suggested(await match(await makeUser(), recipeId))).toContain('mozzarella');
  const body = await match(await makeUser({allergies: ['milk']}), recipeId);
  expect(suggested(body)).not.toContain('mozzarella');
  expect(body.ingredients.find(line => line.ingredientId === 'cheddar').substitutions).toEqual([]);
});

test('a vegan user is never offered an animal substitute', async () => {
  const user = await makeUser({diet: 'vegan'});
  const animal = ['chicken', 'beef', 'tuna', 'salmon', 'shrimp', 'egg', 'milk', 'yogurt', 'parmesan', 'cheddar', 'cream', 'mozzarella', 'honey'];
  const all = [];
  for (const recipe of recipes) all.push(...suggested(await match(user, recipe.id)));
  expect(all.length).toBeGreaterThan(0);
  expect(all.filter(id => animal.includes(id))).toEqual([]);
});

test('substitutions need real ingredients and seed only once', async () => {
  expect(ingredients.length).toBe(61);
  await expect(Substitution.create({ingredientId: 'rice', substituteId: 'nope'})).rejects.toThrow('not a catalogue ingredient');
  expect(await seedSubstitutions()).toEqual([]);
});

test('match needs a user', async () => {
  await request(app).get('/api/recipes/cooked-34/match').expect(401);
});

test('substitutes carry a ratio, and lettuce is not offered for spinach', async () => {
  const user = await makeUser();
  const omelette = await match(user, 'cooked-07');
  expect(suggested(omelette)).not.toContain('lettuce');
  const salad = await match(user, 'cooked-12');
  expect(salad.ingredients.find(line => line.ingredientId === 'lettuce').substitutions[0])
    .toMatchObject({substituteId: 'spinach', ratio: 1});
});

test('a stored ratio is returned', async () => {
  await Substitution.updateOne({ingredientId: 'lettuce', substituteId: 'spinach'}, {ratio: 0.75});
  const body = await match(await makeUser(), 'cooked-12');
  expect(body.ingredients.find(line => line.ingredientId === 'lettuce').substitutions[0].ratio).toBe(0.75);
});
