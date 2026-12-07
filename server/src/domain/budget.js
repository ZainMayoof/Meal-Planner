import {round} from '../../../catalogue/src/calculations.mjs';
import {alternativesFor} from './planner.js';
import {buildShoppingList} from './shopping.js';

const MAX_ALTERNATIVES = 5;

// The best single swap for each meal that lowers the shopping total, biggest saving first.
function cheaperAlternatives({plan, lots, catalogue, today, stored, preferences, total}) {
  return plan.meals
    .filter(meal => meal.status === 'planned' && meal.date >= today && !meal.locked)
    .flatMap(meal => {
      let best = null;
      for (const recipe of alternativesFor({catalogue, preferences, meals: plan.meals, meal})) {
        const meals = plan.meals.map(other => other === meal ? {...meal, recipeId: recipe.id, title: recipe.title} : other);
        const {totals} = buildShoppingList({...plan, meals}, lots, catalogue, today, stored);
        const saving = round(total - totals.estimatedCostBhd);
        if (saving > 0 && (!best || saving > best.savingBhd)) {
          best = {
            mealId: meal._id, date: meal.date, slot: meal.slot, currentTitle: meal.title,
            alternativeRecipeId: recipe.id, alternativeTitle: recipe.title, savingBhd: saving
          };
        }
      }
      return best ? [best] : [];
    })
    .sort((a, b) => b.savingBhd - a.savingBhd || a.date.localeCompare(b.date))
    .slice(0, MAX_ALTERNATIVES);
}

// UC09, FR12, FR13
export function budgetSummary({plan, lots, catalogue, today, stored, preferences}) {
  const {items, totals} = buildShoppingList(plan, lots, catalogue, today, stored);
  const weeklyBudgetBhd = preferences.weeklyBudgetBhd;
  const estimated = totals.estimatedCostBhd;
  const overBudget = estimated > weeklyBudgetBhd;

  const categories = new Map();
  for (const item of items) {
    categories.set(item.category, round((categories.get(item.category) ?? 0) + (item.estCostBhd ?? 0)));
  }
  const observedOn = [...catalogue.products.values()].map(product => product.evidence.observedOn).sort().at(-1);
  const priced = items.filter(item => item.estCostBhd !== null).length;

  return {
    weeklyBudgetBhd,
    estimatedCostBhd: estimated,
    spentBhd: totals.purchasedCostBhd,
    remainingBhd: round(weeklyBudgetBhd - totals.purchasedCostBhd),
    projectedRemainingBhd: round(weeklyBudgetBhd - estimated),
    overBudget,
    overByBhd: overBudget ? round(estimated - weeklyBudgetBhd) : 0,
    priceIsEstimate: true,
    note: `Talabat Mart listing prices observed ${observedOn}; not live checkout prices.`,
    byCategory: [...categories]
      .map(([category, estCostBhd]) => ({category, estCostBhd, share: estimated ? round(estCostBhd / estimated) : 0}))
      .sort((a, b) => b.estCostBhd - a.estCostBhd),
    ...(overBudget && {
      cheaperAlternatives: cheaperAlternatives({plan, lots, catalogue, today, stored, preferences, total: estimated})
    }),
    providers: [{name: 'Talabat Mart', itemsPriced: priced, itemsMissingPrice: items.length - priced}]
  };
}
