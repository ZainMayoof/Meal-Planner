import mongoose from 'mongoose';
import {Recipe} from '../../catalogue/src/models.mjs';
import {createApp} from './app.js';
import {refreshCatalogue} from './catalogue/cache.js';
import {loadEnv, readConfig} from './config.js';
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
