import {Router} from 'express';
import mongoose from 'mongoose';
import {z} from 'zod';
import {getCatalogue} from '../catalogue/cache.js';
import {isDate, today, weekStartOf} from '../domain/dates.js';
import {
  budgetFor, calendar, generatePlan, MEAL_WARNING_CODES, mealWarnings, overBudgetWarning, priceMeals, suggestReplacements,
  varietyWarnings
} from '../domain/planner.js';
import {requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {InventoryItem} from '../models/InventoryItem.js';
import {MealPlan} from '../models/MealPlan.js';

const sunday = z.string().refine(value => isDate(value) && weekStartOf(value) === value, {message: 'Use a Sunday as YYYY-MM-DD.'});

const generateBody = z.strictObject({
  weekStart: sunday.optional(),
  overwrite: z.boolean().default(false),
  seed: z.number().int().min(0).max(2147483647).default(0)
});
const weekParams = z.object({weekStart: sunday});
const suggestionQuery = z.object({limit: z.coerce.number().int().min(1).max(20).default(5)});
const mealPatch = z.strictObject({
  recipeId: z.string().min(1).optional(),
  servings: z.number().int().min(1).max(12).optional(),
  locked: z.boolean().optional(),
  acknowledgeAllergen: z.boolean().optional(),
  revision: z.number().int().min(0)
}).refine(body => body.recipeId !== undefined || body.servings !== undefined || body.locked !== undefined,
  {message: 'Send recipeId, servings or locked.'});

const todayFor = req => today(req.app.locals.clock, req.app.locals.config.timezone);
const stockFor = req => InventoryItem.find({userId: req.userId, status: 'active', ingredientId: {$ne: null}}).lean();
const changed = () => new AppError('CONFLICT', 'The plan changed, reload and try again.');

// Diet and allergy warnings are worked out on every response, against current preferences.
function present(plan, catalogue, preferences) {
  const {_id, userId, meals, warnings, ...fields} = plan;
  const list = meals.map(({_id: id, ...meal}) => ({id, ...meal}));
  return {
    id: _id,
    ...fields,
    meals: list,
    days: calendar({catalogue, meals: list, weekStart: plan.weekStart}),
    warnings: [
      ...warnings.filter(warning => !MEAL_WARNING_CODES.includes(warning.code)),
      ...mealWarnings({catalogue, preferences, meals: list})
    ]
  };
}

async function findPlan(req, weekStart) {
  const plan = await MealPlan.findOne({userId: req.userId, weekStart}).lean();
  if (!plan) throw new AppError('NOT_FOUND', 'No meal plan for that week.');
  return plan;
}

async function findMeal(req) {
  const {planId, mealId} = req.params;
  const missing = new AppError('NOT_FOUND', 'Meal not found.');
  if (!mongoose.isObjectIdOrHexString(planId)) throw missing;
  const plan = await MealPlan.findOne({_id: planId, userId: req.userId}).lean();
  const meal = plan?.meals.find(item => String(item._id) === mealId);
  if (!meal) throw missing;
  return {plan, meal};
}

export const mealPlansRouter = Router();
mealPlansRouter.use(requireUser);

// UC06, FR07, FR08
mealPlansRouter.post('/generate', validate({body: generateBody}), async (req, res) => {
  const {overwrite, seed, ...body} = req.valid.body;
  const todayDate = todayFor(req);
  const weekStart = body.weekStart ?? weekStartOf(todayDate);
  if (weekStart < weekStartOf(todayDate)) {
    const message = 'Past weeks cannot be planned.';
    throw new AppError('VALIDATION_ERROR', message, [{field: 'weekStart', message}]);
  }

  const existing = await MealPlan.findOne({userId: req.userId, weekStart}).lean();
  if (existing && !overwrite) throw new AppError('CONFLICT', 'A plan already exists for that week. Send overwrite: true.');

  // Regenerating keeps locked, cooked, skipped and past meals.
  const keep = (existing?.meals ?? []).filter(meal => meal.locked || meal.status !== 'planned' || meal.date < todayDate);
  const catalogue = await getCatalogue();
  const result = generatePlan({
    catalogue, user: req.user, lots: await stockFor(req), weekStart, today: todayDate, lockedMeals: keep, seed
  });
  if (!result.ok) {
    throw new AppError('PLAN_INFEASIBLE', 'No plan satisfies your preferences.', result.failedConstraints);
  }

  const {diet, allergies, dailyCalorieTarget, householdServings, weeklyBudgetBhd} = req.user.preferences;
  const data = {
    timezone: req.app.locals.config.timezone,
    generatedAt: new Date(),
    preferencesSnapshot: {diet, allergies, dailyCalorieTarget, householdServings, weeklyBudgetBhd},
    meals: result.meals,
    budget: result.budget,
    warnings: result.warnings
  };

  let plan;
  if (existing) {
    plan = await MealPlan.findOneAndUpdate(
      {_id: existing._id, userId: req.userId, revision: existing.revision},
      {$set: data, $inc: {revision: 1}},
      {new: true, runValidators: true}
    ).lean();
    if (!plan) throw changed();
  } else {
    try {
      plan = (await MealPlan.create({...data, userId: req.userId, weekStart})).toObject();
    } catch (error) {
      if (error.code === 11000) throw changed();
      throw error;
    }
  }
  res.status(201).json(present(plan, catalogue, req.user.preferences));
});

// FR09
mealPlansRouter.get('/current', async (req, res) => {
  const plan = await findPlan(req, weekStartOf(todayFor(req)));
  res.json(present(plan, await getCatalogue(), req.user.preferences));
});

// FR09
mealPlansRouter.get('/week/:weekStart', validate({params: weekParams}), async (req, res) => {
  const plan = await findPlan(req, req.valid.params.weekStart);
  res.json(present(plan, await getCatalogue(), req.user.preferences));
});

// UC07
mealPlansRouter.get('/:planId/meals/:mealId/suggestions', validate({query: suggestionQuery}), async (req, res) => {
  const {plan, meal} = await findMeal(req);
  const items = suggestReplacements({
    catalogue: await getCatalogue(), user: req.user, lots: await stockFor(req),
    meals: plan.meals, meal, today: todayFor(req), limit: req.valid.query.limit
  });
  res.json({items});
});

// UC07, FR09
mealPlansRouter.patch('/:planId/meals/:mealId', validate({body: mealPatch}), async (req, res) => {
  const {recipeId, servings, locked, acknowledgeAllergen, revision} = req.valid.body;
  const {plan, meal} = await findMeal(req);
  const catalogue = await getCatalogue();
  const edits = recipeId !== undefined || servings !== undefined;
  if (edits && meal.status !== 'planned') throw new AppError('CONFLICT', `A ${meal.status} meal cannot be changed.`);
  if (edits && meal.date < todayFor(req)) throw new AppError('CONFLICT', 'A past meal cannot be changed.');

  const changes = {...(locked !== undefined && {locked}), ...(servings !== undefined && {servings}), ...(edits && {source: 'manual'})};
  if (recipeId !== undefined) {
    const recipe = catalogue.recipes.get(recipeId);
    if (!recipe?.eligibleMeals.includes(meal.slot)) {
      const message = `Choose a recipe that can be served for ${meal.slot}.`;
      throw new AppError('VALIDATION_ERROR', message, [{field: 'recipeId', message}]);
    }
    // C3: an allergen conflict is a health risk and needs explicit acknowledgement.
    const allergens = req.user.preferences.allergies.filter(tag => recipe.allergenSet.has(tag));
    if (allergens.length && !acknowledgeAllergen) {
      throw new AppError('ALLERGEN_CONFLICT', `${recipe.title} contains ${allergens.join(', ')}.`,
        allergens.map(allergen => ({allergen})));
    }
    Object.assign(changes, {recipeId, title: recipe.title, kcalPerServing: recipe.nutrition.perServing?.kcal ?? null});
  }

  const meals = plan.meals.map(item => item === meal ? {...item, ...changes} : item);
  const priced = priceMeals({catalogue, meals, lots: await stockFor(req), today: todayFor(req)});
  const budget = budgetFor(priced.totalBhd, req.user.preferences.weeklyBudgetBhd);
  const warnings = [
    ...plan.warnings.filter(warning => warning.code === 'SLOT_UNFILLED'),
    ...varietyWarnings(priced.meals),
    ...(budget.overBudget ? [overBudgetWarning(budget)] : [])
  ];

  const updated = await MealPlan.findOneAndUpdate(
    {_id: plan._id, userId: req.userId, revision},
    {$set: {meals: priced.meals, budget, warnings}, $inc: {revision: 1}},
    {new: true, runValidators: true}
  ).lean();
  if (!updated) throw changed();
  res.json(present(updated, catalogue, req.user.preferences));
});
