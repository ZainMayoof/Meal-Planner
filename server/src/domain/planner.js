import {round} from '../../../catalogue/src/calculations.mjs';
import {allocate, roundGrams} from './allocator.js';
import {addDays, daysBetween, weekdayName} from './dates.js';

export const SLOTS = ['breakfast', 'lunch', 'dinner'];

// Score weights. `expiry` is per gram and `cost` is per BHD.
export const W = {coverage: 2, expiry: 0.03, cost: 0.5, kcal: 3, time: 0.5, jitter: 0.75};

const CALORIE_SHARE = {breakfast: 0.25, lunch: 0.35, dinner: 0.4};
const PLURAL = {breakfast: 'breakfasts', lunch: 'lunches', dinner: 'dinners'};
const ACTIVE_MINUTES = {'cooked-04': 10}; // The rest of its 490 minutes is overnight soaking.
const NO_EXPIRY = '9999-12-31';
const SOON_DAYS = 3;
const WEEKLY_USES = 2;
const RELAXED_WEEKLY_USES = 3;

const position = meal => `${meal.date}.${SLOTS.indexOf(meal.slot)}`;
const inOrder = meals => [...meals].sort((a, b) => position(a).localeCompare(position(b)));

const fitsDiet = (recipe, diet) => diet === 'balanced' || recipe.dietTags.includes(diet);
const allergenFree = (recipe, allergies) => !allergies.some(tag => recipe.allergenSet.has(tag));
const eligible = (catalogue, slot) => [...catalogue.recipes.values()]
  .filter(recipe => recipe.eligibleMeals.includes(slot))
  .sort((a, b) => a.id.localeCompare(b.id));

const candidatesFor = (catalogue, slot, preferences) => eligible(catalogue, slot)
  .filter(recipe => fitsDiet(recipe, preferences.diet) && allergenFree(recipe, preferences.allergies));

// UC06 alternate flow. Suggestions may relax the diet but never an allergy.
function failedConstraint(catalogue, slot, {diet, allergies}) {
  const all = eligible(catalogue, slot);
  const dietFit = all.filter(recipe => fitsDiet(recipe, diet));
  const constraint = dietFit.length === 0 || allergies.length === 0 ? 'diet' : 'allergies';

  const relaxed = (diet === 'vegan' ? ['vegetarian', 'balanced'] : diet === 'vegetarian' ? ['balanced'] : [])
    .map(next => ({diet: next, count: all.filter(recipe => fitsDiet(recipe, next) && allergenFree(recipe, allergies)).length}))
    .find(option => option.count > 0);
  const cause = constraint === 'diet'
    ? `No ${diet} ${slot} recipes exist in the catalogue (0 of ${all.length}).`
    : `Every ${diet === 'balanced' ? '' : `${diet} `}${slot} recipe contains one of your allergens (0 of ${dietFit.length}).`;
  const advice = relaxed
    ? `Switch to ${relaxed.diet} (${relaxed.count} available) or plan ${PLURAL[slot]} yourself.`
    : `Plan ${PLURAL[slot]} yourself.`;

  return {
    slot,
    constraint,
    candidatesBefore: constraint === 'diet' ? all.length : dietFit.length,
    candidatesAfter: 0,
    suggestion: `${cause} ${advice}`
  };
}

// Cooks a recipe against the simulated stock, buying whole packs for what is missing.
function shop(catalogue, recipe, servings, date, lots) {
  const required = {};
  for (const line of recipe.ingredients) {
    if (catalogue.ingredients.get(line.ingredientId).costExempt) continue;
    required[line.ingredientId] = (required[line.ingredientId] ?? 0) + line.grams * servings / recipe.servings;
  }
  const {byIngredient, remainingLots} = allocate(required, lots, date);
  const nextLots = remainingLots.filter(lot => lot.grams > 0);
  let total = 0;
  let covered = 0;
  let expiring = 0;
  let cost = 0;

  for (const [ingredientId, line] of Object.entries(byIngredient)) {
    total += line.requiredGrams;
    covered += line.coveredGrams;
    for (const used of line.fromLots) {
      if (daysBetween(date, used.expiryDate) <= SOON_DAYS) expiring += used.grams;
    }
    const missing = roundGrams(line.requiredGrams - line.coveredGrams);
    const product = catalogue.products.get(catalogue.ingredients.get(ingredientId).productId);
    if (missing <= 0 || !product?.usableGrams) continue;
    const packs = Math.ceil(missing / product.usableGrams);
    cost += packs * product.priceBhd;
    const leftover = roundGrams(packs * product.usableGrams - missing);
    if (leftover > 0) {
      nextLots.push({id: `bought-${ingredientId}-${nextLots.length}`, ingredientId, grams: leftover, expiryDate: NO_EXPIRY});
    }
  }
  return {coverage: total ? covered / total : 1, expiring, cost: round(cost), lots: nextLots};
}

