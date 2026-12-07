import {round} from '../../../catalogue/src/calculations.mjs';
import {allocate} from './allocator.js';
import {useStock} from './inventory.js';
import {toGrams} from './units.js';

// Water and other cost-exempt ingredients are not tracked in the fridge.
export function requiredGrams(recipe, servings, ingredients) {
  const required = {};
  for (const line of recipe.ingredients) {
    if (ingredients.get(line.ingredientId)?.costExempt) continue;
    required[line.ingredientId] = round((required[line.ingredientId] ?? 0) + line.grams * servings / recipe.servings);
  }
  return required;
}

export function planCooking(required, lots) {
  // The user says they cooked it, so expired lots count too (empty date allows every lot).
  const {byIngredient} = allocate(required, lots, '');
  const byId = new Map(lots.map(lot => [String(lot._id), lot]));
  const deductions = [];
  const shortfall = [];

  for (const [ingredientId, line] of Object.entries(byIngredient)) {
    for (const used of line.fromLots) deductions.push({inventoryItemId: used.lotId, ingredientId, grams: used.grams});
    const grams = round(line.requiredGrams - line.coveredGrams);
    if (grams > 0) shortfall.push({ingredientId, grams});
  }
  const updates = deductions.map(({inventoryItemId, grams}) => ({
    id: inventoryItemId,
    changes: useStock(byId.get(inventoryItemId), {grams}).changes
  }));
  return {deductions, shortfall, updates};
}

// Puts grams back. The quantity is rebuilt from the unit, since an emptied lot has none left to scale.
export function restoreLot(lot, grams, ingredient, product) {
  const total = round(lot.grams + grams);
  let perUnit;
  try {
    perUnit = toGrams({quantity: 1, unit: lot.unit}, ingredient, product).grams;
  } catch {
    return {grams: total, quantity: total, unit: 'g', status: 'active'};
  }
  return {grams: total, quantity: round(total / perUnit), status: 'active'};
}

// Changes whenever a lot is added, removed or altered.
export const stockFingerprint = lots => lots
  .map(lot => `${lot._id}:${lot.ingredientId}:${lot.grams}:${lot.expiryDate}`)
  .sort()
  .join('|');
