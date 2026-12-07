// Adds the starter substitutions. Pairs that already exist are left as they are.
import {fileURLToPath} from 'node:url';
import {loadEnv, readConfig} from '../src/config.js';
import {connectDb, disconnectDb} from '../src/db.js';
import {Substitution} from '../src/models/Substitution.js';

const both = (a, b, note) => [[a, b, note], [b, a, note]];

// [ingredientId, substituteId, note]
const PAIRS = [
  ...both('rice', 'brown-rice', 'Cooking time and water differ'),
  ...both('cheddar', 'mozzarella', 'Milder or sharper'),
  ...both('tuna', 'salmon', 'Different richness'),
  ...both('pasta', 'couscous', 'Cooks much differently'),
  ['yogurt', 'cream', 'Less tangy'],
  ['cream', 'yogurt', 'Tangier'],
  ['lemon', 'orange-juice', 'For acidity; sweeter'],
  // One way only: lettuce is used raw, but the catalogue cooks its spinach.
  ['lettuce', 'spinach', 'Raw uses only'],
  ...both('potato', 'pumpkin', 'Sweeter and softer, or starchier'),
  ['milk', 'coconut-milk', 'Richer, coconut flavour'],
  ['honey', 'sugar', 'Less moisture'],
  ['chicken', 'chickpea', 'Plant-based swap'],
  ['beef', 'lentil', 'Plant-based swap']
];

export async function seedSubstitutions() {
  const inserted = [];
  for (const [ingredientId, substituteId, note] of PAIRS) {
    if (await Substitution.exists({ingredientId, substituteId})) continue;
    await Substitution.create({ingredientId, substituteId, note});
    inserted.push(`${ingredientId} -> ${substituteId} (${note})`);
  }
  return inserted;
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
    const inserted = await seedSubstitutions();
    console.log(inserted.length ? `Inserted ${inserted.length}:\n${inserted.join('\n')}` : 'Nothing to insert.');
  } catch (error) {
    console.error(`Seeding failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}