// Small repeatable pseudo-random number in [0, 1) for a seed and a key.
function random(seed, key) {
  let hash = 2166136261 ^ seed;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  let t = hash + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function score(recipe, slot, bought, preferences) {
  const target = preferences.dailyCalorieTarget;
  const kcal = recipe.nutrition.perServing?.kcal ?? 0;
  const minutes = ACTIVE_MINUTES[recipe.id] ?? recipe.estimatedMinutes;
  return W.coverage * bought.coverage
    + W.expiry * bought.expiring
    - W.cost * bought.cost
    - W.kcal * Math.abs(kcal - CALORIE_SHARE[slot] * target) / target
    - W.time * Math.max(0, minutes - 45) / 60;
}

// Never twice a day or on consecutive days, and at most `weeklyUses` times a week.
function allowed(recipe, date, meals, weeklyUses) {
  // Skipped meals were never eaten, so they do not count.
  const same = meals.filter(meal => meal.recipeId === recipe.id && meal.status !== 'skipped');
  return same.length < weeklyUses && !same.some(meal => Math.abs(daysBetween(meal.date, date)) <= 1);
}

const repeatsTooOften = meals => {
  const uses = new Map();
  for (const meal of meals) {
    if (meal.status !== 'skipped') uses.set(meal.recipeId, (uses.get(meal.recipeId) ?? 0) + 1);
  }
  return [...uses.values()].some(count => count > WEEKLY_USES);
};

// Read from the meals themselves, so the warning goes away when the repeats do.
export const varietyWarnings = meals => repeatsTooOften(meals)
  ? [{code: 'VARIETY_RELAXED', message: 'Some recipes appear more than twice this week.'}]
  : [];

const buildMeal = (recipe, date, slot, servings) => ({
  date,
  slot,
  recipeId: recipe.id,
  title: recipe.title,
  servings,
  kcalPerServing: recipe.nutrition.perServing?.kcal ?? null,
  estCostBhd: 0,
  locked: false,
  source: 'generated',
  status: 'planned',
  deductions: [],
  shortfall: []
});

// One meal against the stock left by the meals before it.
// Cooked and past meals keep their recorded cost, and skipped meals cost nothing.
function step(catalogue, meal, stock, today) {
  if (meal.status === 'skipped') return {meal: {...meal, estCostBhd: 0}, stock, expiring: 0};
  const recipe = catalogue.recipes.get(meal.recipeId);
  // A recipe no longer in the catalogue keeps its recorded cost.
  if (meal.status === 'cooked' || meal.date < today || !recipe) return {meal: {...meal}, stock, expiring: 0};
  const bought = shop(catalogue, recipe, meal.servings, meal.date, stock);
  return {meal: {...meal, estCostBhd: bought.cost}, stock: bought.lots, expiring: bought.expiring};
}

// Walks the plan in order. Each meal's cost is what its new packs add.
export function priceMeals({catalogue, meals, lots, today}) {
  let stock = lots;
  let expiringGrams = 0;
  const priced = inOrder(meals).map(meal => {
    const result = step(catalogue, meal, stock, today);
    stock = result.stock;
    expiringGrams += result.expiring;
    return result.meal;
  });
  const totalBhd = round(priced.reduce((sum, meal) => sum + (meal.estCostBhd ?? 0), 0));
  return {meals: priced, expiringGrams: round(expiringGrams), totalBhd};
}

export function budgetFor(totalBhd, weeklyBudgetBhd) {
  return {estimatedCostBhd: totalBhd, weeklyBudgetBhd, overBudget: totalBhd > weeklyBudgetBhd, priceIsEstimate: true};
}

export const overBudgetWarning = budget => ({
  code: 'OVER_BUDGET',
  message: `Estimated cost ${budget.estimatedCostBhd} BHD is over the weekly budget of ${budget.weeklyBudgetBhd} BHD.`
});

export function calendar({catalogue, meals, weekStart}) {
  return Array.from({length: 7}, (unused, index) => {
    const date = addDays(weekStart, index);
    const onDay = meals.filter(meal => meal.date === date);
    const eaten = onDay.filter(meal => meal.status !== 'skipped');
    const total = pick => round(eaten.reduce((sum, meal) => sum + (pick(meal) ?? 0), 0), 1);
    return {
      date,
      weekday: weekdayName(date),
      meals: Object.fromEntries(SLOTS.map(slot => [slot, onDay.find(meal => meal.slot === slot) ?? null])),
      // Per person.
      totals: {
        kcal: total(meal => meal.kcalPerServing),
        proteinG: total(meal => catalogue.recipes.get(meal.recipeId)?.nutrition.perServing?.proteinG)
      }
    };
  });
}

// UC09: swap the costliest meals for cheaper ones until the plan fits or nothing helps.
// Swaps that would waste expiring food are only made if the budget cannot be met without them.
function fitBudget({catalogue, preferences, meals, lots, today, budget, weeklyUses, fixed}) {
  const price = list => priceMeals({catalogue, meals: list, lots, today});

  const cheaper = (current, keepExpiring) => {
    const ordered = current.meals;
    // The state before each meal, so a swap only recalculates the meals from there on.
    const before = [{stock: lots, cost: 0, expiring: 0}];
    for (const meal of ordered) {
      const {stock, cost, expiring} = before.at(-1);
      const result = step(catalogue, meal, stock, today);
      before.push({stock: result.stock, cost: cost + (result.meal.estCostBhd ?? 0), expiring: expiring + result.expiring});
    }

    const costliest = ordered
      .map((meal, index) => ({meal, index}))
      .filter(({meal}) => !fixed.has(position(meal)))
      .sort((a, b) => b.meal.estCostBhd - a.meal.estCostBhd);

    for (const {meal, index} of costliest) {
      const others = ordered.filter(other => other !== meal);
      let bestTotal = current.totalBhd;
      let best = null;
      for (const recipe of candidatesFor(catalogue, meal.slot, preferences)) {
        if (recipe.id === meal.recipeId || !allowed(recipe, meal.date, others, weeklyUses)) continue;
        const swap = buildMeal(recipe, meal.date, meal.slot, meal.servings);
        let {stock, cost, expiring} = before[index];
        let next = index;
        // Costs only add up, so stop once this swap can no longer be the cheapest.
        for (; next < ordered.length && cost < bestTotal - 0.0005; next += 1) {
          const result = step(catalogue, next === index ? swap : ordered[next], stock, today);
          stock = result.stock;
          cost += result.meal.estCostBhd ?? 0;
          expiring += result.expiring;
        }
        if (next < ordered.length || round(cost) >= bestTotal) continue;
        if (keepExpiring && round(expiring) < current.expiringGrams) continue;
        bestTotal = round(cost);
        best = swap;
      }
      if (best) return price([...others, best]);
    }
    return null;
  };

  let current = price(meals);
  for (const keepExpiring of [true, false]) {
    while (current.totalBhd > budget) {
      const next = cheaper(current, keepExpiring);
      if (!next) break;
      current = next;
    }
  }
  return current;
}

// UC06, FR07, FR08. Pure and repeatable for a given seed.
export function generatePlan({catalogue, user, lots, weekStart, today, fromDate = today, lockedMeals = [], seed = 0}) {
  const {preferences} = user;
  const fixed = new Map(lockedMeals.map(meal => [position(meal), meal]));
  const week = Array.from({length: 7}, (unused, index) => addDays(weekStart, index))
    .flatMap(date => SLOTS.map(slot => ({date, slot})));
  const open = week.filter(item => item.date >= fromDate && !fixed.has(position(item)));

  const failedConstraints = SLOTS
    .filter(slot => open.some(item => item.slot === slot) && candidatesFor(catalogue, slot, preferences).length === 0)
    .map(slot => failedConstraint(catalogue, slot, preferences));
  if (failedConstraints.length) return {ok: false, failedConstraints};

  const meals = [...lockedMeals];
  const warnings = [];
  let stock = lots;
  let weeklyUses = WEEKLY_USES;

  for (const item of week) {
    const locked = fixed.get(position(item));
    if (locked) {
      const recipe = catalogue.recipes.get(locked.recipeId);
      if (recipe && locked.status === 'planned' && locked.date >= today) {
        stock = shop(catalogue, recipe, locked.servings, locked.date, stock).lots;
      }
      continue;
    }
    if (item.date < fromDate) continue;

    const candidates = candidatesFor(catalogue, item.slot, preferences);
    let usable = candidates.filter(recipe => allowed(recipe, item.date, meals, WEEKLY_USES));
    if (!usable.length) {
      usable = candidates.filter(recipe => allowed(recipe, item.date, meals, RELAXED_WEEKLY_USES));
      if (usable.length) weeklyUses = RELAXED_WEEKLY_USES;
    }
    if (!usable.length) {
      warnings.push({code: 'SLOT_UNFILLED', message: `No suitable recipe left for ${item.slot} on ${item.date}.`});
      continue;
    }

    let best = null;
    for (const recipe of usable) {
      const bought = shop(catalogue, recipe, preferences.householdServings, item.date, stock);
      const jitter = seed ? W.jitter * random(seed, `${position(item)}.${recipe.id}`) : 0;
      const value = score(recipe, item.slot, bought, preferences) + jitter;
      if (!best || value > best.value) best = {recipe, bought, value};
    }
    stock = best.bought.lots;
    meals.push(buildMeal(best.recipe, item.date, item.slot, preferences.householdServings));
  }

  const priced = fitBudget({
    catalogue, preferences, meals, lots, today, weeklyUses,
    budget: preferences.weeklyBudgetBhd, fixed: new Set(fixed.keys())
  });
  const budget = budgetFor(priced.totalBhd, preferences.weeklyBudgetBhd);
  warnings.push(...varietyWarnings(priced.meals));
  if (budget.overBudget) warnings.push(overBudgetWarning(budget));

  return {ok: true, meals: priced.meals, days: calendar({catalogue, meals: priced.meals, weekStart}), budget, warnings};
}

// Recipes that could replace a meal under the user's diet, allergies and the variety rule.
export function alternativesFor({catalogue, preferences, meals, meal}) {
  const others = meals.filter(other => position(other) !== position(meal));
  const candidates = candidatesFor(catalogue, meal.slot, preferences).filter(recipe => recipe.id !== meal.recipeId);
  const within = weeklyUses => candidates.filter(recipe => allowed(recipe, meal.date, others, weeklyUses));
  // A third use is offered only if the week already repeats that much, or nothing else is left.
  const usable = within(repeatsTooOften(meals) ? RELAXED_WEEKLY_USES : WEEKLY_USES);
  return usable.length ? usable : within(RELAXED_WEEKLY_USES);
}

// UC07: the best replacements for one meal, given the meals before it.
export function suggestReplacements({catalogue, user, lots, meals, meal, today, limit = 5}) {
  const others = meals.filter(other => position(other) !== position(meal));
  let stock = lots;
  for (const other of inOrder(others)) {
    if (position(other) >= position(meal)) break;
    const recipe = catalogue.recipes.get(other.recipeId);
    if (!recipe || other.status !== 'planned' || other.date < today) continue;
    stock = shop(catalogue, recipe, other.servings, other.date, stock).lots;
  }
  return alternativesFor({catalogue, preferences: user.preferences, meals, meal})
    .map(recipe => {
      const bought = shop(catalogue, recipe, meal.servings, meal.date, stock);
      return {recipe, bought, value: score(recipe, meal.slot, bought, user.preferences)};
    })
    .sort((a, b) => b.value - a.value || a.recipe.id.localeCompare(b.recipe.id))
    .slice(0, limit)
    .map(({recipe, bought}) => ({
      recipeId: recipe.id,
      title: recipe.title,
      kcalPerServing: recipe.nutrition.perServing?.kcal ?? null,
      estimatedMinutes: recipe.estimatedMinutes,
      estCostBhd: bought.cost,
      priceIsEstimate: true,
      imageUrl: recipe.imageUrl
    }));
}

export const MEAL_WARNING_CODES = ['DIET_MISMATCH', 'ALLERGEN_CONFLICT', 'RECIPE_UNAVAILABLE'];

// Checks every planned meal, since preferences can change after a meal was chosen.
export function mealWarnings({catalogue, preferences, meals}) {
  return meals.filter(meal => meal.status === 'planned').flatMap(meal => {
    const recipe = catalogue.recipes.get(meal.recipeId);
    const where = `${recipe?.title ?? meal.title} (${meal.slot}, ${meal.date})`;
    if (!recipe) {
      return [{code: 'RECIPE_UNAVAILABLE', message: `${where} is no longer in the catalogue. Choose another recipe.`}];
    }
    const allergens = preferences.allergies.filter(tag => recipe.allergenSet.has(tag));
    return [
      ...(fitsDiet(recipe, preferences.diet) ? [] : [{code: 'DIET_MISMATCH', message: `${where} is not ${preferences.diet}.`}]),
      ...(allergens.length ? [{code: 'ALLERGEN_CONFLICT', message: `${where} contains ${allergens.join(', ')}.`}] : [])
    ];
  });
}
