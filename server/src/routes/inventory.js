import {Router} from 'express';
import mongoose from 'mongoose';
import {z} from 'zod';
import {getCatalogue} from '../catalogue/cache.js';
import {addDays, isDate, today} from '../domain/dates.js';
import {mergeLot, useStock, withExpiry} from '../domain/inventory.js';
import {assertQuantity, CATEGORIES, toGrams, UNITS} from '../domain/units.js';
import {requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {InventoryItem} from '../models/InventoryItem.js';

const quantity = z.number().positive();
const unit = z.enum(UNITS);
const expiryDate = z.string().refine(isDate, {message: 'Use a real date as YYYY-MM-DD.'});
const category = z.enum(CATEGORIES);

const listQuery = z.object({
  status: z.enum(['active', 'empty', 'all']).default('active'),
  expiringWithinDays: z.coerce.number().int().min(0).max(3650).optional()
});
const createBody = z.strictObject({
  ingredientId: z.string().min(1).nullable().optional(),
  name: z.string().trim().min(2).max(60),
  quantity,
  unit,
  expiryDate,
  category: category.optional()
});
const updateBody = z.strictObject({quantity, unit, expiryDate, category})
  .partial()
  .refine(body => Object.keys(body).length > 0, {message: 'Send at least one field to change.'});
const useBody = z.strictObject({quantity, unit});

const todayFor = req => today(req.app.locals.clock, req.app.locals.config.timezone);
const present = (item, todayDate) => {
  const {_id, userId, ...fields} = item;
  return {id: _id, ...fields, ...withExpiry(item, todayDate)};
};

function assertNotPast(date, todayDate) {
  if (date >= todayDate) return;
  const message = 'Expiry date cannot be in the past.';
  throw new AppError('VALIDATION_ERROR', message, [{field: 'expiryDate', message}]);
}

// Grams for a catalogue ingredient; null for a free-text item.
async function measure(ingredientId, entry) {
  assertQuantity(entry);
  if (!ingredientId) return {grams: null, gramsIsEstimate: false};
  const {ingredients, products} = await getCatalogue();
  const ingredient = ingredients.get(ingredientId);
  if (!ingredient) {
    const message = 'Unknown ingredient.';
    throw new AppError('VALIDATION_ERROR', message, [{field: 'ingredientId', message}]);
  }
  const {grams, isEstimate} = toGrams(entry, ingredient, products.get(ingredient.productId));
  return {grams, gramsIsEstimate: isEstimate};
}

// Another user's item is reported as missing, so its existence is not revealed.
const missing = () => new AppError('NOT_FOUND', 'Item not found.');
const ownItem = req => {
  if (!mongoose.isObjectIdOrHexString(req.params.itemId)) throw missing();
  return {_id: req.params.itemId, userId: req.userId};
};

async function inTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
}

export const inventoryRouter = Router();
inventoryRouter.use(requireUser);

// UC03, FR04
inventoryRouter.get('/', validate({query: listQuery}), async (req, res) => {
  const {status, expiringWithinDays} = req.valid.query;
  const todayDate = todayFor(req);
  const items = await InventoryItem.find({
    userId: req.userId,
    ...(status !== 'all' && {status}),
    ...(expiringWithinDays !== undefined && {expiryDate: {$lte: addDays(todayDate, expiringWithinDays)}})
  }).sort({expiryDate: 1, createdAt: 1}).lean();
  res.json({items: items.map(item => present(item, todayDate))});
});

// UC03, FR04
inventoryRouter.post('/', validate({body: createBody}), async (req, res) => {
  const {ingredientId = null, ...entry} = req.valid.body;
  const todayDate = todayFor(req);
  assertNotPast(entry.expiryDate, todayDate);
  const added = {...entry, ingredientId, ...await measure(ingredientId, entry)};

  const {item, merged} = await inTransaction(async session => {
    // UC03 alternate flow: same ingredient and expiry date is one lot.
    const lot = ingredientId && await InventoryItem
      .findOne({userId: req.userId, ingredientId, expiryDate: entry.expiryDate, status: 'active'})
      .session(session);
    if (lot) {
      lot.set(mergeLot(lot, added));
      await lot.save({session});
      return {item: lot.toObject(), merged: true};
    }
    const [created] = await InventoryItem.create([{...added, userId: req.userId}], {session});
    return {item: created.toObject(), merged: false};
  });
  res.status(merged ? 200 : 201).json({merged, item: present(item, todayDate)});
});

// UC03, FR04
inventoryRouter.patch('/:itemId', validate({body: updateBody}), async (req, res) => {
  const changes = req.valid.body;
  const todayDate = todayFor(req);
  const filter = ownItem(req);
  if (changes.expiryDate) assertNotPast(changes.expiryDate, todayDate);

  // In a transaction, so an edit cannot overwrite stock used at the same moment.
  const updated = await inTransaction(async session => {
    const item = await InventoryItem.findOne(filter).session(session);
    if (!item) throw missing();
    // The old number means something else in a new unit, for example 1 L read as 1 ml.
    if (changes.unit && changes.unit !== item.unit && changes.quantity === undefined) {
      const message = 'Send the quantity in the new unit.';
      throw new AppError('VALIDATION_ERROR', message, [{field: 'quantity', message}]);
    }
    item.set(changes);
    if (changes.quantity !== undefined) {
      item.set({...await measure(item.ingredientId, {quantity: item.quantity, unit: item.unit}), status: 'active'});
    }
    await item.save({session});
    return item.toObject();
  });
  res.json(present(updated, todayDate));
});

// UC03, FR04
inventoryRouter.delete('/:itemId', async (req, res) => {
  const {deletedCount} = await InventoryItem.deleteOne(ownItem(req));
  if (!deletedCount) throw missing();
  res.status(204).end();
});

// UC03, FR04
inventoryRouter.post('/:itemId/use', validate({body: useBody}), async (req, res) => {
  const filter = ownItem(req);
  const todayDate = todayFor(req);
  const existing = await InventoryItem.findOne(filter).lean();
  if (!existing) throw missing();
  const {grams} = await measure(existing.ingredientId, req.valid.body);

  const {item, usedGrams} = await inTransaction(async session => {
    const current = await InventoryItem.findOne(filter).session(session);
    if (!current) throw missing();
    const used = useStock(current, {...req.valid.body, grams});
    current.set(used.changes);
    await current.save({session});
    return {item: current.toObject(), usedGrams: used.usedGrams};
  });
  res.json({item: present(item, todayDate), usedGrams});
});
