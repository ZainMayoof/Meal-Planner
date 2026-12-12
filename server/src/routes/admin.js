import {Router} from 'express';
import mongoose from 'mongoose';
import {z} from 'zod';
import {getCatalogue} from '../catalogue/cache.js';
import {weekStartOf} from '../domain/dates.js';
import {requireRole, requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {AUDIT_TYPES, AuditLog} from '../models/AuditLog.js';
import {InventoryItem} from '../models/InventoryItem.js';
import {MealPlan} from '../models/MealPlan.js';
import {Substitution} from '../models/Substitution.js';
import {ROLES, User} from '../models/User.js';
import {audit} from '../security/audit.js';
import {deleteUserData} from './me.js';
import {todayFor} from './week.js';

const objectId = z.string().refine(id => mongoose.isObjectIdOrHexString(id), 'Not a valid id.');
const idParams = z.object({userId: objectId});

const usersQuery = z.object({
  q: z.string().trim().max(60).default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});
const userChanges = z.strictObject({
  disabled: z.boolean(),
  role: z.enum(ROLES)
}).partial().refine(body => Object.keys(body).length > 0, {message: 'Send disabled or role.'});
const logsQuery = z.object({
  type: z.enum(AUDIT_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50)
});
const ingredientId = z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/, 'Use a catalogue ingredient id.');
const substitutionBody = z.strictObject({
  ingredientId,
  substituteId: ingredientId,
  ratio: z.number().min(0.01).max(100).default(1),
  note: z.string().trim().max(200).default('')
}).refine(body => body.ingredientId !== body.substituteId, {path: ['substituteId'], message: 'An ingredient cannot replace itself.'});
const substitutionParams = z.object({substitutionId: objectId});

// Search text is matched literally, so it cannot run a costly or unexpected regular expression.
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const now = () => new Date();
const supportActive = user => Boolean(user.supportAccessUntil && user.supportAccessUntil > now());

// What an admin may see of any account: no preferences, kitchen or plans (Table 2.1).
const presentAccount = user => ({
  id: user._id,
  name: user.name,
  email: user.email ?? null,
  role: user.role ?? 'user',
  disabled: Boolean(user.disabled),
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt ?? null,
  supportAccess: supportActive(user)
});

async function findAccount(userId) {
  const user = await User.findById(userId).lean();
  if (!user) throw new AppError('NOT_FOUND', 'User not found.');
  return user;
}

// An admin cannot lock themself out, and the platform always keeps one active admin.
async function assertKeepsAnAdmin(req, target, changes) {
  if (String(target._id) === String(req.userId)) {
    throw new AppError('CONFLICT', 'You cannot disable, demote or delete your own account here.');
  }
  const losesAdmin = target.role === 'admin' && !target.disabled && (changes.disabled === true || changes.role === 'user' || changes.deleted);
  if (losesAdmin && await User.countDocuments({role: 'admin', disabled: false}) <= 1) {
    throw new AppError('CONFLICT', 'The platform needs at least one active admin.');
  }
}

export const adminRouter = Router();
// Every admin route checks the token, then the role (UC11: non-admins are denied).
adminRouter.use(requireUser, requireRole('admin'));

// UC11
adminRouter.get('/stats', async (req, res) => {
  const day = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [users, admins, disabled, newUsers, inventoryItems, mealPlansThisWeek, failedLogins, errors, catalogue] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({role: 'admin'}),
    User.countDocuments({disabled: true}),
    User.countDocuments({createdAt: {$gte: day}}),
    InventoryItem.countDocuments({status: 'active'}),
    MealPlan.countDocuments({weekStart: weekStartOf(todayFor(req))}),
    AuditLog.countDocuments({type: {$in: ['login_failed', 'login_rate_limited']}, createdAt: {$gte: day}}),
    AuditLog.countDocuments({type: 'server_error', createdAt: {$gte: day}}),
    getCatalogue()
  ]);
  res.json({
    users: {total: users, admins, disabled, newLast24h: newUsers},
    usage: {activeInventoryItems: inventoryItems, mealPlansThisWeek},
    catalogue: {recipes: catalogue.recipes.size, ingredients: catalogue.ingredients.size, substitutions: await Substitution.countDocuments()},
    last24h: {failedLogins, serverErrors: errors}
  });
});

// UC11
adminRouter.get('/users', validate({query: usersQuery}), async (req, res) => {
  const {q, page, limit} = req.valid.query;
  const pattern = new RegExp(escapeRegex(q), 'i');
  const filter = q ? {$or: [{name: pattern}, {email: pattern}]} : {};
  const [items, total] = await Promise.all([
    User.find(filter).sort({createdAt: -1}).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter)
  ]);
  res.json({items: items.map(presentAccount), total, page, limit});
});

