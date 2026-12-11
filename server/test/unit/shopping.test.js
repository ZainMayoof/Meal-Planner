import {load} from '../../../catalogue/src/io.mjs';
import {buildCatalogue} from '../../src/catalogue/cache.js';
import {budgetSummary} from '../../src/domain/budget.js';
import {CATEGORY_BY_INGREDIENT, fridgeCategory} from '../../src/domain/categories.js';
import {generatePlan} from '../../src/domain/planner.js';
import {buildShoppingList} from '../../src/domain/shopping.js';

const data = load();
const catalogue = buildCatalogue([data.recipes, data.ingredients, data.products, data.images]);
const TODAY = '2026-12-06';
const preferences = {diet: 'balanced', allergies: [], dailyCalorieTarget: 2000, householdServings: 2, weeklyBudgetBhd: 40};
const meal = {_id: 'm1', recipeId: 'cooked-01', title: 'Pancakes', servings: 2, status: 'planned', date: TODAY, slot: 'breakfast'};
const fullFridge = data.ingredients.map(item => ({
  id: item.id, ingredientId: item.id, grams: 1000000, expiryDate: '2027-12-31', status: 'active'
}));
const week = generatePlan({catalogue, user: {preferences}, lots: [], weekStart: TODAY, today: TODAY});
const plan = {meals: week.meals.map((item, index) => ({...item, _id: `m${index}`}))};

test('every ingredient has a category', () => {
  expect(Object.keys(CATEGORY_BY_INGREDIENT).sort()).toEqual(data.ingredients.map(item => item.id).sort());
  expect(fridgeCategory('bread')).toBe('Bakery');
  expect(fridgeCategory('beef')).toBe('Meat & Fish');
  expect(fridgeCategory('milk')).toBe('Dairy');
});

test('a fridge that covers the plan gives an empty list', () => {
  const list = buildShoppingList(plan, fullFridge, catalogue, TODAY);
  expect(list.items).toEqual([]);
  expect(list.mealsUsingFridgeItems).toBe('21 of 21');
});

test('100 g of flour with no stock is one pack', () => {
  const flour = buildShoppingList({meals: [meal]}, [], catalogue, TODAY).items.find(item => item.ingredientId === 'flour');
  expect(flour).toMatchObject({
    neededGrams: 100, packs: 1, estCostBhd: 0.535, category: 'Pantry', priceIsEstimate: true,
    priceObservedOn: '2026-12-05', usedIn: [{date: TODAY, slot: 'breakfast', title: 'Pancakes'}]
  });
});

test('past, cooked and expired stock are handled', () => {
  expect(buildShoppingList({meals: [meal]}, [], catalogue, '2026-12-07').items).toEqual([]);
  expect(buildShoppingList({meals: [{...meal, status: 'cooked'}]}, [], catalogue, TODAY).items).toEqual([]);
  const expired = fullFridge.map(lot => ({...lot, expiryDate: '2026-12-05'}));
  expect(buildShoppingList({meals: [meal]}, expired, catalogue, TODAY).items.length).toBeGreaterThan(0);
});

test('budget maths is rounded to 3 decimals', () => {
  const summary = budgetSummary({plan, lots: [], catalogue, today: TODAY, stored: [], preferences: {...preferences, weeklyBudgetBhd: 100.1}});
  const decimals = value => (String(value).split('.')[1] ?? '').length;
  const values = [summary.estimatedCostBhd, summary.projectedRemainingBhd, summary.remainingBhd,
    ...summary.byCategory.flatMap(item => [item.estCostBhd, item.share])];
  expect(values.filter(value => decimals(value) > 3)).toEqual([]);
  expect(summary.projectedRemainingBhd).toBeCloseTo(100.1 - summary.estimatedCostBhd, 3);
  expect(summary.overBudget).toBe(false);
  expect(summary.cheaperAlternatives).toBeUndefined();
});

test('over budget offers valid cheaper swaps, biggest saving first', () => {
  const strict = {...preferences, allergies: ['egg'], weeklyBudgetBhd: 1};
  const base = generatePlan({catalogue, user: {preferences: {...strict, weeklyBudgetBhd: 1000}}, lots: [], weekStart: TODAY, today: TODAY});
  const own = {meals: base.meals.map((item, index) => ({...item, _id: `m${index}`}))};
  const summary = budgetSummary({plan: own, lots: [], catalogue, today: TODAY, stored: [], preferences: strict});
  const swaps = summary.cheaperAlternatives;

  expect(summary.overBudget).toBe(true);
  expect(swaps.length).toBeGreaterThan(0);
  expect(swaps.length).toBeLessThanOrEqual(5);
  expect(swaps.map(swap => swap.savingBhd)).toEqual(swaps.map(swap => swap.savingBhd).sort((a, b) => b - a));
  for (const swap of swaps) {
    // The saving is what the shopping total really drops by.
    const meals = own.meals.map(item => item._id === swap.mealId ? {...item, recipeId: swap.alternativeRecipeId} : item);
    const {totals} = buildShoppingList({meals}, [], catalogue, TODAY);
    expect(swap.savingBhd).toBeCloseTo(summary.estimatedCostBhd - totals.estimatedCostBhd, 3);

    const recipe = catalogue.recipes.get(swap.alternativeRecipeId);
    expect(recipe.eligibleMeals).toContain(swap.slot);
    expect(recipe.allergenSet.has('egg')).toBe(false);
    const nearby = own.meals.filter(item => item._id !== swap.mealId && item.recipeId === recipe.id)
      .filter(item => Math.abs(new Date(item.date) - new Date(swap.date)) <= 86400000);
    expect(nearby).toEqual([]);
  }
});

test('need beyond a purchase is added to the estimate, not to what was paid', () => {
  const flourRow = (servings, addedToInventory, lots = []) => buildShoppingList(
    {meals: [{...meal, servings}]}, lots, catalogue, TODAY,
    [{ingredientId: 'flour', purchased: true, packs: 1, costBhd: 0.535, addedToInventory}]
  );
  const pick = list => list.items.find(item => item.ingredientId === 'flour');

  // 100 g needed and a 1 kg pack bought.
  expect(pick(flourRow(2, false))).toMatchObject({extraPacks: 0, estCostBhd: 0.535, paidBhd: 0.535});
  // 1,200 g needed: one more pack.
  expect(pick(flourRow(24, false))).toMatchObject({extraPacks: 1, estCostBhd: 1.07, paidBhd: 0.535});
  expect(flourRow(24, false).totals.purchasedCostBhd).toBe(0.535);
  // An item that needs another pack is still something to buy.
  expect(flourRow(24, false).totals.toBuyCount).toBe(flourRow(2, false).totals.toBuyCount + 1);
  // A row saved without the flag is not assumed to be outside the fridge.
  expect(pick(flourRow(24, undefined))).toMatchObject({extraPacks: 2});
  // The bought pack is in the fridge, so only the remaining 200 g is extra.
  const bought = [{id: 'f', ingredientId: 'flour', grams: 1000, expiryDate: '2027-01-01', status: 'active'}];
  expect(pick(flourRow(24, true, bought))).toMatchObject({neededGrams: 200, extraPacks: 1, estCostBhd: 1.07});
  expect(pick(flourRow(2, true, bought))).toMatchObject({neededGrams: 0, extraPacks: 0, estCostBhd: 0.535});
});
