// Gives an existing account the admin role, or takes it away with --remove.
// Usage: npm run make-admin -w server -- someone@example.com [--remove]
// Admins cannot be created through the API, so the first one is made here by someone with database access.
import {loadEnv, readConfig} from '../src/config.js';
import {connectDb, disconnectDb} from '../src/db.js';
import {User} from '../src/models/User.js';

const args = process.argv.slice(2);
const email = args.find(arg => !arg.startsWith('--'))?.trim().toLowerCase();
const remove = args.includes('--remove');

if (!email) {
  console.error('Usage: npm run make-admin -w server -- someone@example.com [--remove]');
  process.exit(1);
}

loadEnv();
const config = readConfig();
if (!config.mongodbUri || !config.mongodbDb) {
  console.error('Set MONGODB_URI and MONGODB_DB in the .env file at the repository root.');
  process.exit(1);
}

try {
  await connectDb(config.mongodbUri, config.mongodbDb);
  const user = await User.findOneAndUpdate({email}, {$set: {role: remove ? 'user' : 'admin'}}, {returnDocument: 'after'});
  if (!user) throw new Error(`No account uses ${email}. Register it in the app first.`);
  console.log(`${email} is now ${user.role === 'admin' ? 'an admin' : 'a normal user'}. The change applies on their next request.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
