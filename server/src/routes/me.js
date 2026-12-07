import {Router} from 'express';
import {z} from 'zod';
import {ALLERGENS, DIETS} from '../domain/preferences.js';
import {requireUser} from '../middleware/currentUser.js';
import {validate} from '../middleware/validate.js';
import {User} from '../models/User.js';

const preferences = z.strictObject({
  diet: z.enum(DIETS),
  allergies: z.array(z.enum(ALLERGENS)).transform(list => [...new Set(list)]),
  dailyCalorieTarget: z.number().int().min(800).max(5000),
  proteinTargetG: z.number().min(0).nullable(),
  householdServings: z.number().int().min(1).max(8),
  weeklyBudgetBhd: z.number().positive()
}).partial().refine(body => Object.keys(body).length > 0, {message: 'Send at least one preference.'});

const present = user => ({id: user._id, name: user.name, email: user.email ?? null, preferences: user.preferences});

export const meRouter = Router();

// UC02, FR02
meRouter.get('/', requireUser, (req, res) => res.json(present(req.user)));

// UC02, FR02
meRouter.patch('/preferences', requireUser, validate({body: preferences}), async (req, res) => {
  const changes = Object.fromEntries(
    Object.entries(req.valid.body).map(([key, value]) => [`preferences.${key}`, value])
  );
  const user = await User.findOneAndUpdate({_id: req.userId}, {$set: changes}, {new: true, runValidators: true}).lean();
  res.json(present(user));
});
