import {Router} from 'express';
import {getCatalogue} from '../catalogue/cache.js';
import {budgetSummary} from '../domain/budget.js';
import {requireUser} from '../middleware/currentUser.js';
import {validate} from '../middleware/validate.js';
import {loadWeek, weekQuery} from './week.js';

export const budgetRouter = Router();

// UC09, FR12, FR13
budgetRouter.get('/', requireUser, validate({query: weekQuery}), async (req, res) => {
  const {weekStart, plan, lots, stored, todayDate} = await loadWeek(req);
  res.json({
    weekStart,
    ...budgetSummary({
      plan, lots, stored, today: todayDate, catalogue: await getCatalogue(), preferences: req.user.preferences
    })
  });
});
