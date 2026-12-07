import {basename} from 'node:path';
import {Recipe, Ingredient, Product, ImageAsset} from '../../../catalogue/src/models.mjs';
import {readConfig} from '../config.js';
import {dietTags} from '../domain/diet.js';

const TTL_MS = 10 * 60 * 1000;
// Past this age the data, allergens included, is no longer trusted.
const MAX_STALE_MS = 60 * 60 * 1000;
const RETRY_MS = 30 * 1000;
let cache = null;
let loadedAt = 0;
let failedAt = 0;
let lastError = null;
let pending = null;

const byId = rows => new Map(rows.map(row => [row.id, row]));
const readAll = Model => Model.find({}, {_id: 0}).lean();

async function load() {
  const rows = await Promise.all([Recipe, Ingredient, Product, ImageAsset].map(readAll));
  return buildCatalogue(rows, readConfig().publicBaseUrl);
}

// Takes [recipes, ingredients, products, images] and adds the derived recipe fields.
export function buildCatalogue(rows, publicBaseUrl = '') {
  const [recipes, ingredients, products, images] = rows.map(byId);

  for (const recipe of recipes.values()) {
    const image = images.get(recipe.imageId);
    recipe.dietTags = dietTags(recipe);
    recipe.allergenSet = new Set([
      ...recipe.allergens,
      ...recipe.ingredients.flatMap(line => ingredients.get(line.ingredientId)?.allergens ?? [])
    ]);
    recipe.imageUrl = image ? `${publicBaseUrl}/images/${basename(image.path)}` : null;
  }
  return {recipes, ingredients, products, images};
}

export function refreshCatalogue() {
  pending ??= load()
    .then(result => {
      cache = result;
      loadedAt = Date.now();
      failedAt = 0;
      return result;
    })
    .catch(error => {
      failedAt = Date.now();
      lastError = error;
      throw error;
    })
    .finally(() => { pending = null; });
  return pending;
}

export async function getCatalogue() {
  // An empty result is not kept, so a catalogue seeded after startup is picked up at once.
  if (!cache || cache.recipes.size === 0) return refreshCatalogue();
  const age = Date.now() - loadedAt;
  if (age >= MAX_STALE_MS) {
    // Too old to serve. During the wait, fail without querying the database again.
    if (Date.now() - failedAt < RETRY_MS) throw lastError;
    return refreshCatalogue();
  }
  // A stale catalogue is served while it reloads, so a short outage does not stop browsing.
  if (age >= TTL_MS && Date.now() - failedAt >= RETRY_MS) {
    refreshCatalogue().catch(error => console.error(`Catalogue refresh failed (${error.name}).`));
  }
  return cache;
}
