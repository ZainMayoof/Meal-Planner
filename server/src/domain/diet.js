const MEAT_FISH = new Set(['chicken', 'beef', 'tuna', 'salmon', 'shrimp']);
const OTHER_ANIMAL = new Set(['egg', 'milk', 'yogurt', 'parmesan', 'cheddar', 'cream', 'mozzarella', 'honey']);

// Recipes carry no diet tag, so it is derived from the ingredient ids.
// "Balanced" has no restriction and therefore needs no tag.
export function dietTags(recipe) {
  const ids = recipe.ingredients.map(line => line.ingredientId);
  if (ids.some(id => MEAT_FISH.has(id))) return [];
  return ids.some(id => OTHER_ANIMAL.has(id)) ? ['vegetarian'] : ['vegetarian', 'vegan'];
}
