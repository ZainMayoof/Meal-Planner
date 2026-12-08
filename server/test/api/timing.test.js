import {bearer, testConfig} from '../helpers/auth.js';
import request from 'supertest';
import {createApp} from '../../src/app.js';
import {MealPlan} from '../../src/models/MealPlan.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

// A signal for NFR01 on the in-memory database, not a benchmark.
const LIMIT_MS = 500;
const app = createApp(testConfig(), {clock: () => new Date('2026-12-06T09:00:00Z')});

async function timed(call) {
  const started = performance.now();
  await call();
  return performance.now() - started;
}

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
  await MealPlan.init();
  await request(app).get('/api/health').expect(200);
});
afterAll(stopDb);

test('20 recipe searches each finish in under 500 ms', async () => {
  for (let index = 0; index < 20; index += 1) {
    expect(await timed(() => request(app).get('/api/recipes').expect(200))).toBeLessThan(LIMIT_MS);
  }
});

test('generating a week finishes in under 500 ms', async () => {
  const user = await User.create({name: 'Timer'});
  const elapsed = await timed(() => request(app).post('/api/meal-plans/generate').set(bearer(user.id)).send({}).expect(201));
  expect(elapsed).toBeLessThan(LIMIT_MS);
});
