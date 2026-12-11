import {load} from '../../../catalogue/src/io.mjs';
import {acceptedUnits, toGrams} from '../../src/domain/units.js';

const {ingredients, products} = load();
const convert = (id, quantity, unit) => {
  const ingredient = ingredients.find(item => item.id === id);
  return toGrams({quantity, unit}, ingredient, products.find(item => item.id === ingredient.productId));
};
const code = work => {
  try { work(); } catch (error) { return error.code; }
  return null;
};

test('weight is exact', () => {
  expect(convert('flour', 250, 'g')).toEqual({grams: 250, isEstimate: false});
  expect(convert('flour', 1.5, 'kg')).toEqual({grams: 1500, isEstimate: false});
});

test('volume uses product density, else 1 g/ml as an estimate', () => {
  expect(convert('milk', 1, 'L')).toEqual({grams: 1030, isEstimate: false});
  expect(convert('milk', 100, 'ml')).toEqual({grams: 103, isEstimate: false});
  expect(convert('flour', 100, 'ml')).toEqual({grams: 100, isEstimate: true});
});

test('cups only for products sold by volume', () => {
  expect(convert('milk', 1, 'cups')).toEqual({grams: 247.2, isEstimate: false});
  expect(code(() => convert('flour', 1, 'cups'))).toBe('UNIT_NOT_CONVERTIBLE');
});

test('pieces', () => {
  expect(convert('egg', 6, 'pcs')).toEqual({grams: 300, isEstimate: false});
  expect(convert('banana', 2, 'pcs')).toEqual({grams: 200, isEstimate: true});
  expect(code(() => convert('flour', 1, 'pcs'))).toBe('UNIT_NOT_CONVERTIBLE');
});

test.each(['bags', 'cans', 'boxes'])('%s count as retail packs', unit => {
  expect(convert('flour', 2, unit)).toEqual({grams: 2000, isEstimate: true});
  expect(code(() => convert('water', 1, unit))).toBe('UNIT_NOT_CONVERTIBLE');
});

test('quantity rules', () => {
  expect(code(() => convert('egg', 1.5, 'pcs'))).toBe('VALIDATION_ERROR');
  expect(code(() => convert('flour', 0, 'g'))).toBe('VALIDATION_ERROR');
  expect(code(() => convert('flour', 1e308, 'kg'))).toBe('VALIDATION_ERROR');
  expect(convert('flour', 100_000, 'g').grams).toBe(100_000);
});

test('accepted units', () => {
  const water = ingredients.find(item => item.id === 'water');
  expect(acceptedUnits(water, undefined)).toEqual(['g', 'kg', 'ml', 'L']);
});
