export const round = (value, digits = 3) => Number(value.toFixed(digits));
const positive = (n, name) => { if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be positive`); };
export function calculateRecipe(recipe, ingredients, products) {
  positive(recipe.servings, 'servings');
  if (!recipe.ingredients.length) throw new Error('ingredients required');
  const foods = new Map(ingredients.map(x => [x.id, x]));
  const packs = new Map(products.map(x => [x.id, x]));
  const nutrients = {kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0};
  const missingPrices = [], missingNutrition = [], missingNutrients = new Set();
  let knownCost = 0;
  for (const line of recipe.ingredients) {
    positive(line.grams, 'grams');
    const ingredient = foods.get(line.ingredientId);
    if (!ingredient) throw new Error(`Unknown ingredient ${line.ingredientId}`);
    if (!ingredient.nutrition) missingNutrition.push(ingredient.id);
    else for (const key of Object.keys(nutrients)) {
      const value = ingredient.nutrition.per100g[key];
      if (value === null) { missingNutrients.add(key); if(key !== 'fiberG') missingNutrition.push(ingredient.id); continue; }
      if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid nutrient ${ingredient.id}:${key}`);
      nutrients[key] += value * line.grams / 100;
    }
    if (ingredient.costExempt) continue;
    const product = packs.get(ingredient.productId);
    if (!product || !Number.isFinite(product.priceBhd) || product.priceBhd < 0 || !product.usableGrams) {
      missingPrices.push(ingredient.id); continue;
    }
    positive(product.usableGrams, 'usableGrams');
    knownCost += line.grams / product.usableGrams * product.priceBhd;
  }
  return {
    nutrition: {perServing: missingNutrition.length ? null : Object.fromEntries(Object.entries(nutrients).map(([k,v]) => [k, missingNutrients.has(k) ? null : round(v / recipe.servings, 1)])), missingIngredients: [...new Set(missingNutrition)], missingNutrients: [...missingNutrients]},
    cost: {currency: 'BHD', totalBhd: missingPrices.length ? null : round(knownCost), perServingBhd: missingPrices.length ? null : round(knownCost / recipe.servings), missingIngredients: [...new Set(missingPrices)]}
  };
}