// UC11: disable or enable an account, or change its role.
adminRouter.patch('/users/:userId', validate({params: idParams, body: userChanges}), async (req, res) => {
  const changes = req.valid.body;
  const target = await findAccount(req.valid.params.userId);
  await assertKeepsAnAdmin(req, target, changes);
  // Disabling also retires the account's tokens, so open sessions end at once.
  const update = {$set: changes, ...(changes.disabled && {$inc: {tokenVersion: 1}})};
  const user = await User.findOneAndUpdate({_id: target._id}, update, {returnDocument: 'after', runValidators: true}).lean();
  await audit(req, 'admin_user_updated', `${target.email ?? target._id}: ${JSON.stringify(changes)}`);
  res.json(presentAccount(user));
});

// UC11: delete an account and its data.
adminRouter.delete('/users/:userId', validate({params: idParams}), async (req, res) => {
  const target = await findAccount(req.valid.params.userId);
  await assertKeepsAnAdmin(req, target, {deleted: true});
  await deleteUserData(target._id);
  await audit(req, 'admin_user_deleted', String(target.email ?? target._id));
  res.status(204).end();
});

// Private data only while the user has granted support access, and every view is logged.
adminRouter.get('/users/:userId/support', validate({params: idParams}), async (req, res) => {
  const target = await findAccount(req.valid.params.userId);
  if (!supportActive(target)) {
    throw new AppError('SUPPORT_ACCESS_REQUIRED', 'This user has not granted support access. Ask them to allow it in their profile.');
  }
  const [inventory, plan] = await Promise.all([
    InventoryItem.find({userId: target._id, status: 'active'}).sort({expiryDate: 1}).lean(),
    MealPlan.findOne({userId: target._id, weekStart: weekStartOf(todayFor(req))}).lean()
  ]);
  await audit(req, 'admin_support_view', String(target.email ?? target._id));
  res.json({
    user: presentAccount(target),
    supportAccessUntil: target.supportAccessUntil,
    preferences: target.preferences,
    inventory: inventory.map(({name, quantity, unit, expiryDate, category}) => ({name, quantity, unit, expiryDate, category})),
    mealPlan: plan ? {weekStart: plan.weekStart, meals: plan.meals.map(({date, slot, title, status}) => ({date, slot, title, status}))} : null
  });
});

// UC11: security events and server errors.
adminRouter.get('/logs', validate({query: logsQuery}), async (req, res) => {
  const {type, limit} = req.valid.query;
  const items = await AuditLog.find(type ? {type} : {}).sort({createdAt: -1}).limit(limit).lean();
  res.json({items: items.map(({_id, ...entry}) => ({id: _id, ...entry}))});
});

// UC11: substitution data used by recipe matching.
adminRouter.get('/substitutions', async (req, res) => {
  const items = await Substitution.find().sort({ingredientId: 1, substituteId: 1}).lean();
  res.json({items: items.map(({_id, ingredientId, substituteId, ratio, note}) => ({id: _id, ingredientId, substituteId, ratio, note}))});
});

adminRouter.post('/substitutions', validate({body: substitutionBody}), async (req, res) => {
  const {ingredients} = await getCatalogue();
  const {ingredientId, substituteId} = req.valid.body;
  const unknown = [['ingredientId', ingredientId], ['substituteId', substituteId]].filter(([, id]) => !ingredients.has(id));
  if (unknown.length) {
    throw new AppError('VALIDATION_ERROR', 'Unknown ingredient.', unknown.map(([field]) => ({field, message: 'Not in the catalogue.'})));
  }
  if (await Substitution.exists({ingredientId, substituteId})) throw new AppError('CONFLICT', 'That substitution already exists.');
  const created = (await Substitution.create(req.valid.body)).toObject();
  await audit(req, 'admin_substitution_added', `${ingredientId} -> ${substituteId}`);
  res.status(201).json({id: created._id, ingredientId, substituteId, ratio: created.ratio, note: created.note});
});

adminRouter.delete('/substitutions/:substitutionId', validate({params: substitutionParams}), async (req, res) => {
  const removed = await Substitution.findByIdAndDelete(req.valid.params.substitutionId).lean();
  if (!removed) throw new AppError('NOT_FOUND', 'Substitution not found.');
  await audit(req, 'admin_substitution_deleted', `${removed.ingredientId} -> ${removed.substituteId}`);
  res.status(204).end();
});
