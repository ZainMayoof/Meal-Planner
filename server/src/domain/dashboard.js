import {budgetSummary} from './budget.js';
import {presentLot} from './inventory.js';
import {calendar, SLOTS} from './planner.js';
import {buildShoppingList} from './shopping.js';

const MAX_EXPIRING = 6;
const PREVIEW_ITEMS = 8;

// FR03. `plan` is null when this week has not been planned. `lots` are all active fridge lots.
export function buildDashboard({user, plan, lots, stored, catalogue, today}) {
  const {preferences} = user;
  const meals = plan?.meals ?? [];
  const day = plan && calendar({catalogue, meals, weekStart: plan.weekStart}).find(item => item.date === today);
  const kcal = day?.totals.kcal ?? 0;
  const matchable = lots.filter(lot => lot.ingredientId);
  const list = plan && buildShoppingList(plan, matchable, catalogue, today, stored);

  return {
    today,
    user: {name: user.name},
    todaysMeals: meals
      .filter(meal => meal.date === today)
      .sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot))
      .map(meal => ({
        id: meal._id,
        slot: meal.slot,
        recipeId: meal.recipeId,
        title: meal.title,
        servings: meal.servings,
        kcalPerServing: meal.kcalPerServing,
        status: meal.status,
        imageUrl: catalogue.recipes.get(meal.recipeId)?.imageUrl ?? null
      })),
    // Per person, skipped meals left out.
    nutritionToday: {
      kcal,
      proteinG: day?.totals.proteinG ?? 0,
      targetKcal: preferences.dailyCalorieTarget,
      pct: Math.round(kcal / preferences.dailyCalorieTarget * 100)
    },
    expiringSoon: lots
      .map(lot => presentLot(lot, today))
      .filter(lot => lot.expiryState === 'soon')
      .sort((a, b) => a.daysToExpiry - b.daysToExpiry)
      .slice(0, MAX_EXPIRING),
    shoppingPreview: {
      items: list?.items.slice(0, PREVIEW_ITEMS) ?? [],
      totalCount: list?.items.length ?? 0,
      toBuyCount: list?.totals.toBuyCount ?? 0
    },
    budget: plan ? budgetSummary({plan, lots: matchable, catalogue, today, stored, preferences}) : null,
    planId: plan?._id ?? null
  };
}
