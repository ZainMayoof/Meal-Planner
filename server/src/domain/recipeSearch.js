export const ALLERGENS = ['egg', 'milk', 'wheat', 'peanut', 'tree-nut', 'fish', 'soy', 'crustacean'];

// Words a user may have typed into the free-text allergies field.
const ALLERGY_WORDS = {
  eggs: ['egg'], dairy: ['milk'], gluten: ['wheat'], peanuts: ['peanut'], 'tree nut': ['tree-nut'],
  'tree nuts': ['tree-nut'], 'tree-nuts': ['tree-nut'], nuts: ['peanut', 'tree-nut'],
  soya: ['soy'], shellfish: ['crustacean'], shrimp: ['crustacean']
};
const DIET_STRICTNESS = ['balanced', 'vegetarian', 'vegan'];

export function mergePreferences(query, preferences) {
  const diets = [query.diet, preferences.diet?.toLowerCase()].filter(Boolean);
  const diet = diets.sort((a, b) => DIET_STRICTNESS.indexOf(b) - DIET_STRICTNESS.indexOf(a))[0];
  const allergens = new Set(query.excludeAllergens ?? []);
  const unrecognized = [];

  for (const entry of preferences.allergies ?? []) {
    for (const word of entry.split(',').map(part => part.trim().toLowerCase()).filter(Boolean)) {
      if (ALLERGENS.includes(word)) allergens.add(word);
      else if (ALLERGY_WORDS[word]) ALLERGY_WORDS[word].forEach(tag => allergens.add(tag));
      else if (word !== 'none') unrecognized.push(word);
    }
  }
  return {filters: {...query, diet, excludeAllergens: [...allergens]}, unrecognized};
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

export function relaxations(recipes, filters, ingredients) {
  return Object.keys(filters)
    .map(removeFilter => {
      const {[removeFilter]: removed, ...rest} = filters;
      return {removeFilter, resultCount: filterRecipes(recipes, rest, ingredients).length};
    })
    .sort((a, b) => b.resultCount - a.resultCount);
}
