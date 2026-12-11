import {Router} from 'express';
import {z} from 'zod';
import {getCatalogue} from '../catalogue/cache.js';
import {fridgeCategory} from '../domain/categories.js';
import {acceptedUnits} from '../domain/units.js';
import {optionalUser} from '../middleware/currentUser.js';
import {validate} from '../middleware/validate.js';

const query = z.object({
  q: z.string().trim().max(60).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const ingredientsRouter = Router();

// UC03
ingredientsRouter.get('/', optionalUser, validate({query}), async (req, res) => {
  const {q, limit} = req.valid.query;
  const needle = q.toLowerCase();
  const {ingredients, products} = await getCatalogue();
  const startsWith = ingredient => ingredient.name.toLowerCase().startsWith(needle);

  const matches = [...ingredients.values()]
    .filter(ingredient => [ingredient.name, ...ingredient.aliases].some(text => text.toLowerCase().includes(needle)))
    .sort((a, b) => startsWith(b) - startsWith(a) || a.name.localeCompare(b.name));

  res.json(matches.slice(0, limit).map(ingredient => {
    const product = products.get(ingredient.productId);
    return {
      id: ingredient.id,
      name: ingredient.name,
      allergens: ingredient.allergens,
      // The fridge category the add-item form preselects.
      category: fridgeCategory(ingredient.id),
      product: product ? {
        name: product.name,
        packageQuantity: product.packageQuantity,
        packageUnit: product.packageUnit,
        priceBhd: product.priceBhd,
        priceIsEstimate: true,
        url: product.url
      } : null,
      acceptedUnits: acceptedUnits(ingredient, product)
    };
  }));
});
