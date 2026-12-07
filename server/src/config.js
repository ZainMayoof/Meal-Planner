import {existsSync} from 'node:fs';

const envFile = new URL('../../.env', import.meta.url);

export function loadEnv() {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

export function readConfig(env = process.env) {
  return {
    mongodbUri: env.MONGODB_URI,
    mongodbDb: env.MONGODB_DB,
    port: Number(env.PORT?.trim() || 4000),
    corsOrigins: (env.CORS_ORIGIN || '').split(',').map(origin => origin.trim()).filter(Boolean),
    timezone: env.APP_TIMEZONE || 'Asia/Bahrain',
    devUserId: env.DEV_USER_ID || null,
    publicBaseUrl: (env.PUBLIC_BASE_URL ?? '').replace(/\/+$/, '')
  };
}
