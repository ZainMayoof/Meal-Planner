import {Router} from 'express';
import {z} from 'zod';
import {round} from '../../../catalogue/src/calculations.mjs';
import {getCatalogue} from '../catalogue/cache.js';
import {today} from '../domain/dates.js';
import {ALLERGENS} from '../domain/preferences.js';
import {matchRecipe} from '../domain/recipeMatch.js';
import {activeFilters, filterRecipes, mergePreferences, relaxations, sortRecipes} from '../domain/recipeSearch.js';
import {optionalUser, requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {InventoryItem} from '../models/InventoryItem.js';
import {Substitution} from '../models/Substitution.js';

const amount = z.coerce.number().positive();

const listQuery = z.object({
  q: z.string().trim().max(60).optional(),
  meal: z.enum(['breakfast', 'lunch', 'dinner']).optional(),
  diet: z.enum(['balanced', 'vegetarian', 'vegan']).optional(),
  excludeAllergens: z.string()
    .transform(csv => csv.split(',').map(tag => tag.trim()).filter(Boolean))
    .pipe(z.array(z.enum(ALLERGENS)))
    .optional(),
  maxMinutes: amount.optional(),
  maxKcal: amount.optional(),
  minProteinG: z.coerce.number().min(0).optional(),
  maxCostPerServingBhd: amount.optional(),
  sort: z.enum(['title', 'minutes', 'cost', 'kcal']).default('title'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(40).default(12),
  usePreferences: z.enum(['true', 'false']).default('false')
});

const detailQuery = z.object({servings: z.coerce.number().int().min(1).max(12).optional()});

const diet = recipe => ({vegetarian: recipe.dietTags.includes('vegetarian'), vegan: recipe.dietTags.includes('vegan')});

const summary = recipe => ({
  id: recipe.id,
  title: recipe.title,
  eligibleMeals: recipe.eligibleMeals,
  estimatedMinutes: recipe.estimatedMinutes,
  servings: recipe.servings,
  kcalPerServing: recipe.nutrition.perServing?.kcal ?? null,
  proteinGPerServing: recipe.nutrition.perServing?.proteinG ?? null,
  costPerServingBhd: recipe.cost.perServingBhd,
  priceIsEstimate: true,
  allergens: [...recipe.allergenSet],
  diet: diet(recipe),
  imageUrl: recipe.imageUrl
});

export const recipesRouter = Router();

// UC04, FR05
recipesRouter.get('/', optionalUser, validate({query: listQuery}), async (req, res) => {
  const {sort, page, limit, usePreferences, ...query} = req.valid.query;
  const filters = activeFilters(usePreferences === 'true' && req.user
    ? mergePreferences(query, req.user.preferences)
    : query);

  const catalogue = await getCatalogue();
  const all = [...catalogue.recipes.values()];
  const matches = sortRecipes(filterRecipes(all, filters, catalogue.ingredients), sort);

  res.json({
    items: matches.slice((page - 1) * limit, page * limit).map(summary),
    total: matches.length,
    page,
    limit,
    appliedFilters: filters,
    // UC04 alternate flow
    ...(matches.length === 0 && Object.keys(filters).length > 0 && {
      suggestion: {
        message: 'No recipes match all filters. Try removing one.',
        relaxations: relaxations(all, filters, catalogue.ingredients)
      }
    })
  });
});

// FR05
recipesRouter.get('/:recipeId', optionalUser, validate({query: detailQuery}), async (req, res) => {
  const {recipes, ingredients, products, images} = await getCatalogue();
  const recipe = recipes.get(req.params.recipeId);
  if (!recipe) throw new AppError('NOT_FOUND', 'Recipe not found.');

  const servings = req.valid.query.servings ?? recipe.servings;
  const scale = servings / recipe.servings;

  res.json({
    id: recipe.id,
    title: recipe.title,
    eligibleMeals: recipe.eligibleMeals,
    estimatedMinutes: recipe.estimatedMinutes,
    servings,
    servingDescription: recipe.servingDescription,
    ingredients: recipe.ingredients.map(line => {
      const ingredient = ingredients.get(line.ingredientId);
      return {
        ingredientId: line.ingredientId,
        name: ingredient?.name ?? line.ingredientId,
        grams: round(line.grams * scale),
        preparation: line.preparation,
        allergens: ingredient?.allergens ?? [],
        talabatUrl: products.get(ingredient?.productId)?.url ?? null
      };
    }),
    instructions: recipe.instructions,
    nutrition: {perServing: recipe.nutrition.perServing},
    cost: {
      currency: recipe.cost.currency,
      totalBhd: recipe.cost.totalBhd === null ? null : round(recipe.cost.totalBhd * scale),
      perServingBhd: recipe.cost.perServingBhd,
      priceIsEstimate: true
    },
    allergens: [...recipe.allergenSet],
    diet: diet(recipe),
    imageUrl: recipe.imageUrl,
    imageSourceUrl: images.get(recipe.imageId)?.sourceUrl ?? null,
    source: {title: recipe.source.title, url: recipe.source.url},
    kitchenTested: recipe.kitchenTested
  });
});

// UC05, FR06
recipesRouter.get('/:recipeId/match', requireUser, validate({query: detailQuery}), async (req, res) => {
  const {recipes, ingredients} = await getCatalogue();
  const recipe = recipes.get(req.params.recipeId);
  if (!recipe) throw new AppError('NOT_FOUND', 'Recipe not found.');

  const servings = req.valid.query.servings ?? req.user.preferences.householdServings;
  const [lots, substitutions] = await Promise.all([
    InventoryItem.find({userId: req.userId, status: 'active', ingredientId: {$ne: null}}).lean(),
    Substitution.find().lean()
  ]);
  const todayDate = today(req.app.locals.clock, req.app.locals.config.timezone);

  res.json({recipeId: recipe.id, servings, ...matchRecipe(recipe, servings, lots, req.user, substitutions, todayDate, ingredients)});
});
