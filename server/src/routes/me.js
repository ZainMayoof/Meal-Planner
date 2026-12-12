import {Router} from 'express';
import {z} from 'zod';
import {inTransaction} from '../db.js';
import {requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {InventoryItem} from '../models/InventoryItem.js';
import {MealPlan} from '../models/MealPlan.js';
import {ShoppingList} from '../models/ShoppingList.js';
import {User} from '../models/User.js';
import {nameSchema, preferencesSchema} from '../schemas.js';
import {audit} from '../security/audit.js';
import {checkPassword, hashPassword, passwordSchema} from '../security/passwords.js';
import {limit, presentUser, session} from './auth.js';

const preferences = preferencesSchema.refine(body => Object.keys(body).length > 0, {message: 'Send at least one preference.'});
const profileBody = z.strictObject({name: nameSchema});
const passwordBody = z.strictObject({
  currentPassword: z.string().min(1, 'Enter your current password.').max(200),
  newPassword: passwordSchema
}).refine(body => body.currentPassword !== body.newPassword, {path: ['newPassword'], message: 'Choose a password you are not using now.'});
const confirmBody = z.strictObject({password: z.string().min(1, 'Enter your password to confirm.').max(200)});
// 0 withdraws access. At most 30 days, so access never stays open by accident.
const supportBody = z.strictObject({days: z.number().int().min(0).max(30)});

// Re-checks the password before a sensitive change, so a stolen open session is not enough.
async function confirmPassword(req, password) {
  const {passwordHash} = await User.findById(req.userId).select('+passwordHash').lean() ?? {};
  if (!passwordHash || !await checkPassword(password, passwordHash)) {
    throw new AppError('VALIDATION_ERROR', 'Your password is incorrect.', [{field: 'password', message: 'Incorrect password.'}]);
  }
}

// Deletes a user and everything they own (right to erasure).
export async function deleteUserData(userId) {
  await inTransaction(async session => {
    await InventoryItem.deleteMany({userId}, {session});
    await MealPlan.deleteMany({userId}, {session});
    await ShoppingList.deleteMany({userId}, {session});
    await User.deleteOne({_id: userId}, {session});
  });
}

export const meRouter = Router();
meRouter.use(requireUser);

// UC02, FR02
meRouter.get('/', (req, res) => res.json(presentUser(req.user)));

// UC02
meRouter.patch('/', validate({body: profileBody}), async (req, res) => {
  const user = await User.findOneAndUpdate({_id: req.userId}, {$set: req.valid.body}, {returnDocument: 'after', runValidators: true}).lean();
  res.json(presentUser(user));
});

// UC02, FR02
meRouter.patch('/preferences', validate({body: preferences}), async (req, res) => {
  const changes = Object.fromEntries(
    Object.entries(req.valid.body).map(([key, value]) => [`preferences.${key}`, value])
  );
  const user = await User.findOneAndUpdate({_id: req.userId}, {$set: changes}, {returnDocument: 'after', runValidators: true}).lean();
  res.json(presentUser(user));
});

// Changing the password signs out every other session and returns a fresh token for this one.
meRouter.post('/password', limit('auth'), validate({body: passwordBody}), async (req, res) => {
  const {config} = req.app.locals;
  const {currentPassword, newPassword} = req.valid.body;
  await confirmPassword(req, currentPassword);
  const user = await User.findOneAndUpdate(
    {_id: req.userId},
    {$set: {passwordHash: await hashPassword(newPassword, config.bcryptRounds)}, $inc: {tokenVersion: 1}},
    {returnDocument: 'after'}
  ).lean();
  await audit(req, 'password_changed');
  res.json(session(user, config));
});

// Lets an admin see this user's kitchen data for a limited time, to help with a problem.
meRouter.put('/support-access', validate({body: supportBody}), async (req, res) => {
  const {days} = req.valid.body;
  const until = days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const user = await User.findOneAndUpdate({_id: req.userId}, {$set: {supportAccessUntil: until}}, {returnDocument: 'after'}).lean();
  await audit(req, 'support_access_changed', days === 0 ? 'Withdrawn' : `Granted for ${days} days`);
  res.json(presentUser(user));
});

// Deletes the account and all of its data. The last admin cannot leave the platform without one.
meRouter.delete('/', limit('auth'), validate({body: confirmBody}), async (req, res) => {
  await confirmPassword(req, req.valid.body.password);
  if (req.user.role === 'admin' && await User.countDocuments({role: 'admin', disabled: false}) <= 1) {
    throw new AppError('CONFLICT', 'You are the only admin. Make another admin before deleting this account.');
  }
  await deleteUserData(req.userId);
  await audit(req, 'account_deleted');
  res.status(204).end();
});
