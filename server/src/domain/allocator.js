// Rounds grams to 3 decimals. Much faster than the money helper, which matters in the planner.
export const roundGrams = value => Math.round(value * 1000) / 1000;

const lotId = lot => String(lot.id ?? lot._id);

// Shares fridge stock between required ingredients, earliest expiry first.
// Used by recipe matching, planning, the shopping list and cooking. Inputs are not changed.
export function allocate(requiredGramsByIngredient, lots, onDate) {
  const remainingLots = lots.map(lot => ({...lot}));
  // Grouped by ingredient, so each requirement only looks at its own lots.
  const usable = new Map();
  for (const lot of remainingLots) {
    if (!lot.ingredientId || !(lot.grams > 0) || lot.status === 'empty' || lot.expiryDate < onDate) continue;
    if (!(lot.ingredientId in requiredGramsByIngredient)) continue;
    const group = usable.get(lot.ingredientId);
    if (group) group.push(lot);
    else usable.set(lot.ingredientId, [lot]);
  }
  // ISO dates sort correctly as plain strings.
  for (const group of usable.values()) {
    group.sort((a, b) => (a.expiryDate < b.expiryDate ? -1 : a.expiryDate > b.expiryDate ? 1 : 0));
  }

  const byIngredient = {};
  for (const [ingredientId, requiredGrams] of Object.entries(requiredGramsByIngredient)) {
    let needed = requiredGrams;
    const fromLots = [];
    for (const lot of usable.get(ingredientId) ?? []) {
      if (needed <= 0) break;
      const grams = roundGrams(Math.min(needed, lot.grams));
      lot.grams = roundGrams(lot.grams - grams);
      needed = roundGrams(needed - grams);
      fromLots.push({lotId: lotId(lot), grams, expiryDate: lot.expiryDate});
    }
    byIngredient[ingredientId] = {requiredGrams, coveredGrams: roundGrams(requiredGrams - Math.max(needed, 0)), fromLots};
  }
  return {byIngredient, remainingLots};
}
