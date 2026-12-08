import {bearer, testConfig} from '../helpers/auth.js';
import express from 'express';
import request from 'supertest';
import {z} from 'zod';
import {createApp} from '../../src/app.js';
import {getCatalogue} from '../../src/catalogue/cache.js';
import {optionalUser, requireUser} from '../../src/middleware/currentUser.js';
import {errorHandler} from '../../src/middleware/errorHandler.js';
import {validate} from '../../src/middleware/validate.js';
import {User} from '../../src/models/User.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const app = createApp(testConfig());

const probe = express();
probe.locals.config = testConfig();
probe.use(express.json());
probe.get('/required', requireUser, (req, res) => res.json({name: req.user.name}));
probe.get('/optional', optionalUser, (req, res) => res.json({user: req.user ?? null}));
probe.post('/validate', validate({body: z.object({name: z.string()})}), (req, res) => res.json(req.valid.body));
probe.use(errorHandler);

beforeAll(startDb);
afterAll(stopDb);

test('health warns when the catalogue is empty', async () => {
  const {body} = await request(app).get('/api/health').expect(200);
  expect(body.status).toBe('degraded');
  expect(body.warning).toMatch(/MONGODB_DB/);
});

test('health reports the seeded catalogue', async () => {
  await seedCatalogue();
  const {body} = await request(app).get('/api/health').expect(200);
  expect(body).toEqual({status: 'ok', db: 'up', catalogue: {recipes: 40, ingredients: 61, products: 60, images: 40}});
});

test('cache precomputes diet, allergens and image URL', async () => {
  const recipe = (await getCatalogue()).recipes.get('cooked-01');
  expect(recipe.dietTags).toEqual(['vegetarian']);
  expect([...recipe.allergenSet]).toEqual(expect.arrayContaining(['egg', 'milk', 'wheat']));
  expect(recipe.imageUrl).toBe('/images/cooked-01.jpg');
});

test('recipe photos are served with a seven day cache', async () => {
  const response = await request(app).get('/images/cooked-01.jpg').expect(200);
  expect(response.headers['cache-control']).toContain('max-age=604800');
});

test('unknown routes use the error body', async () => {
  const {body} = await request(app).get('/api/nope').expect(404);
  expect(body.error.code).toBe('NOT_FOUND');
});

test('current user middleware', async () => {
  const user = await User.create({name: 'Demo'});
  const required = headers => request(probe).get('/required').set(headers);
  expect((await request(probe).get('/required').expect(401)).body.error.code).toBe('UNAUTHENTICATED');
  expect((await required({Authorization: 'Basic abc'}).expect(401)).body.error.code).toBe('UNAUTHENTICATED');
  expect((await required({Authorization: 'Bearer not-a-token'}).expect(401)).body.error.code).toBe('UNAUTHENTICATED');
  await required(bearer('abc')).expect(401);
  await required(bearer('0123456789abcdef01234567')).expect(401);
  expect((await required(bearer(user.id)).expect(200)).body.name).toBe('Demo');
  expect((await request(probe).get('/optional').expect(200)).body.user).toBeNull();
  expect((await request(probe).get('/optional').set({Authorization: 'Bearer stale'}).expect(200)).body.user).toBeNull();
  expect((await request(probe).get('/optional').set(bearer(user.id)).expect(200)).body.user.name).toBe('Demo');
});

test('validation errors list each field', async () => {
  const {body} = await request(probe).post('/validate').send({}).expect(400);
  expect(body.error.details[0].field).toBe('name');
});
