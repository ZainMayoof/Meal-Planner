import {Router} from 'express';
import {getCatalogue} from '../catalogue/cache.js';
import {buildDashboard} from '../domain/dashboard.js';
import {weekStartOf} from '../domain/dates.js';
import {requireUser} from '../middleware/currentUser.js';
import {InventoryItem} from '../models/InventoryItem.js';
import {MealPlan} from '../models/MealPlan.js';
import {ShoppingList} from '../models/ShoppingList.js';
import {todayFor} from './week.js';

export const dashboardRouter = Router();

// FR03
dashboardRouter.get('/', requireUser, async (req, res) => {
  const today = todayFor(req);
  const week = {userId: req.userId, weekStart: weekStartOf(today)};
  const [plan, lots, list, catalogue] = await Promise.all([
    MealPlan.findOne(week).lean(),
    InventoryItem.find({userId: req.userId, status: 'active'}).lean(),
    ShoppingList.findOne(week).lean(),
    getCatalogue()
  ]);
  res.json(buildDashboard({user: req.user, plan, lots, stored: list?.items ?? [], catalogue, today}));
});
