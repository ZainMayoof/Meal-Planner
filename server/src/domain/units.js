import {round} from '../../../catalogue/src/calculations.mjs';
import {AppError} from '../middleware/errorHandler.js';

export const UNITS = ['pcs', 'g', 'kg', 'ml', 'L', 'bags', 'cans', 'boxes', 'cups'];
// The same groups as the shopping list, so chicken is not filed under Produce.
export const CATEGORIES = ['Produce', 'Pantry', 'Dairy', 'Meat & Fish', 'Bakery'];
const WHOLE_UNITS = new Set(['pcs', 'bags', 'cans', 'boxes']);
const PACK_UNITS = new Set(['bags', 'cans', 'boxes']);
const CUP_ML = 240;
// Far more than any kitchen holds. Larger numbers would overflow the gram maths (1e308 kg is Infinity g).
export const MAX_QUANTITY = 100_000;

// Typical edible grams of one piece of produce. Always reported as an estimate.
const PIECE_GRAMS = {
  banana: 100, apple: 160, onion: 150, tomato: 120, lemon: 60, avocado: 150,
  potato: 170, carrot: 60, cucumber: 120, pepper: 120, zucchini: 200
};

export function assertQuantity({quantity, unit}) {
  let message;
  if (!Number.isFinite(quantity) || quantity <= 0) message = 'Quantity must be greater than 0.';
  else if (quantity > MAX_QUANTITY) message = `Quantity must be at most ${MAX_QUANTITY.toLocaleString('en')}.`;
  else if (WHOLE_UNITS.has(unit) && !Number.isInteger(quantity)) message = `Quantity must be a whole number for ${unit}.`;
  if (message) throw new AppError('VALIDATION_ERROR', message, [{field: 'quantity', message}]);
}

function canConvert(unit, ingredient, product) {
  if (unit === 'cups') return product?.packageUnit === 'ml';
  if (unit === 'pcs') return product?.packageUnit === 'piece' || Object.hasOwn(PIECE_GRAMS, ingredient.id);
  if (PACK_UNITS.has(unit)) return Boolean(product?.usableGrams);
  return UNITS.includes(unit);
}

export const acceptedUnits = (ingredient, product) => UNITS.filter(unit => canConvert(unit, ingredient, product));

export function toGrams({quantity, unit}, ingredient, product) {
  assertQuantity({quantity, unit});
  if (!canConvert(unit, ingredient, product)) {
    throw new AppError('UNIT_NOT_CONVERTIBLE', `${ingredient.name} cannot be measured in ${unit}.`);
  }
  const result = (grams, isEstimate) => ({grams: round(grams), isEstimate});
  const volume = ml => product?.packageUnit === 'ml'
    ? result(ml * product.usableGrams / product.packageQuantity, false)
    : result(ml, true);

  if (unit === 'g') return result(quantity, false);
  if (unit === 'kg') return result(quantity * 1000, false);
  if (unit === 'ml') return volume(quantity);
  if (unit === 'L') return volume(quantity * 1000);
  if (unit === 'cups') return volume(quantity * CUP_ML);
  if (unit === 'pcs') {
    return product?.packageUnit === 'piece'
      ? result(quantity * product.usableGrams / product.packageQuantity, false)
      : result(quantity * PIECE_GRAMS[ingredient.id], true);
  }
  return result(quantity * product.usableGrams, true);
}
