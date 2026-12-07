import {Router} from 'express';
import mongoose from 'mongoose';
import {z} from 'zod';
import {getCatalogue} from '../catalogue/cache.js';
import {inTransaction} from '../db.js';
import {planCooking, requiredGrams, restoreLot, stockFingerprint} from '../domain/cooking.js';
import {mergeLot} from '../domain/inventory.js';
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

const replanBody = z.strictObject({
  fromDate: z.string().refine(isDate, {message: 'Use a real date as YYYY-MM-DD.'}).optional(),
  seed: z.number().int().min(0).max(2147483647).default(0),
  revision: z.number().int().min(0).optional()
});

const actionBody = z.strictObject({revision: z.number().int().min(0).optional()});

const snapshot = ({diet, allergies, dailyCalorieTarget, householdServings, weeklyBudgetBhd}) =>
  ({diet, allergies, dailyCalorieTarget, householdServings, weeklyBudgetBhd});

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

  const data = {
    timezone: req.app.locals.config.timezone,
    generatedAt: new Date(),
    preferencesSnapshot: snapshot(req.user.preferences),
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

// Reads the plan and meal inside the transaction, so the guarded update sees the same state.
async function mealInSession(req, session) {
  const {planId, mealId} = req.params;
  const valid = [planId, mealId].every(id => mongoose.isObjectIdOrHexString(id));
  const plan = valid && await MealPlan.findOne({_id: planId, userId: req.userId}).session(session).lean();
  const meal = plan && plan.meals.find(item => String(item._id) === mealId);
  if (!meal) throw new AppError('NOT_FOUND', 'Meal not found.');
  return {meal, revision: plan.revision};
}

// A late retry carries an old revision, so it cannot undo what happened since.
function assertCurrent(req, revision) {
  const sent = req.valid.body.revision;
  if (sent !== undefined && sent !== revision) throw changed();
}

// Returns cooked grams to a lot. If the emptied lot was meanwhile replaced by a new one
// with the same ingredient and expiry date, the grams join that lot instead.
async function giveBack(lot, grams, catalogue, session) {
  const ingredient = catalogue.ingredients.get(lot.ingredientId);
  const restored = restoreLot(lot, grams, ingredient, catalogue.products.get(ingredient?.productId));
  const replacement = lot.status === 'empty' && await InventoryItem.findOne({
    _id: {$ne: lot._id}, userId: lot.userId, ingredientId: lot.ingredientId, expiryDate: lot.expiryDate, status: 'active'
  }).session(session);
  const target = replacement || lot;
  target.set(replacement
    ? mergeLot(replacement, {unit: lot.unit, ...restored, gramsIsEstimate: lot.gramsIsEstimate})
    : restored);
  await target.save({session});
}

// Changes the status only if the meal is still in one of the expected states.
async function setStatus(req, session, from, changes) {
  const {planId, mealId} = req.params;
  const fields = Object.fromEntries(
    Object.entries({...changes, statusChangedAt: new Date()}).map(([key, value]) => [`meals.$.${key}`, value])
  );
  const {modifiedCount} = await MealPlan.updateOne(
    {_id: planId, userId: req.userId, meals: {$elemMatch: {_id: mealId, status: {$in: from}}}},
    {$set: fields, $inc: {revision: 1}},
    {session}
  );
  return modifiedCount === 1;
}

async function respondWithPlan(req, res, extra) {
  const plan = await MealPlan.findOne({_id: req.params.planId, userId: req.userId}).lean();
  res.json({...extra, plan: present(plan, await getCatalogue(), req.user.preferences)});
}

// UC10, FR14. Stock is deducted exactly once (C5).
mealPlansRouter.post('/:planId/meals/:mealId/cook', validate({body: actionBody}), async (req, res) => {
  const {recipes, ingredients} = await getCatalogue();
  const alreadyCooked = await inTransaction(async session => {
    const {meal, revision} = await mealInSession(req, session);
    if (meal.status === 'cooked') return true;
    assertCurrent(req, revision);
    const recipe = recipes.get(meal.recipeId);
    if (!recipe) throw new AppError('CONFLICT', 'This recipe is no longer available. Choose another recipe first.');
    if (!await setStatus(req, session, ['planned', 'skipped'], {status: 'cooked'})) return true;

    const lots = await InventoryItem
      .find({userId: req.userId, status: 'active', ingredientId: {$ne: null}})
      .sort({expiryDate: 1, createdAt: 1}).session(session).lean();
    const {deductions, shortfall, updates} = planCooking(requiredGrams(recipe, meal.servings, ingredients), lots);
    for (const {id, changes} of updates) {
      await InventoryItem.updateOne({_id: id, userId: req.userId}, {$set: changes}, {session});
    }
    await MealPlan.updateOne(
      {_id: req.params.planId, userId: req.userId, 'meals._id': meal._id},
      {$set: {'meals.$.deductions': deductions, 'meals.$.shortfall': shortfall}},
      {session}
    );
    return false;
  });
  await respondWithPlan(req, res, {alreadyCooked});
});

// UC10, FR14
mealPlansRouter.post('/:planId/meals/:mealId/skip', validate({body: actionBody}), async (req, res) => {
  await inTransaction(async session => {
    const {meal, revision} = await mealInSession(req, session);
    // Skipping a cooked meal would strand its deductions.
    if (meal.status === 'cooked') throw new AppError('CONFLICT', 'Undo the cooked meal before skipping it.');
    if (meal.status === 'skipped') return;
    assertCurrent(req, revision);
    await setStatus(req, session, ['planned'], {status: 'skipped'});
  });
  await respondWithPlan(req, res, {});
});

// UC10, FR14: "Undo"
mealPlansRouter.post('/:planId/meals/:mealId/reset', validate({body: actionBody}), async (req, res) => {
  const catalogue = await getCatalogue();
  const unrestored = await inTransaction(async session => {
    const {meal, revision} = await mealInSession(req, session);
    if (meal.status === 'planned') return [];
    assertCurrent(req, revision);
    const cleared = {status: 'planned', deductions: [], shortfall: []};
    if (!await setStatus(req, session, ['cooked'], cleared)) {
      await setStatus(req, session, ['skipped'], cleared);
      return [];
    }
    const lost = [];
    for (const {inventoryItemId, ingredientId, grams} of meal.deductions) {
      const lot = await InventoryItem.findOne({_id: inventoryItemId, userId: req.userId}).session(session);
      // The user may have deleted the lot since cooking.
      if (!lot) {
        lost.push({ingredientId, grams});
        continue;
      }
      await giveBack(lot, grams, catalogue, session);
    }
    return lost;
  });
  await respondWithPlan(req, res, {unrestored});
});

// UC10, FR15, NFR06. Everything is computed first; one guarded write changes the plan.
mealPlansRouter.post('/:planId/replan', validate({body: replanBody}), async (req, res) => {
  const {seed, revision} = req.valid.body;
  const todayDate = todayFor(req);
  const fromDate = req.valid.body.fromDate ?? todayDate;
  if (fromDate < todayDate) {
    const message = 'Replanning cannot start in the past.';
    throw new AppError('VALIDATION_ERROR', message, [{field: 'fromDate', message}]);
  }
  const missing = new AppError('NOT_FOUND', 'No such meal plan.');
  if (!mongoose.isObjectIdOrHexString(req.params.planId)) throw missing;
  const catalogue = await getCatalogue();

  const outcome = await inTransaction(async session => {
    const plan = await MealPlan.findOne({_id: req.params.planId, userId: req.userId}).session(session).lean();
    if (!plan) throw missing;
    if (revision !== undefined && revision !== plan.revision) throw changed();

    const kept = plan.meals.filter(meal => meal.locked || meal.status !== 'planned' || meal.date < fromDate);
    const lots = await stockFor(req).session(session);
    const result = generatePlan({
      catalogue, user: req.user, lots, weekStart: plan.weekStart, today: todayDate, fromDate, lockedMeals: kept, seed
    });
    if (!result.ok) {
      throw new AppError('PLAN_INFEASIBLE', 'No plan satisfies your preferences.', result.failedConstraints);
    }

    // Read outside the transaction to see fridge changes made while planning.
    if (stockFingerprint(await stockFor(req)) !== stockFingerprint(lots)) {
      throw new AppError('CONFLICT', 'The fridge changed while planning, try again.');
    }

    // Kept meals are written back exactly as they were.
    const originals = new Map(kept.map(meal => [String(meal._id), meal]));
    const updated = await MealPlan.findOneAndUpdate(
      {_id: plan._id, userId: req.userId, revision: plan.revision},
      {
        $set: {
          meals: result.meals.map(meal => originals.get(String(meal._id)) ?? meal),
          budget: result.budget,
          warnings: result.warnings,
          preferencesSnapshot: snapshot(req.user.preferences),
          generatedAt: new Date()
        },
        $inc: {revision: 1}
      },
      {new: true, runValidators: true, session}
    ).lean();
    if (!updated) throw changed();
    return {plan: updated, keptCount: kept.length, replacedCount: updated.meals.length - kept.length};
  });

  const {plan, ...counts} = outcome;
  res.json({...counts, plan: present(plan, catalogue, req.user.preferences)});
});
