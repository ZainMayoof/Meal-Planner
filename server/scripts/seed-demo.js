// Temporary: needed only until authentication and profiles are done. Remove it after that.
// Creates or updates the demo user and replaces that user's fridge. Other users are not touched.
import {fileURLToPath} from 'node:url';
import {getCatalogue} from '../src/catalogue/cache.js';
import {loadEnv, readConfig} from '../src/config.js';
import {connectDb, disconnectDb} from '../src/db.js';
import {addDays, today} from '../src/domain/dates.js';
import {toGrams} from '../src/domain/units.js';
import {InventoryItem} from '../src/models/InventoryItem.js';
import {User} from '../src/models/User.js';

const DEMO_EMAIL = 'demo@cooked.invalid';

// [ingredientId, quantity, unit, category, days until expiry]
const LOTS = [
  ['spinach', 125, 'g', 'Produce', 1],
  ['yogurt', 450, 'g', 'Dairy', 2],
  ['tomato', 4, 'pcs', 'Produce', 2],
  ['milk', 1, 'L', 'Dairy', 5],
  ['egg', 6, 'pcs', 'Dairy', 10],
  ['banana', 3, 'pcs', 'Produce', 4],
  ['chicken', 450, 'g', 'Produce', 3],
  ['rice', 1, 'kg', 'Pantry', 180],
  ['oats', 500, 'g', 'Pantry', 120],
  ['olive-oil', 500, 'ml', 'Pantry', 365]
];

export async function seedDemo({clock, timezone} = {}) {
  const {ingredients, products} = await getCatalogue();
  const todayDate = today(clock, timezone);
  const rows = LOTS.map(([ingredientId, quantity, unit, category, days]) => {
    const ingredient = ingredients.get(ingredientId);
    if (!ingredient) throw new Error(`Ingredient ${ingredientId} is not in the catalogue. Check MONGODB_DB.`);
    const {grams, isEstimate} = toGrams({quantity, unit}, ingredient, products.get(ingredient.productId));
    return {ingredientId, name: ingredient.name, category, quantity, unit, grams, gramsIsEstimate: isEstimate, expiryDate: addDays(todayDate, days)};
  });

  const user = await User.findOneAndUpdate(
    {email: DEMO_EMAIL},
    {$set: {
      name: 'Demo user',
      preferences: {diet: 'balanced', allergies: [], dailyCalorieTarget: 2000, householdServings: 2, weeklyBudgetBhd: 40}
    }},
    {upsert: true, new: true, runValidators: true}
  );
  await InventoryItem.deleteMany({userId: user._id});
  await InventoryItem.insertMany(rows.map(row => ({...row, userId: user._id})));
  return {userId: user.id, lots: rows.length};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  loadEnv();
  const config = readConfig();
  if (!config.mongodbUri || !config.mongodbDb) {
    console.error('Set MONGODB_URI and MONGODB_DB in the .env file at the repository root.');
    process.exit(1);
  }
  try {
    await connectDb(config.mongodbUri, config.mongodbDb);
    const {userId, lots} = await seedDemo({timezone: config.timezone});
    console.log(`Demo user ready with ${lots} fridge lots.\nDEV_USER_ID=${userId}`);
  } catch (error) {
    console.error(`Seeding failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}
