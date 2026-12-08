import mongoose from 'mongoose';
import {Recipe} from '../../catalogue/src/models.mjs';
import {createApp} from './app.js';
import {refreshCatalogue} from './catalogue/cache.js';
import {loadEnv, MIN_SECRET_LENGTH, readConfig} from './config.js';
import {connectDb} from './db.js';
import {today} from './domain/dates.js';

const fail = message => {
  console.error(message);
  process.exit(1);
};

if (Recipe.base !== mongoose) {
  fail('Two copies of mongoose are installed. Run "npm install" at the repository root and check "npm ls mongoose".');
}

loadEnv();
const config = readConfig();
if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) fail('PORT must be a number from 0 to 65535.');
try {
  today(undefined, config.timezone);
} catch {
  fail('APP_TIMEZONE is not a valid time zone, for example Asia/Bahrain.');
}
if (!config.mongodbUri || !config.mongodbDb) fail('Set MONGODB_URI and MONGODB_DB in the .env file at the repository root.');
if (config.jwtSecret.length < MIN_SECRET_LENGTH) {
  fail(`Set JWT_SECRET to a random value of at least ${MIN_SECRET_LENGTH} characters. Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`);
}
if (config.production && config.corsOrigins.length === 0) fail('Set CORS_ORIGIN to the web app address in production.');
if (config.production && config.trustProxy === 0) console.warn('TRUST_PROXY is 0. Behind a proxy such as Render set it to 1, or rate limits will see one IP for everyone.');

try {
  await connectDb(config.mongodbUri, config.mongodbDb);
} catch (error) {
  fail(`Database connection failed (${error.name}). Check the connection string and Atlas network access.`);
}
await refreshCatalogue();

createApp(config).listen(config.port, error => {
  if (error) throw error;
  console.log(`Cooked API listening on http://localhost:${config.port}`);
});
