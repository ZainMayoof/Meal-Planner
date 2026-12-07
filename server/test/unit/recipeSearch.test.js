import {activeFilters, filterRecipes, mergePreferences, sortRecipes} from '../../src/domain/recipeSearch.js';
import {acceptedUnits} from '../../src/domain/units.js';

const ingredients = new Map([['egg', {name: 'Whole egg', aliases: ['hen egg']}]]);
const recipe = (title, minutes, kcal, protein, cost) => ({
  title,
  estimatedMinutes: minutes,
  eligibleMeals: ['lunch'],
  ingredients: [{ingredientId: 'egg'}],
  nutrition: {perServing: kcal === null ? null : {kcal, proteinG: protein}},
  cost: {perServingBhd: cost},
  dietTags: ['vegetarian'],
  allergenSet: new Set(['egg'])
});
const recipes = [recipe('Beta', 10, 500, 30, 1), recipe('Alpha', 30, null, null, null), recipe('Gamma', 20, 200, 5, 0.5)];
const titles = list => list.map(item => item.title);

test('numeric filters exclude unknown values', () => {
  expect(titles(filterRecipes(recipes, {maxKcal: 300}, ingredients))).toEqual(['Gamma']);
  expect(titles(filterRecipes(recipes, {minProteinG: 20}, ingredients))).toEqual(['Beta']);
  expect(titles(filterRecipes(recipes, {maxCostPerServingBhd: 0.6}, ingredients))).toEqual(['Gamma']);
  expect(titles(filterRecipes(recipes, {maxMinutes: 15}, ingredients))).toEqual(['Beta']);
});

test('text search covers title and ingredient aliases', () => {
  expect(filterRecipes(recipes, {q: 'HEN'}, ingredients)).toHaveLength(3);
  expect(titles(filterRecipes(recipes, {q: 'alp'}, ingredients))).toEqual(['Alpha']);
});

test('sorting puts unknown values last', () => {
  expect(titles(sortRecipes(recipes, 'title'))).toEqual(['Alpha', 'Beta', 'Gamma']);
  expect(titles(sortRecipes(recipes, 'minutes'))).toEqual(['Beta', 'Gamma', 'Alpha']);
  expect(titles(sortRecipes(recipes, 'kcal'))).toEqual(['Gamma', 'Beta', 'Alpha']);
  expect(titles(sortRecipes(recipes, 'cost'))).toEqual(['Gamma', 'Beta', 'Alpha']);
});

test('preferences keep the stricter diet and report unknown allergies', () => {
  const {filters, unrecognized} = mergePreferences(
    {diet: 'vegan', excludeAllergens: ['soy']},
    {diet: 'Vegetarian', allergies: ['Nuts, egg', 'None', 'kiwi']}
  );
  expect(filters.diet).toBe('vegan');
  expect(filters.excludeAllergens).toEqual(['soy', 'peanut', 'tree-nut', 'egg']);
  expect(unrecognized).toEqual(['kiwi']);
  expect(mergePreferences({}, {}).filters.excludeAllergens).toEqual([]);
});

test('filters that do not narrow results are dropped', () => {
  expect(activeFilters({q: '', diet: 'balanced', excludeAllergens: []})).toEqual({});
});

test('accepted units follow how the product is sold', () => {
  expect(acceptedUnits({}, {packageUnit: 'ml'})).toEqual(['g', 'kg', 'ml', 'L', 'cups']);
  expect(acceptedUnits({}, undefined)).toEqual(['g', 'kg']);
});
