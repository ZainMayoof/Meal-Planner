import {DIETS} from './preferences.js';

export function mergePreferences(query, preferences) {
  const diets = [query.diet, preferences.diet].filter(Boolean);
  const diet = diets.sort((a, b) => DIETS.indexOf(b) - DIETS.indexOf(a))[0];
  const excludeAllergens = [...new Set([...query.excludeAllergens ?? [], ...preferences.allergies ?? []])];
  return {...query, diet, excludeAllergens};
}

// Keeps only the filters that narrow the results.
export function activeFilters(input) {
  const keys = ['q', 'meal', 'diet', 'excludeAllergens', 'maxMinutes', 'maxKcal', 'minProteinG', 'maxCostPerServingBhd'];
  return Object.fromEntries(keys
    .filter(key => {
      const value = input[key];
      if (value === undefined || value === '' || (key === 'diet' && value === 'balanced')) return false;
      return !(Array.isArray(value) && value.length === 0);
    })
    .map(key => [key, input[key]]));
}

const known = value => value !== null && value !== undefined;

const tests = {
  q: (recipe, q, ingredients) => {
    const needle = q.toLowerCase();
    const words = recipe.ingredients.flatMap(line => {
      const ingredient = ingredients.get(line.ingredientId);
      return ingredient ? [ingredient.name, ...ingredient.aliases] : [];
    });
    return [recipe.title, ...words].some(text => text.toLowerCase().includes(needle));
  },
  meal: (recipe, meal) => recipe.eligibleMeals.includes(meal),
  diet: (recipe, diet) => recipe.dietTags.includes(diet),
  excludeAllergens: (recipe, excluded) => !excluded.some(tag => recipe.allergenSet.has(tag)),
  maxMinutes: (recipe, max) => recipe.estimatedMinutes <= max,
  maxKcal: (recipe, max) => known(recipe.nutrition.perServing?.kcal) && recipe.nutrition.perServing.kcal <= max,
  minProteinG: (recipe, min) => known(recipe.nutrition.perServing?.proteinG) && recipe.nutrition.perServing.proteinG >= min,
  maxCostPerServingBhd: (recipe, max) => known(recipe.cost.perServingBhd) && recipe.cost.perServingBhd <= max
};

export const filterRecipes = (recipes, filters, ingredients) => recipes.filter(
  recipe => Object.entries(filters).every(([key, value]) => tests[key](recipe, value, ingredients))
);

const sortValue = {
  title: () => 0,
  minutes: recipe => recipe.estimatedMinutes,
  cost: recipe => recipe.cost.perServingBhd ?? Infinity,
  kcal: recipe => recipe.nutrition.perServing?.kcal ?? Infinity
};

export const sortRecipes = (recipes, sort) => [...recipes].sort(
  (a, b) => sortValue[sort](a) - sortValue[sort](b) || a.title.localeCompare(b.title)
);

// Allergen exclusions are a safety filter, so removing them is never suggested.
export function relaxations(recipes, filters, ingredients) {
  return Object.keys(filters)
    .filter(key => key !== 'excludeAllergens')
    .map(removeFilter => {
      const {[removeFilter]: removed, ...rest} = filters;
      return {removeFilter, resultCount: filterRecipes(recipes, rest, ingredients).length};
    })
    .sort((a, b) => b.resultCount - a.resultCount);
}
