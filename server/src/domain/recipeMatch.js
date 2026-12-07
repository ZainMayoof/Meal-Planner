import {round} from '../../../catalogue/src/calculations.mjs';
import {allocate} from './allocator.js';
import {daysBetween} from './dates.js';
import {dietTags} from './diet.js';

const SOON_DAYS = 3;

function isSafe(ingredient, {diet, allergies}) {
  if (ingredient.allergens.some(tag => allergies.includes(tag))) return false;
  return diet === 'balanced' || dietTags({ingredients: [{ingredientId: ingredient.id}]}).includes(diet);
}

// `ingredients` is the catalogue Map, needed for names, allergens and costExempt.
export function matchRecipe(recipe, servings, lots, user, substitutions, today, ingredients) {
  const required = {};
  for (const line of recipe.ingredients) {
    required[line.ingredientId] = round((required[line.ingredientId] ?? 0) + line.grams * servings / recipe.servings);
  }
  const {byIngredient} = allocate(required, lots, today);
  const inFridge = id => round(lots
    .filter(lot => lot.ingredientId === id && lot.status !== 'empty' && lot.expiryDate >= today)
    .reduce((total, lot) => total + (lot.grams ?? 0), 0));

  const lines = Object.entries(required).map(([ingredientId, requiredGrams]) => {
    const ingredient = ingredients.get(ingredientId);
    const {coveredGrams, fromLots} = byIngredient[ingredientId];
    // Water is cost exempt and always counts as available.
    const exempt = Boolean(ingredient?.costExempt);
    const status = exempt || coveredGrams >= requiredGrams ? 'available' : coveredGrams > 0 ? 'partial' : 'missing';
    return {
      ingredientId,
      name: ingredient?.name ?? ingredientId,
      requiredGrams,
      availableGrams: exempt ? requiredGrams : inFridge(ingredientId),
      status,
      expiringSoon: !exempt && fromLots.some(lot => daysBetween(today, lot.expiryDate) <= SOON_DAYS),
      // UC05 alternate flow: an empty list when no safe substitute exists.
      substitutions: status === 'available' ? [] : substitutions
        .filter(item => item.ingredientId === ingredientId)
        .map(item => ({item, substitute: ingredients.get(item.substituteId)}))
        .filter(({substitute}) => substitute && isSafe(substitute, user.preferences))
        .map(({item, substitute}) => ({
          substituteId: substitute.id,
          name: substitute.name,
          inFridgeGrams: inFridge(substitute.id),
          ratio: item.ratio ?? 1,
          note: item.note
        }))
    };
  });

  const count = status => lines.filter(line => line.status === status).length;
  return {
    ingredients: lines,
    summary: {
      available: count('available'),
      partial: count('partial'),
      missing: count('missing'),
      // Share of ingredient lines that are fully available.
      coveragePct: Math.round(count('available') / lines.length * 100)
    }
  };
}
