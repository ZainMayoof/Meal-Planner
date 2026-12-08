import {jest} from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import express from 'express';
import {createApp} from '../../src/app.js';
import {errorHandler} from '../../src/middleware/errorHandler.js';
import {AuditLog} from '../../src/models/AuditLog.js';
import {InventoryItem} from '../../src/models/InventoryItem.js';
import {User} from '../../src/models/User.js';
import {bearer, TEST_SECRET, testConfig} from '../helpers/auth.js';
import {seedCatalogue, startDb, stopDb} from '../helpers/db.js';

const PASSWORD = 'tomato-soup-42';
let app;
let counter = 0;

const freshEmail = () => `cook${++counter}@example.com`;
const register = (body = {}, target = app) => request(target).post('/api/auth/register')
  .send({name: 'Test Cook', email: freshEmail(), password: PASSWORD, ...body});
const login = (email, password = PASSWORD, target = app) => request(target).post('/api/auth/login').send({email, password});
const auth = token => ({Authorization: `Bearer ${token}`});

beforeAll(async () => {
  await startDb();
  await seedCatalogue();
});
beforeEach(() => { app = createApp(testConfig({REGISTER_MAX_PER_HOUR: '1000'})); });
afterAll(stopDb);

describe('register', () => {
  test('creates a user with a hashed password and returns a token', async () => {
    const email = freshEmail();
    const {body} = await register({email, preferences: {diet: 'vegetarian', dailyCalorieTarget: 1800}}).expect(201);
    expect(body.token).toEqual(expect.any(String));
    expect(body.user).toMatchObject({email, role: 'user', preferences: {diet: 'vegetarian', dailyCalorieTarget: 1800}});
    expect(body.user.passwordHash).toBeUndefined();

    const stored = await User.findOne({email}).select('+passwordHash').lean();
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored.passwordHash).not.toContain(PASSWORD);
    await request(app).get('/api/me').set(auth(body.token)).expect(200);
  });

  test('rejects a duplicate email, case and spaces ignored (UC01)', async () => {
    const email = freshEmail();
    await register({email}).expect(201);
    const {body} = await register({email: `  ${email.toUpperCase()} `}).expect(409);
    expect(body.error.code).toBe('CONFLICT');
  });

  test.each([
    ['short', 'Use at least 8 characters.'],
    ['onlyletters', 'Use at least one letter and one number.'],
    ['12345678', 'Use at least one letter and one number.'],
    [`${'a1'.repeat(37)}`, 'Use at most 72 characters.']
  ])('rejects the weak password %s', async (password, message) => {
    const {body} = await register({password}).expect(400);
    expect(body.error.details).toContainEqual({field: 'password', message});
  });

  test('rejects a password that contains the email name', async () => {
    const {body} = await register({email: 'sarah@example.com', password: 'sarah12345'}).expect(400);
    expect(body.error.details[0].field).toBe('password');
  });

  test('validates email and name, and refuses markup in names', async () => {
    const {body} = await register({email: 'not-an-email', name: '<script>x</script>'}).expect(400);
    expect(body.error.details.map(detail => detail.field).sort()).toEqual(['email', 'name']);
  });

  test('cannot make itself an admin or set hidden fields', async () => {
    await register({role: 'admin'}).expect(400);
    await register({tokenVersion: 5}).expect(400);
    await register({preferences: {diet: 'vegan', isAdmin: true}}).expect(400);
  });

  test('limits new accounts from one address', async () => {
    const strict = createApp(testConfig({REGISTER_MAX_PER_HOUR: '2'}));
    await register({}, strict).expect(201);
    await register({}, strict).expect(201);
    const response = await register({}, strict).expect(429);
    expect(response.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('login', () => {
  let email;
  beforeEach(async () => {
    email = freshEmail();
    await register({email}).expect(201);
  });

  test('returns a signed token that expires', async () => {
    const {body} = await login(email.toUpperCase()).expect(200);
    const claims = jwt.verify(body.token, TEST_SECRET);
    expect(claims).toMatchObject({iss: 'cooked-api', aud: 'cooked-web', ver: 0});
    expect(claims.exp - claims.iat).toBe(8 * 60 * 60);
    expect(new Date(body.expiresAt).getTime()).toBe(claims.exp * 1000);
    expect((await User.findOne({email}).lean()).lastLoginAt).toBeInstanceOf(Date);
  });

  test('a wrong password returns an error, not a token', async () => {
    const {body} = await login(email, 'wrong-password-1').expect(401);
    expect(body.token).toBeUndefined();
    expect(body.error).toEqual({code: 'UNAUTHENTICATED', message: 'Email or password is incorrect.'});
  });

  test('an unknown email gets the same answer as a wrong password', async () => {
    const wrongPassword = (await login(email, 'wrong-password-1').expect(401)).body;
    const unknownEmail = (await login('nobody@example.com').expect(401)).body;
    expect(unknownEmail).toEqual(wrongPassword);
  });

  test('locks out after 5 failed attempts for 15 minutes (UC01)', async () => {
    for (let attempt = 0; attempt < 5; attempt++) await login(email, 'wrong-password-1').expect(401);
    const blocked = await login(email).expect(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBe(String(15 * 60));
    // Other accounts from the same address are not blocked by this one.
    const other = freshEmail();
    await register({email: other}).expect(201);
    await login(other).expect(200);
    expect(await AuditLog.countDocuments({type: 'login_rate_limited', email})).toBeGreaterThan(0);
  });

  test('successful logins do not count towards the limit', async () => {
    for (let attempt = 0; attempt < 8; attempt++) await login(email).expect(200);
  });

  test('a disabled account cannot sign in', async () => {
    await User.updateOne({email}, {disabled: true});
    expect((await login(email).expect(403)).body.error.code).toBe('ACCOUNT_DISABLED');
  });

  test('an account without a password cannot sign in', async () => {
    const user = await User.create({name: 'No Password', email: freshEmail()});
    await login(user.email).expect(401);
  });

  test('logs failed and successful logins without the password', async () => {
    await login(email, 'wrong-password-1').expect(401);
    await login(email).expect(200);
    const entries = await AuditLog.find({email}).lean();
    expect(entries.map(entry => entry.type)).toEqual(expect.arrayContaining(['register', 'login_failed', 'login_success']));
    expect(JSON.stringify(entries)).not.toContain('wrong-password-1');
  });
});

describe('tokens', () => {
  let user;
  beforeEach(async () => { user = await User.create({name: 'Token User', email: freshEmail()}); });

  const sign = (claims, options = {}, secret = TEST_SECRET) => jwt.sign(claims, secret, {
    subject: user.id, issuer: 'cooked-api', audience: 'cooked-web', expiresIn: '1h', ...options
  });

  test('refuses forged, expired and unsigned tokens', async () => {
    const cases = [
      sign({ver: 0}, {}, 'some-other-secret-that-is-long-enough-000000'),
      sign({ver: 0}, {expiresIn: -10}),
      sign({ver: 0}, {issuer: 'someone-else'}),
      sign({ver: 0}, {audience: 'someone-else'}),
      jwt.sign({ver: 0, sub: user.id, iss: 'cooked-api', aud: 'cooked-web'}, null, {algorithm: 'none'})
    ];
    for (const token of cases) {
      const {body} = await request(app).get('/api/me').set(auth(token)).expect(401);
      expect(body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  test('an expired session says so', async () => {
    const {body} = await request(app).get('/api/me').set(auth(sign({ver: 0}, {expiresIn: -10}))).expect(401);
    expect(body.error.message).toMatch(/expired/);
  });

  test('a deleted user token stops working', async () => {
    const headers = bearer(user);
    await User.deleteOne({_id: user._id});
    await request(app).get('/api/me').set(headers).expect(401);
  });

  test('a disabled user is turned away at once', async () => {
    const headers = bearer(user);
    await User.updateOne({_id: user._id}, {disabled: true});
    expect((await request(app).get('/api/inventory').set(headers).expect(403)).body.error.code).toBe('ACCOUNT_DISABLED');
  });

  test('sign out everywhere retires every token', async () => {
    const first = bearer(user);
    const second = bearer(user);
    await request(app).post('/api/auth/logout-all').set(first).expect(204);
    await request(app).get('/api/me').set(first).expect(401);
    await request(app).get('/api/me').set(second).expect(401);
  });

  test('every private route needs a token', async () => {
    const routes = [
      ['get', '/api/me'], ['patch', '/api/me/preferences'], ['get', '/api/inventory'], ['post', '/api/inventory'],
      ['get', '/api/meal-plans/current'], ['post', '/api/meal-plans/generate'], ['get', '/api/shopping-list'],
      ['get', '/api/budget'], ['get', '/api/dashboard'], ['get', '/api/recipes/cooked-01/match'],
      ['post', '/api/auth/logout-all'], ['post', '/api/me/password'], ['delete', '/api/me'], ['get', '/api/admin/users']
    ];
    for (const [method, url] of routes) {
      const {body} = await request(app)[method](url).send({}).expect(401);
      expect(body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  test('guests can browse public recipes and ingredients', async () => {
    await request(app).get('/api/recipes').expect(200);
    await request(app).get('/api/recipes/cooked-01').expect(200);
    await request(app).get('/api/ingredients?q=egg').expect(200);
  });
});

describe('profile security', () => {
  let email;
  let token;
  beforeEach(async () => {
    email = freshEmail();
    token = (await register({email}).expect(201)).body.token;
  });

  test('changing the password needs the current one and signs out other sessions', async () => {
    await request(app).post('/api/me/password').set(auth(token))
      .send({currentPassword: 'wrong-password-1', newPassword: 'new-password-77'}).expect(400);
    await request(app).post('/api/me/password').set(auth(token))
      .send({currentPassword: PASSWORD, newPassword: 'weak'}).expect(400);

    const {body} = await request(app).post('/api/me/password').set(auth(token))
      .send({currentPassword: PASSWORD, newPassword: 'new-password-77'}).expect(200);
    await request(app).get('/api/me').set(auth(token)).expect(401);
    await request(app).get('/api/me').set(auth(body.token)).expect(200);
    await login(email).expect(401);
    await login(email, 'new-password-77').expect(200);
  });

  test('renames the user, with the same rules as sign-up', async () => {
    expect((await request(app).patch('/api/me').set(auth(token)).send({name: 'Zain M'}).expect(200)).body.name).toBe('Zain M');
    await request(app).patch('/api/me').set(auth(token)).send({name: '<b>x</b>'}).expect(400);
    await request(app).patch('/api/me').set(auth(token)).send({name: 'Zain', role: 'admin'}).expect(400);
  });

  test('deleting the account needs the password and removes the user data', async () => {
    const {_id: userId} = await User.findOne({email}).lean();
    await InventoryItem.create({userId, name: 'Rice', quantity: 1, unit: 'kg', expiryDate: '2030-01-01', category: 'Pantry'});
    await request(app).delete('/api/me').set(auth(token)).send({password: 'wrong-password-1'}).expect(400);
    await request(app).delete('/api/me').set(auth(token)).send({password: PASSWORD}).expect(204);
    expect(await User.exists({_id: userId})).toBeNull();
    expect(await InventoryItem.countDocuments({userId})).toBe(0);
    await request(app).get('/api/me').set(auth(token)).expect(401);
  });

  test('support access is granted for a limited time and can be withdrawn', async () => {
    const {body} = await request(app).put('/api/me/support-access').set(auth(token)).send({days: 3}).expect(200);
    const days = (new Date(body.supportAccessUntil) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(2.9);
    expect(days).toBeLessThanOrEqual(3);
    await request(app).put('/api/me/support-access').set(auth(token)).send({days: 31}).expect(400);
    expect((await request(app).put('/api/me/support-access').set(auth(token)).send({days: 0}).expect(200)).body.supportAccessUntil).toBeNull();
  });
});

describe('request hardening', () => {
  test('rejects MongoDB operators and prototype keys in bodies and queries', async () => {
    const {body} = await login({$gt: ''}, {$ne: null}).expect(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    await request(app).post('/api/auth/login').set('Content-Type', 'application/json')
      .send('{"email":"a@b.co","password":"x","__proto__":{"admin":true}}').expect(400);
    await request(app).get('/api/recipes?$where=1').expect(400);
  });

  test('rejects oversized and malformed bodies', async () => {
    await request(app).post('/api/auth/login').send({email: 'a@b.co', password: 'x'.repeat(200 * 1024)}).expect(413);
    await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json').expect(400);
  });

  test('sends security headers and no caching of personal data', async () => {
    const response = await request(app).get('/api/health').expect(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  test('only allows the configured web origins', async () => {
    const strict = createApp(testConfig({CORS_ORIGIN: 'https://cooked.example'}));
    const allowed = await request(strict).get('/api/health').set('Origin', 'https://cooked.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://cooked.example');
    const other = await request(strict).get('/api/health').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('redirects plain HTTP to HTTPS when forced, except the health check', async () => {
    const secure = createApp(testConfig({FORCE_HTTPS: 'true'}));
    const response = await request(secure).get('/api/recipes').expect(308);
    expect(response.headers.location).toMatch(/^https:\/\//);
    await request(secure).post('/api/auth/login').send({}).expect(403);
    await request(secure).get('/api/health').expect(200);
  });

  test('refuses to start without a strong JWT secret', () => {
    expect(() => createApp(testConfig({JWT_SECRET: 'short'}))).toThrow(/JWT_SECRET/);
  });

});

test('server errors are logged for admins without leaking details', async () => {
  const failing = express();
  failing.get('/boom', () => { throw new Error('boom secret detail'); });
  failing.use(errorHandler);
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  const {body} = await request(failing).get('/boom').expect(500);
  quiet.mockRestore();
  expect(body.error).toEqual({code: 'INTERNAL_ERROR', message: 'Something went wrong.'});
  expect(JSON.stringify(body)).not.toContain('boom');
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(await AuditLog.countDocuments({type: 'server_error', message: /boom secret detail/})).toBe(1);
});
