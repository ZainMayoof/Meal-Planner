import {round} from '../../../catalogue/src/calculations.mjs';
import {allocate} from './allocator.js';
import {categoryOf} from './categories.js';
import {requiredGrams} from './cooking.js';
import {SLOTS} from './planner.js';

const upcoming = (plan, today) => plan.meals
  .filter(meal => meal.status === 'planned' && meal.date >= today)
  .sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));

// What the upcoming meals need beyond the fridge.
function shortfalls(plan, lots, catalogue, today) {
  let stock = lots;
  let usingFridge = 0;
  const missing = new Map();
  const meals = upcoming(plan, today);

  for (const meal of meals) {
    const recipe = catalogue.recipes.get(meal.recipeId);
    if (!recipe) continue;
    const {byIngredient, remainingLots} = allocate(
      requiredGrams(recipe, meal.servings, catalogue.ingredients), stock, meal.date
    );
    stock = remainingLots;
    if (Object.values(byIngredient).some(line => line.coveredGrams > 0)) usingFridge += 1;
    for (const [ingredientId, line] of Object.entries(byIngredient)) {
      const grams = round(line.requiredGrams - line.coveredGrams);
      if (grams <= 0) continue;
      const entry = missing.get(ingredientId) ?? {grams: 0, usedIn: []};
      entry.grams = round(entry.grams + grams);
      entry.usedIn.push({date: meal.date, slot: meal.slot, title: meal.title});
      missing.set(ingredientId, entry);
    }
  }
  return {missing, usingFridge, mealCount: meals.length};
}

// UC08, FR10, FR11. The list is derived every time; `stored` holds only the check-off state.
export function buildShoppingList(plan, lots, catalogue, today, stored = []) {
  const {missing, usingFridge, mealCount} = shortfalls(plan, lots, catalogue, today);
  const bought = new Map(stored.filter(item => item.purchased).map(item => [item.ingredientId, item]));
  const ids = new Set([...missing.keys(), ...bought.keys()]);

  const items = [...ids].map(ingredientId => {
    const ingredient = catalogue.ingredients.get(ingredientId);
    const product = catalogue.products.get(ingredient?.productId);
    const need = missing.get(ingredientId) ?? {grams: 0, usedIn: []};
    const purchase = bought.get(ingredientId);
    const packs = purchase ? purchase.packs : product?.usableGrams ? Math.ceil(need.grams / product.usableGrams) : null;
    const cost = purchase ? purchase.costBhd : packs === null ? null : round(packs * product.priceBhd);
    return {
      ingredientId,
      name: ingredient?.name ?? ingredientId,
      category: categoryOf(ingredientId),
      neededGrams: need.grams,
      packs,
      packLabel: product?.name ?? null,
      estCostBhd: cost,
      priceIsEstimate: true,
      priceObservedOn: product?.evidence.observedOn ?? null,
      talabatUrl: product?.url ?? null,
      usedIn: need.usedIn,
      purchased: Boolean(purchase),
      purchasedAt: purchase?.purchasedAt ?? null
    };
  }).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  const sum = list => round(list.reduce((total, item) => total + (item.estCostBhd ?? 0), 0));
  return {
    items,
    totals: {
      toBuyCount: items.filter(item => !item.purchased).length,
      estimatedCostBhd: sum(items),
      purchasedCostBhd: sum(items.filter(item => item.purchased))
    },
    mealsUsingFridgeItems: `${usingFridge} of ${mealCount}`
  };
}
