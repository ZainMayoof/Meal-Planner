import {round} from '../../../catalogue/src/calculations.mjs';

const lotId = lot => String(lot.id ?? lot._id);

// Shares fridge stock between required ingredients, earliest expiry first.
// Used by recipe matching, planning, the shopping list and cooking. Inputs are not changed.
export function allocate(requiredGramsByIngredient, lots, onDate) {
  const remainingLots = lots.map(lot => ({...lot}));
  const usable = remainingLots
    .filter(lot => lot.ingredientId && lot.grams > 0 && lot.status !== 'empty' && lot.expiryDate >= onDate)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const byIngredient = {};
  for (const [ingredientId, requiredGrams] of Object.entries(requiredGramsByIngredient)) {
    let needed = requiredGrams;
    const fromLots = [];
    for (const lot of usable) {
      if (needed <= 0) break;
      if (lot.ingredientId !== ingredientId || lot.grams <= 0) continue;
      const grams = round(Math.min(needed, lot.grams));
      lot.grams = round(lot.grams - grams);
      needed = round(needed - grams);
      fromLots.push({lotId: lotId(lot), grams, expiryDate: lot.expiryDate});
    }
    byIngredient[ingredientId] = {requiredGrams, coveredGrams: round(requiredGrams - Math.max(needed, 0)), fromLots};
  }
  return {byIngredient, remainingLots};
}
