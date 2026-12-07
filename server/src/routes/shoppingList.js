import {Router} from 'express';
import {z} from 'zod';
import {getCatalogue} from '../catalogue/cache.js';
import {inTransaction} from '../db.js';
import {fridgeCategory} from '../domain/categories.js';
import {isDate} from '../domain/dates.js';
import {buildShoppingList} from '../domain/shopping.js';
import {requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {addLot} from '../models/InventoryItem.js';
import {ShoppingList} from '../models/ShoppingList.js';
import {loadWeek, weekQuery} from './week.js';

const patchBody = z.strictObject({
  purchased: z.boolean(),
  addToInventory: z.boolean().optional(),
  expiryDate: z.string().refine(isDate, {message: 'Use a real date as YYYY-MM-DD.'}).optional()
})
  .refine(body => !body.addToInventory || body.purchased, {message: 'Only a purchased item can be added.', path: ['addToInventory']})
  .refine(body => !body.addToInventory || body.expiryDate, {message: 'Required with addToInventory.', path: ['expiryDate']});

function present(weekStart, list) {
  const nothingMissing = list.items.every(item => item.neededGrams === 0);
  // UC08 alternate flow
  return {weekStart, ...list, ...(nothingMissing && {message: 'Everything is in stock.'})};
}

export const shoppingListRouter = Router();
shoppingListRouter.use(requireUser);

// UC08, FR10, FR11
shoppingListRouter.get('/', validate({query: weekQuery}), async (req, res) => {
  const {weekStart, plan, lots, stored, todayDate} = await loadWeek(req);
  res.json(present(weekStart, buildShoppingList(plan, lots, await getCatalogue(), todayDate, stored)));
});

// UC08, FR11
shoppingListRouter.patch('/items/:ingredientId', validate({query: weekQuery, body: patchBody}), async (req, res) => {
  const {purchased, addToInventory, expiryDate} = req.valid.body;
  const {ingredientId} = req.params;
  const catalogue = await getCatalogue();

  try {
    await inTransaction(async session => {
      const {weekStart, plan, lots, stored, todayDate} = await loadWeek(req, session);
      const row = buildShoppingList(plan, lots, catalogue, todayDate, stored).items
        .find(item => item.ingredientId === ingredientId);
      if (!row) throw new AppError('NOT_FOUND', 'That ingredient is not on this shopping list.');
      const current = stored.find(item => item.ingredientId === ingredientId);
      // A checked item can still be added to the fridge, if it was not added when checked.
      const addLater = row.purchased && addToInventory && current.addedToInventory === false;
      // Otherwise repeating the same state changes nothing, so stock is never added twice.
      if (row.purchased === purchased && !addLater) return;

      const others = stored.filter(item => item.ingredientId !== ingredientId);
      const checked = addLater
        ? {...current, addedToInventory: true}
        : {ingredientId, purchased: true, purchasedAt: new Date(), packs: row.packs, costBhd: row.estCostBhd, addedToInventory: Boolean(addToInventory)};
      const items = purchased ? [...others, checked] : others;
      await ShoppingList.updateOne({userId: req.userId, weekStart}, {$set: {items}}, {upsert: true, session, runValidators: true});

      if (!addToInventory) return;
      if (expiryDate < todayDate) {
        const message = 'Expiry date cannot be in the past.';
        throw new AppError('VALIDATION_ERROR', message, [{field: 'expiryDate', message}]);
      }
      const ingredient = catalogue.ingredients.get(ingredientId);
      const grams = row.packs * catalogue.products.get(ingredient.productId).usableGrams;
      await addLot(req.userId, {
        ingredientId, name: ingredient.name, category: fridgeCategory(ingredientId),
        quantity: grams, unit: 'g', grams, gramsIsEstimate: true, expiryDate
      }, session);
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError('CONFLICT', 'The list changed, reload and try again.');
    throw error;
  }

  const {weekStart, plan, lots, stored, todayDate} = await loadWeek(req);
  res.json(present(weekStart, buildShoppingList(plan, lots, catalogue, todayDate, stored)));
});
