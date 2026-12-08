import {existsSync} from 'node:fs';

const envFile = new URL('../../.env', import.meta.url);

export function loadEnv() {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

const flag = (value, fallback) => (value === undefined || value === '' ? fallback : ['1', 'true', 'yes'].includes(value.trim().toLowerCase()));
const positiveInt = (value, fallback) => {
  const number = Number(value?.trim());
  return Number.isInteger(number) && number > 0 ? number : fallback;
};

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  return {
    production,
    mongodbUri: env.MONGODB_URI,
    mongodbDb: env.MONGODB_DB,
    port: Number(env.PORT?.trim() || 4000),
    corsOrigins: (env.CORS_ORIGIN || '').split(',').map(origin => origin.trim()).filter(Boolean),
    timezone: env.APP_TIMEZONE || 'Asia/Bahrain',
    publicBaseUrl: (env.PUBLIC_BASE_URL ?? '').replace(/\/+$/, ''),

    // Signs login tokens. Never commit it: it lives in .env locally and in the host's settings in production.
    jwtSecret: env.JWT_SECRET || '',
    // How long a login lasts before the user has to sign in again, for example 8h or 30m.
    jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
    // bcrypt work factor. 12 is slow enough to resist guessing; tests lower it to stay fast.
    bcryptRounds: positiveInt(env.BCRYPT_ROUNDS, 12),
    // Number of proxies in front of the API (1 on Render), so rate limits see the real client IP.
    trustProxy: positiveInt(env.TRUST_PROXY, 0),
    // Redirect plain HTTP to HTTPS. On by default in production.
    forceHttps: flag(env.FORCE_HTTPS, production),
    // Failed logins allowed per IP and email in each window (UC01).
    loginMaxAttempts: positiveInt(env.LOGIN_MAX_ATTEMPTS, 5),
    loginWindowMinutes: positiveInt(env.LOGIN_WINDOW_MINUTES, 15),
    // New accounts allowed per IP each hour.
    registerMaxPerHour: positiveInt(env.REGISTER_MAX_PER_HOUR, 10),
    // Requests allowed per IP to the whole API in each 15 minute window.
    apiMaxRequests: positiveInt(env.API_MAX_REQUESTS, 1000)
  };
}

export const MIN_SECRET_LENGTH = 32;
