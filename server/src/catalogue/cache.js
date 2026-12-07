import {basename} from 'node:path';
import {Recipe, Ingredient, Product, ImageAsset} from '../../../catalogue/src/models.mjs';
import {readConfig} from '../config.js';
import {dietTags} from '../domain/diet.js';

const TTL_MS = 10 * 60 * 1000;
let cache = null;
let loadedAt = 0;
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
      return result;
    })
    .finally(() => { pending = null; });
  return pending;
}

export async function getCatalogue() {
  // An empty result is not kept, so a catalogue seeded after startup is picked up at once.
  if (!cache || cache.recipes.size === 0) return refreshCatalogue();
  // A stale catalogue is served while it reloads, so a database outage does not stop browsing.
  if (Date.now() - loadedAt >= TTL_MS) {
    refreshCatalogue().catch(error => console.error(`Catalogue refresh failed (${error.name}).`));
  }
  return cache;
}
