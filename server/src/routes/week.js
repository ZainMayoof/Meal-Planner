// Shared by the shopping list and budget routes.
import {z} from 'zod';
import {isDate, today, weekStartOf} from '../domain/dates.js';
import {AppError} from '../middleware/errorHandler.js';
import {InventoryItem} from '../models/InventoryItem.js';
import {MealPlan} from '../models/MealPlan.js';
import {ShoppingList} from '../models/ShoppingList.js';

export const sunday = z.string()
  .refine(value => isDate(value) && weekStartOf(value) === value, {message: 'Use a Sunday as YYYY-MM-DD.'});
export const weekQuery = z.object({weekStart: sunday.optional()});

export const todayFor = req => today(req.app.locals.clock, req.app.locals.config.timezone);

export async function loadWeek(req, session = null) {
  const todayDate = todayFor(req);
  const weekStart = req.valid.query.weekStart ?? weekStartOf(todayDate);
  const plan = await MealPlan.findOne({userId: req.userId, weekStart}).session(session).lean();
  if (!plan) throw new AppError('NOT_FOUND', 'No meal plan for that week.');
  const lots = await InventoryItem
    .find({userId: req.userId, status: 'active', ingredientId: {$ne: null}}).session(session).lean();
  const list = await ShoppingList.findOne({userId: req.userId, weekStart}).session(session).lean();
  return {todayDate, weekStart, plan, lots, stored: list?.items ?? []};
}
