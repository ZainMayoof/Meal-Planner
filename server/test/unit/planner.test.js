import {load} from '../../../catalogue/src/io.mjs';
import {buildCatalogue} from '../../src/catalogue/cache.js';
import {daysBetween} from '../../src/domain/dates.js';
import {generatePlan, mealWarnings, priceMeals, suggestReplacements, varietyWarnings} from '../../src/domain/planner.js';

const data = load();
const catalogue = buildCatalogue([data.recipes, data.ingredients, data.products, data.images]);
const user = preferences => ({preferences: {
  diet: 'balanced', allergies: [], dailyCalorieTarget: 2000, householdServings: 2, weeklyBudgetBhd: 40, ...preferences
}});
const plan = (preferences, options = {}) => generatePlan({
  catalogue, user: user(preferences), lots: [], weekStart: '2026-12-06', today: '2026-12-06', ...options
});

function violations(meals, weeklyUses = 2) {
  return meals.filter(meal => {
    const same = meals.filter(other => other.recipeId === meal.recipeId);
    return same.length > weeklyUses || same.some(other => other !== meal && Math.abs(daysBetween(meal.date, other.date)) <= 1);
  });
}

test('a balanced user gets 21 meals without variety violations', () => {
  const result = plan();
  expect(result.ok).toBe(true);
  expect(result.meals).toHaveLength(21);
  expect(violations(result.meals)).toEqual([]);
  expect(result.days).toHaveLength(7);
  expect(result.days[0].totals.kcal).toBeGreaterThan(0);
});

test('mid-week plans only today onwards', () => {
  expect(plan({}, {today: '2026-12-09'}).meals).toHaveLength(12);
});

test('a milk allergy excludes every milk recipe', () => {
  const result = plan({allergies: ['milk']});
  expect(result.meals.length).toBeGreaterThan(0);
  expect(result.meals.filter(meal => catalogue.recipes.get(meal.recipeId).allergenSet.has('milk'))).toEqual([]);
});

test('vegan is infeasible at breakfast', () => {
  const result = plan({diet: 'vegan'});
  expect(result.ok).toBe(false);
  expect(result.failedConstraints[0]).toEqual({
    slot: 'breakfast',
    constraint: 'diet',
    candidatesBefore: 10,
    candidatesAfter: 0,
    suggestion: 'No vegan breakfast recipes exist in the catalogue (0 of 10). Switch to vegetarian (10 available) or plan breakfasts yourself.'
  });
});

test('allergy failures never suggest dropping an allergy', () => {
  const result = plan({allergies: ['egg', 'milk', 'wheat', 'peanut', 'tree-nut', 'fish', 'soy', 'crustacean']});
  const failed = result.ok ? [] : result.failedConstraints;
  expect(failed[0].constraint).toBe('allergies');
  expect(failed[0].suggestion).toBe('Every breakfast recipe contains one of your allergens (0 of 10). Plan breakfasts yourself.');
});

test('a vegetarian week stays within three uses', () => {
  const result = plan({diet: 'vegetarian'});
  const unfilled = result.warnings.filter(warning => warning.code === 'SLOT_UNFILLED').length;
  expect(result.meals.length).toBeGreaterThanOrEqual(18);
  expect(result.meals.length + unfilled).toBe(21);
  expect(violations(result.meals, 3)).toEqual([]);
});

test('stock expiring tomorrow is used in the first two days', () => {
  const lots = ['spinach', 'chicken'].map(id => ({id, ingredientId: id, grams: 100, expiryDate: '2026-12-07', status: 'active'}));
  const early = plan({}, {lots}).meals.filter(meal => meal.date <= '2026-12-07');
  // Grams actually drawn from each lot by the chosen meals.
  for (const lot of lots) {
    expect(priceMeals({catalogue, meals: early, lots: [lot], today: '2026-12-06'}).expiringGrams).toBeGreaterThan(0);
  }
});

test('a tiny budget warns and costs less than an unlimited one', () => {
  const free = plan({weeklyBudgetBhd: 1000});
  const tight = plan({weeklyBudgetBhd: 5});
  expect(tight.ok).toBe(true);
  expect(tight.warnings.map(warning => warning.code)).toContain('OVER_BUDGET');
  expect(tight.budget.estimatedCostBhd).toBeLessThan(free.budget.estimatedCostBhd);
  expect(violations(tight.meals, 3)).toEqual([]);
});

test('the same seed repeats a plan and another seed changes it', () => {
  expect(plan({}, {seed: 7})).toEqual(plan({}, {seed: 7}));
  const titles = seed => plan({}, {seed}).meals.map(meal => meal.recipeId);
  expect(titles(7)).not.toEqual(titles(8));
});

test('locked meals are kept', () => {
  const locked = {...plan().meals[0], recipeId: 'cooked-02', title: 'Locked', locked: true};
  expect(plan({}, {lockedMeals: [locked]}).meals[0]).toMatchObject({recipeId: 'cooked-02', title: 'Locked'});
});

test('suggestions and meal warnings respect preferences', () => {
  const {meals} = plan();
  const items = suggestReplacements({
    catalogue, user: user({allergies: ['egg']}), lots: [], meals, meal: meals[0], today: '2026-12-06'
  });
  expect(items.length).toBeGreaterThan(0);
  expect(items.filter(item => catalogue.recipes.get(item.recipeId).allergenSet.has('egg'))).toEqual([]);
  const manual = {...meals[0], recipeId: 'cooked-01', source: 'manual'};
  expect(mealWarnings({catalogue, preferences: user({diet: 'vegan', allergies: ['milk']}).preferences, meals: [manual]})
    .map(warning => warning.code)).toEqual(['DIET_MISMATCH', 'ALLERGEN_CONFLICT']);
});

test('suggestions do not add a third use to a week without repeats beyond two', () => {
  const {meals} = plan({weeklyBudgetBhd: 1000});
  expect(varietyWarnings(meals)).toEqual([]);
  const usedTwice = meal => meals.filter(other => other !== meal)
    .map(other => other.recipeId)
    .filter((id, index, ids) => ids.indexOf(id) !== index);
  for (const meal of meals) {
    const items = suggestReplacements({catalogue, user: user(), lots: [], meals, meal, today: '2026-12-06', limit: 20});
    expect(items.filter(item => usedTwice(meal).includes(item.recipeId))).toEqual([]);
  }
});

test('the variety warning follows the meals', () => {
  const meal = recipeId => ({recipeId, status: 'planned'});
  expect(varietyWarnings([meal('a'), meal('a'), meal('a')])).toHaveLength(1);
  expect(varietyWarnings([meal('a'), meal('a'), {recipeId: 'a', status: 'skipped'}])).toEqual([]);
});
